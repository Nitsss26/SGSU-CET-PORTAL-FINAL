import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { autoOfferSchema } from "@/lib/validation/cet";
import { getAutoOffer, saveAutoOffer } from "@/services/cet.service";

/** Automatic offer: every student gets a personal one-time code (e.g. 40 %) applied when booking. */
export const GET = handler(async () => {
  await requireAdmin();
  return json(await getAutoOffer());
});

export const PUT = handler(async (req) => {
  const admin = await requireAdmin();
  return json(await saveAutoOffer(await parseBody(req, autoOfferSchema), admin.id));
});