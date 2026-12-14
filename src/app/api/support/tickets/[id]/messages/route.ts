import { handler, json, parseBody } from "@/lib/api";
import { requireStudent, throttle } from "@/lib/auth";
import { messageSchema } from "@/lib/validation/support";
import { studentAddMessage } from "@/services/support.service";

/** Student adds more information to their own request. */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireStudent();
  await throttle(`support-msg:${user.id}`, 30, 60 * 60);
  const { message } = await parseBody(req, messageSchema);
  return json({ ticket: await studentAddMessage(params.id, user.id, message) });
});
