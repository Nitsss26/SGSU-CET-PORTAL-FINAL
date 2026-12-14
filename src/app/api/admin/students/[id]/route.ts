import { z } from "zod";
import { handler, json, parseBody, isValidObjectId } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { Session, audit } from "@/models";
import { deleteStudents, getStudentProfileForAdmin, setStudentStatus } from "@/services/results.service";
import { AppError } from "@/lib/errors";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  if (!isValidObjectId(params.id)) throw notFound("Student");
  return json(await getStudentProfileForAdmin(params.id));
});

const schema = z.object({ status: z.enum(["active", "disabled"]) });

export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  if (!isValidObjectId(params.id)) throw notFound("Student");
  const { status } = await parseBody(req, schema);
  await setStudentStatus(params.id, status);
  if (status === "disabled") await Session.deleteMany({ userId: params.id });
  await audit(admin.id, `student.${status}`, "User", params.id);
  return json({ ok: true });
});

/** Delete one student and their exam records (refused while an exam is in progress). */
export const DELETE = handler<{ id: string }>(async (_req, { params }) => {
  const admin = await requireAdmin();
  if (!isValidObjectId(params.id)) throw notFound("Student");
  const r = await deleteStudents([params.id], admin.id);
  if (r.skippedInProgress) throw new AppError("CONFLICT", "This student is taking an exam right now. Try again after the attempt ends.");
  if (!r.deleted) throw notFound("Student");
  return json(r);
});
