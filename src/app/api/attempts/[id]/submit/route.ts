import { triggerResultEmails } from "@/services/cet.service";
import { handler, json } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { submitAttempt } from "@/services/attempt.service";

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireStudent();
  const r = await submitAttempt(params.id, user.id);
  // SGSU CET: the score email goes out as soon as the result is visible (immediately when results are released at once).
  void triggerResultEmails();
  return json(r);
});
