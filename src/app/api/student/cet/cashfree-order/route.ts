import { handler, json } from "@/lib/api";
import { requireStudent, throttle } from "@/lib/auth";
import { studentCashfreeOrder } from "@/services/cet.service";

/** Cashfree order for the held slot (amount decided by the server, discount applied). */
export const POST = handler(async () => {
  const user = await requireStudent();
  await throttle(`cet-cf:${user.id}`, 30, 15 * 60);
  return json(await studentCashfreeOrder(user.id));
});