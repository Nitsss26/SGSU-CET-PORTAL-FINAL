import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { documentReviewSchema } from "@/lib/validation/cet";
import { reviewDocument } from "@/services/cet.service";

/** Verify / reject / request a new upload of a student's photograph or identity document. */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  return json(await reviewDocument(params.id, await parseBody(req, documentReviewSchema), admin.id));
});