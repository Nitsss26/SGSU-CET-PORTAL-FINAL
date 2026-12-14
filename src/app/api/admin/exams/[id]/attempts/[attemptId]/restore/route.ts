import { z } from "zod";
import { handler, json, isValidObjectId, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { Attempt } from "@/models";
import { adminRestoreAttempt } from "@/services/attempt.service";

const schema = z.object({ note: z.string().trim().max(500).default("") });

/** Restore an attempt auto-submitted after a network / camera / microphone failure. */
export const POST = handler<{ id: string; attemptId: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  if (!isValidObjectId(params.id) || !isValidObjectId(params.attemptId)) throw notFound("Attempt");
  if (!(await Attempt.exists({ _id: params.attemptId, examId: params.id }))) throw notFound("Attempt");
  const { note } = await parseBody(req, schema);
  return json(await adminRestoreAttempt(params.attemptId, admin.id, note));
});
