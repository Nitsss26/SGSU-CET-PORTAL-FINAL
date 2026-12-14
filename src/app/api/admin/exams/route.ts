import { handler, json, parseBody, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { examConfigSchema, examListQuerySchema } from "@/lib/validation/exams";
import { createExam, listExams } from "@/services/exam.service";
import { assertExamCreationAllowed } from "@/services/system-settings.service";

export const GET = handler(async (req) => {
  await requireAdmin();
  return json(await listExams(parseQuery(req, examListQuerySchema)));
});

export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const input = await parseBody(req, examConfigSchema);
  await assertExamCreationAllowed(input.examinationType);
  const exam = await createExam(input, admin.id);
  return json({ id: String(exam._id) }, 201);
});
