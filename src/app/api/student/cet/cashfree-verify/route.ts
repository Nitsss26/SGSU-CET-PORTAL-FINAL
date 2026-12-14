import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { cashfreeConfirm } from "@/services/cet.service";

const schema = z.object({ orderId: z.string().min(1).max(100) });

/** After the Cashfree checkout: the server asks Cashfree whether the order is PAID before confirming the slot. */
export const POST = handler(async (req) => {
  const user = await requireStudent();
  const b = await parseBody(req, schema);
  return json(await cashfreeConfirm(b.orderId, { studentId: user.id }));
});