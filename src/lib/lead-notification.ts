import "server-only";

import { bandInfo, BRAND, ESTIMATE_COPY, PRODUCT, QUESTIONS } from "./content";
import { parseLeadRequest, sendLeadEmail, type LeadEmailConfig } from "./lead-email";
import { answerText } from "./leads";
import { ROLES, type Answers, type Assessment, type Lead } from "./schemas";
import { estimate } from "./scoring";

const CONFIG: LeadEmailConfig = { client: BRAND, funnel: PRODUCT };

const UTM_LABELS: Record<string, string> = {
  utm_source: "Source",
  utm_medium: "Medium",
  utm_campaign: "Campaign",
  utm_term: "Term",
  utm_content: "Content",
  ref: "Referral",
  gclid: "Google click ID",
};

type Notification = {
  event: "start" | "complete";
  lead: Lead;
  answers?: Answers;
  assessment?: Assessment;
  utm?: Record<string, string>;
};

/** Translates our data into the readable text that lead-email.ts expects. */
function buildNotification({ event, lead, answers = {}, assessment, utm = {} }: Notification) {
  const est = assessment && assessment.band !== "low" ? estimate(answers) : null;

  return parseLeadRequest({
    event,
    lead: {
      name: `${lead.firstName} ${lead.lastName}`,
      email: lead.email,
      company: lead.company,
    },
    answers:
      event === "complete"
        ? QUESTIONS.map((q) => ({ question: q.prompt, answer: answerText(q.id, answers[q.id]) }))
        : [],
    result: assessment && {
      title: `${bandInfo(assessment.band).name} (${assessment.points} of ${assessment.maxPoints} points)`,
      summary: assessment.explanation,
      sections: [
        { title: "Findings", items: assessment.drivers.map((d) => `${d.title}: ${d.line}`) },
        { title: "Already in order", items: assessment.strengths },
        {
          title: "Illustrative estimate (assumes 25% of associates are full-time)",
          items: est
            ? [`${ESTIMATE_COPY.scenarios[est.scenario].label}: $${est.amount.toLocaleString("en-US")}`]
            : [],
        },
      ],
    },
    source: {
      Role: ROLES.find((r) => r.value === lead.role)?.label ?? "",
      ...Object.fromEntries(
        Object.entries(utm).map(([key, value]) => [UTM_LABELS[key] ?? key, value]),
      ),
    },
  });
}

/**
 * Emails the internal team about a lead. Never throws. The outcome is logged
 * without contact details: "sent", or the reason it was not.
 */
export async function notifyTeam(notification: Notification) {
  const request = buildNotification(notification);
  const status = request ? await sendLeadEmail(CONFIG, request) : "invalid email address";
  const message = `[exposure-check] ${notification.event} notification: ${status}`;
  if (status === "sent") console.info(message);
  else console.error(message);
}
