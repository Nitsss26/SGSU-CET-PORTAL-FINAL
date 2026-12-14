import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { quickGenerateSchema } from "@/lib/validation/exam-defaults";
import { quickGenerateExam } from "@/services/exam-defaults.service";
import { assertExamCreationAllowed } from "@/services/system-settings.service";

export const maxDuration = 60;

/** Creates a draft exam from the saved defaults and generates its paper. Nothing is published. */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const { subjects, audience, ...extra } = await parseBody(req, quickGenerateSchema);
  await assertExamCreationAllowed(extra.examinationType);
  return json(await quickGenerateExam(subjects, admin.id, audience, extra), 201);
});
