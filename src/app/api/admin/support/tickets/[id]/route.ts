import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { adminReplySchema } from "@/lib/validation/support";
import { adminReply, adminTicket } from "@/services/support.service";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  return json({ ticket: await adminTicket(params.id) });
});

/** Reply to the student, add an internal note and/or change the status. */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  return json(await adminReply(params.id, admin.id, await parseBody(req, adminReplySchema)));
});
