import { handler, json } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { myApplications, studentBooking, triggerResultEmails } from "@/services/cet.service";

/** The signed-in student's CET registration (booking state) and confirmed applications. */
export const GET = handler(async () => {
  const user = await requireStudent();
  void triggerResultEmails();
  const [applications, booking] = await Promise.all([myApplications(user.id), studentBooking(user.id)]);
  return json({ applications, booking, serverNow: new Date() });
});