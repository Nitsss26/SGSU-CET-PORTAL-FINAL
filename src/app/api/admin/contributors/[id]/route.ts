import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { setContributorStatus } from "@/services/contributor.service";

export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  const { status } = await parseBody(req, z.object({ status: z.enum(["active", "disabled"]) }));
  return json(await setContributorStatus(params.id, status, admin.id));
});
