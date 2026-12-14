import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireSuperAdmin } from "@/lib/auth";
import { passwordSchema } from "@/lib/validation/auth";
import { superSetAdminPassword, superUpdateAdmin } from "@/services/super-admin.service";

const schema = z.object({
  status: z.enum(["active", "disabled"]).optional(),
  isSuperAdmin: z.boolean().optional(),
  /** Set this password, or generate one when `generatePassword` is true. */
  password: passwordSchema.optional(),
  generatePassword: z.boolean().optional(),
});

/** Super admin: change an administrator's password, status or super-admin access. */
export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const sup = await requireSuperAdmin();
  const input = await parseBody(req, schema);
  if (input.password || input.generatePassword) return json(await superSetAdminPassword(params.id, input.password ?? null, sup.id));
  return json(await superUpdateAdmin(params.id, { status: input.status, isSuperAdmin: input.isSuperAdmin }, sup.id));
});