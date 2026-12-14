import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { couponUpdateSchema } from "@/lib/validation/cet";
import { setCouponActive } from "@/services/cet.service";

/** Switch a discount code on or off. */
export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  const { isActive } = await parseBody(req, couponUpdateSchema);
  return json(await setCouponActive(params.id, isActive, admin.id));
});