import { handler, json } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { myTicket } from "@/services/support.service";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireStudent();
  return json({ ticket: await myTicket(params.id, user.id) });
});
