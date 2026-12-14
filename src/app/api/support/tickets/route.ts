import { handler, json, parseBody } from "@/lib/api";
import { clientIp, getSessionUser, requireStudent, throttle } from "@/lib/auth";
import { ticketSchema } from "@/lib/validation/support";
import { createTicket, myTickets } from "@/services/support.service";

/** The signed-in student's own support requests. */
export const GET = handler(async () => {
  const user = await requireStudent();
  return json({ tickets: await myTickets(user.id) });
});

/** Raise a support request (signed-in students are linked to their own records; others give contact details). */
export const POST = handler(async (req) => {
  const user = await getSessionUser();
  const student = user?.role === "STUDENT" ? user : null;
  await throttle(`support-ticket:${student ? student.id : await clientIp()}`, student ? 10 : 5, 60 * 60);
  const input = await parseBody(req, ticketSchema);
  return json(await createTicket(input, student?.id ?? null), 201);
});
