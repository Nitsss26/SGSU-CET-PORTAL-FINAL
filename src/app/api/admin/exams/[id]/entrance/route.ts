import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { entranceSetupSchema } from "@/lib/validation/cet";
import { getEntranceForBase, saveEntranceSetup } from "@/services/cet.service";

/** Entrance setup of a blueprint exam (made in the Entrance Examination tab). */
export const GET = handler<{ id: string }>(async (_req, { params }) => {
  await requireAdmin();
  return json(await getEntranceForBase(params.id));
});

export const PUT = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  return json({ entrance: await saveEntranceSetup(params.id, await parseBody(req, entranceSetupSchema), admin.id) });
});
