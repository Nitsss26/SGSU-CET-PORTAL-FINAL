import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { discountSchema } from "@/lib/validation/cet";
import { assignDiscount } from "@/services/cet.service";

/** Assign a discount on the examination fee (before payment). */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  return json(await assignDiscount(params.id, await parseBody(req, discountSchema), admin.id));
});