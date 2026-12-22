import { after } from "next/server";

import { assess } from "@/lib/assess";
import { notifyTeam } from "@/lib/lead-notification";
import { forwardLead } from "@/lib/leads";
import { assessRequestSchema } from "@/lib/schemas";

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = assessRequestSchema.safeParse(json);
  if (!parsed.success)
    return Response.json({ error: "Invalid request." }, { status: 400 });

  const { answers, lead, gateMode, utm, website } = parsed.data;
  const assessment = assess(answers);

  if (lead) {
    // Runs after the response, so the visitor never waits on the email.
    if (!website) after(() => notifyTeam({ event: "complete", lead, answers, assessment, utm }));

    await forwardLead({ event: "assessment", lead, answers, assessment, gateMode, utm }).catch(
      (err) => console.error("[exposure-check] assessment forward failed", err),
    );
  }

  return Response.json({ assessment });
}
