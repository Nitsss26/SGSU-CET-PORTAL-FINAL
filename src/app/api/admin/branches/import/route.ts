import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { importBranches } from "@/services/academic.service";

const schema = z.object({ csv: z.string().max(200_000) });

/** Imports the institution's official branch list (CSV lines: name, code, department, program, years, semesters per year). */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const { csv } = await parseBody(req, schema);
  return json(await importBranches(csv, admin.id));
});
