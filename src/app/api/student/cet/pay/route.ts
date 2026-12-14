import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireStudent, throttle } from "@/lib/auth";
import { studentMockPay } from "@/services/cet.service";

const schema = z.object({ outcome: z.enum(["success", "failed", "cancelled"]) });

/** Test payment (restricted mock mode) or confirmation of a fully discounted booking. */
export const POST = handler(async (req) => {
  const user = await requireStudent();
  await throttle(`cet-pay:${user.id}`, 30, 15 * 60);
  const { outcome } = await parseBody(req, schema);
  return json(await studentMockPay(user.id, outcome));
});