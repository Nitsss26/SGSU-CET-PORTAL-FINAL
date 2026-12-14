import { handler, json } from "@/lib/api";
import { clientIp, throttle } from "@/lib/auth";
import { razorpayOrder } from "@/services/cet.service";

/** Razorpay: create an order for the registration fee (amount decided by the server). */
export const POST = handler<{ token: string }>(async (_req, { params }) => {
  await throttle(`cet-rzp-order:${await clientIp()}`, 30, 15 * 60);
  return json(await razorpayOrder(params.token));
});
