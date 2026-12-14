import { handler, json } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { listLiveExamsForStudent } from "@/services/student-exams.service";

/** Available Examinations: live exams for the student's category (and branch + year). No codes or tokens. */
export const GET = handler(async () => {
  const user = await requireStudent();
  return json(await listLiveExamsForStudent(user.id));
});
