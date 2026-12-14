import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { decisionSchema } from "@/lib/validation/support";
import { adminDecide } from "@/services/support.service";

/** Admin decision on an examination review / reattempt request (never automatic). */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  return json(await adminDecide(params.id, admin.id, await parseBody(req, decisionSchema)));
});
