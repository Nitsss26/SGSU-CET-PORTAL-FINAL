import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { couponCreateSchema } from "@/lib/validation/cet";
import { createCoupons, listCoupons } from "@/services/cet.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ coupons: await listCoupons() });
});

/** Create one common code (e.g. MERIT50) or a batch of one-time codes. */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const input = await parseBody(req, couponCreateSchema);
  return json(await createCoupons({ ...input, entranceExamId: input.entranceExamId || null }, admin.id), { status: 201 });
});