import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { branchSchema, setBranchStatus, updateBranch } from "@/services/academic.service";

const patch = z.union([z.object({ action: z.literal("status"), status: z.enum(["active", "inactive"]) }), z.object({ action: z.literal("update"), data: branchSchema })]);

/** Edit a branch or (de)activate it. Branches are never deleted: exams and students keep their references. */
export const PATCH = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireAdmin();
  const body = await parseBody(req, patch);
  const branch = body.action === "status" ? await setBranchStatus(params.id, body.status, admin.id) : await updateBranch(params.id, body.data, admin.id);
  return json({ branch });
});
