import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { sendPaymentReminder } from "@/services/cet.service";

/** Email a registered student to book a slot and pay. */
export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const admin = await requireAdmin();
  return json(await sendPaymentReminder(params.id, admin.id));
});