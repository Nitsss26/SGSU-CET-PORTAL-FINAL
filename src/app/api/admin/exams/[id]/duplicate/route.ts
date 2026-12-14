import { z } from "zod";
import { handler, json, parseBody, isValidObjectId } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { AppError, notFound } from "@/lib/errors";
import { Exam } from "@/models";
import { assertExamCreationAllowed } from "@/services/system-settings.service";
import { duplicateExam } from "@/services/exam.service";

const schema = z.object({ copyPaper: z.boolean().default(true) });

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  if (!isValidObjectId(params.id)) throw notFound("Exam");
  const { copyPaper } = await parseBody(req, schema);
  const src = await Exam.findById(params.id).select("examinationType entrance.role").lean<{ examinationType?: string; entrance?: { role?: string } | null }>();
  if (!src) throw notFound("Exam");
  // Slot papers belong to their entrance examination; normal exams follow the creation lock.
  if (src.entrance?.role === "slot") throw new AppError("CONFLICT", "Slot papers are managed from their entrance examination.");
  await assertExamCreationAllowed(src.examinationType);
  const copy = await duplicateExam(params.id, admin.id, copyPaper);
  return json({ id: String(copy._id) }, 201);
});
