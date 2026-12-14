import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { cetDashboardSummary, triggerResultEmails } from "@/services/cet.service";

export const GET = handler(async () => {
  await requireAdmin();
  void triggerResultEmails();
  return json(await cetDashboardSummary());
});
