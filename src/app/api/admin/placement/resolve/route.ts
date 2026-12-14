import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { resolveMissingAnswers } from "@/services/placement.service";

export const maxDuration = 300;

/** Ask the configured AI to solve stored questions that still have no answer (cross-checked). */
export const POST = handler(async () => {
  const admin = await requireAdmin();
  return json(await resolveMissingAnswers(admin.id));
});
