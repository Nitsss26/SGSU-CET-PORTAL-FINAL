import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { setProfilesVerified } from "@/services/academic.service";

const schema = z.object({ ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(1000), verified: z.boolean() });

/** Confirms (or withdraws confirmation of) students' academic profiles in bulk. Incomplete profiles are skipped. */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const { ids, verified } = await parseBody(req, schema);
  return json(await setProfilesVerified(ids, verified, admin.id));
});
