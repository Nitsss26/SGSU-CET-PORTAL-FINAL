import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { publishEntrance } from "@/services/cet.service";

export const maxDuration = 120;
export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const admin = await requireAdmin();
  return json({ entrance: await publishEntrance(params.id, admin.id) });
});
