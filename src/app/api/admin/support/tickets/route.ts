import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { listTickets } from "@/services/support.service";

export const GET = handler(async (req) => {
  await requireAdmin();
  const sp = req.nextUrl.searchParams;
  return json(await listTickets({ status: sp.get("status") ?? "", kind: sp.get("kind") ?? "", search: sp.get("search") ?? "" }));
});
