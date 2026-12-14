import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { pendingSubmissions } from "@/services/contributor.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ items: await pendingSubmissions() });
});
