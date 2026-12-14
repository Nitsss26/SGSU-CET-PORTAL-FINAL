import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { mockPayment } from "@/services/cet.service";

const schema = z.object({ outcome: z.enum(["success", "failed", "cancelled"]) });

/** Test transactions only (PAYMENT_MODE=mock; never on a public production server). */
export const POST = handler<{ token: string }>(async (req, { params }) => {
  const { outcome } = await parseBody(req, schema);
  return json(await mockPayment(params.token, outcome));
});
