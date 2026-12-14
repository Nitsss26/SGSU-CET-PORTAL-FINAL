import { handler, json } from "@/lib/api";
import { requireStudent, throttle } from "@/lib/auth";
import { studentRazorpayOrder } from "@/services/cet.service";

/** Razorpay order for the held slot (amount decided by the server, discount applied). */
export const POST = handler(async () => {
  const user = await requireStudent();
  await throttle(`cet-rzp:${user.id}`, 30, 15 * 60);
  return json(await studentRazorpayOrder(user.id));
});