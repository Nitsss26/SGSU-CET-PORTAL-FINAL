import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { supportSettingsSchema } from "@/lib/validation/support";
import { getSupportSettings, saveSupportSettings } from "@/services/support.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ settings: await getSupportSettings() });
});

export const PUT = handler(async (req) => {
  const admin = await requireAdmin();
  return json({ settings: await saveSupportSettings(await parseBody(req, supportSettingsSchema), admin.id) });
});
