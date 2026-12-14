import { handler, json, parseBody } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { courseChangeSchema } from "@/lib/validation/cet";
import { changePreferredCourse } from "@/services/cet.service";

/** Change the preferred course / branch (before the booking is confirmed). */
export const PUT = handler(async (req) => {
  const user = await requireStudent();
  return json({ booking: await changePreferredCourse(user.id, await parseBody(req, courseChangeSchema)) });
});