import { handler, json, parseBody, isValidObjectId } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { courseSchema } from "@/lib/validation/cet";
import { saveCourse } from "@/services/cet.service";

export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  if (!isValidObjectId(params.id)) throw notFound("Course");
  return json({ course: await saveCourse(await parseBody(req, courseSchema), admin.id, params.id) });
});
