import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { getBranding, systemSettingsSchema, updateBranding } from "@/services/system-settings.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ settings: await getBranding() });
});

export const PATCH = handler(async (req) => {
  const admin = await requireAdmin();
  return json({ settings: await updateBranding(await parseBody(req, systemSettingsSchema), admin.id) });
});
