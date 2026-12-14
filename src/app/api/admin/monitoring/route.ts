import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { monitoringOverview } from "@/services/results.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ exams: await monitoringOverview(), serverNow: new Date() });
});
