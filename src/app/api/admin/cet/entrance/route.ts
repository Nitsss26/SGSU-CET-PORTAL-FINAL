import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { listEntrances } from "@/services/cet.service";

export const GET = handler(async () => {
  await requireAdmin();
  return json({ entrances: await listEntrances() });
});
