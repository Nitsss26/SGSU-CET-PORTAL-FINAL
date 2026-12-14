import { handler, json } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { resendCredentials } from "@/services/cet.service";

/** New temporary password + new examination link by email. Passwords are never shown to admins. */
export const POST = handler<{ id: string }>(async (_req, { params }) => {
  const admin = await requireAdmin();
  return json(await resendCredentials(params.id, admin.id));
});
