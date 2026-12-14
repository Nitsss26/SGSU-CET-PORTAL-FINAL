import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { registrationDetails } from "@/services/cet.service";

/** Complete CET details of one student (no passwords). */
export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  return json({ details: await registrationDetails(params.id) });
});