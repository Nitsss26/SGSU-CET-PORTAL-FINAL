import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { courseSchema } from "@/lib/validation/cet";
import { listCourses, saveCourse } from "@/services/cet.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ courses: await listCourses() });
});

export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  return json({ course: await saveCourse(await parseBody(req, courseSchema), admin.id) }, 201);
});
