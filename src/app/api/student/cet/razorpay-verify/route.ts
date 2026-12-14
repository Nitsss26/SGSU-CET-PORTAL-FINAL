import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireStudent } from "@/lib/auth";
import { razorpayConfirm } from "@/services/cet.service";

const schema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

/** Razorpay checkout success: the server verifies the signature before confirming the slot. */
export const POST = handler(async (req) => {
  const user = await requireStudent();
  const b = await parseBody(req, schema);
  return json(await razorpayConfirm(b.razorpay_order_id, b.razorpay_payment_id, { signature: b.razorpay_signature, studentId: user.id }));
});