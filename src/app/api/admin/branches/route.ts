import { z } from "zod";
import { handler, json, parseBody, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { branchSchema, createBranch, listBranches } from "@/services/academic.service";

const query = z.object({ search: z.string().trim().max(100).optional(), status: z.enum(["active", "inactive", "all"]).default("all") });

export const GET = handler(async (req) => {
  await requireAdmin();
  const q = parseQuery(req, query);
  return json({ items: await listBranches({ ...q, withCounts: true }) });
});

export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  return json({ branch: await createBranch(await parseBody(req, branchSchema), admin.id) }, 201);
});
