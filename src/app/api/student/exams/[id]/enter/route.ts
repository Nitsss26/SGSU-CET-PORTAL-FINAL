import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { clientIp, requireStudent, throttle } from "@/lib/auth";
import { verifyExamEntry } from "@/services/student-exams.service";

const schema = z.object({ code: z.string().trim().min(1, "Enter Exam Code").max(20) });

/** Enter Examination → code check for this exam. Returns the link token only when every check passes. */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireStudent();
  await throttle(`code:user:${user.id}`, 10, 60);
  await throttle(`code:ip:${await clientIp()}`, 30, 60);
  const { code } = await parseBody(req, schema);
  return json(await verifyExamEntry(params.id, code, user.id));
});
