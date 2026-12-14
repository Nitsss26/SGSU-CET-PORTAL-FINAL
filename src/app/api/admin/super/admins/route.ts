import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireSuperAdmin } from "@/lib/auth";
import { emailSchema, passwordSchema } from "@/lib/validation/auth";
import { listAdmins, superCreateAdmin } from "@/services/super-admin.service";

/** Super admin: every administrator with the password and activity counts. */
export const GET = handler(async () => {
  await requireSuperAdmin();
  return json({ admins: await listAdmins() });
});

const schema = z.object({ fullName: z.string().trim().min(2).max(120), email: emailSchema, password: z.union([passwordSchema, z.literal(""), z.null()]).default(null) });

export const POST = handler(async (req) => {
  const sup = await requireSuperAdmin();
  const input = await parseBody(req, schema);
  return json(await superCreateAdmin(input, sup.id), { status: 201 });
});