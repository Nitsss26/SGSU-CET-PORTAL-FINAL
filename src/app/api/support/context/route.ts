import { handler, json } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { publicSupportContact, studentExamContext } from "@/services/support.service";

/** Chatbot data: official contact (public) and, for a signed-in student, their own examination details only. */
export const GET = handler(async () => {
  const user = await getSessionUser();
  const contact = await publicSupportContact();
  if (!user || user.role !== "STUDENT") return json({ signedIn: false, contact, exam: null });
  const ctx = await studentExamContext(user.id);
  return json({
    signedIn: true,
    contact,
    exam: ctx ? { applicationNumber: ctx.applicationNumber, examination: ctx.examination, date: ctx.date, slot: ctx.slot, reportingTime: ctx.reportingTime, startAt: ctx.startAt, status: ctx.examStatus } : null,
  });
});
