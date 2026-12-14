import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { ensureBundledQuestions } from "@/services/local-dataset.service";
import { dashboardStats } from "@/services/results.service";

export const maxDuration = 60;

export const GET = handler(async () => {
  const admin = await requireAdmin();
  await ensureBundledQuestions(admin.id);
  return json(await dashboardStats());
});
