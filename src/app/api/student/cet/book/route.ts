import { handler, json, parseBody } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { bookSlotSchema } from "@/lib/validation/cet";
import { bookSlot } from "@/services/cet.service";

/** Hold an examination slot for the checkout period (confirmed only after payment). */
export const POST = handler(async (req) => {
  const user = await requireStudent();
  return json({ booking: await bookSlot(user.id, await parseBody(req, bookSlotSchema)) });
});