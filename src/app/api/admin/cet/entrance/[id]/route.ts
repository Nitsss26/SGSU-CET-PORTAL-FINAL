import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { deleteEntrance, getEntrance } from "@/services/cet.service";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  return json({ entrance: await getEntrance(params.id) });
});

export const DELETE = handler<{ id: string }>(async (_req, { params }) => {
  const admin = await requireAdmin();
  return json({ ok: true, ...(await deleteEntrance(params.id, admin.id)) });
});
