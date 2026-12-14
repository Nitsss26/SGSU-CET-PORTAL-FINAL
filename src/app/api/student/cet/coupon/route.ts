import { handler, json, parseBody } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { applyCouponSchema } from "@/lib/validation/cet";
import { applyCoupon, removeCoupon } from "@/services/cet.service";

/** Apply a discount code to the booking (the server recalculates the fee). */
export const POST = handler(async (req) => {
  const user = await requireStudent();
  const { code } = await parseBody(req, applyCouponSchema);
  return json({ booking: await applyCoupon(user.id, code) });
});

/** Remove the applied discount code. */
export const DELETE = handler(async () => {
  const user = await requireStudent();
  return json({ booking: await removeCoupon(user.id) });
});