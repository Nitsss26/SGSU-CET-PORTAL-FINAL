import { z } from "zod";
import { handler, json, parseBody } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { deleteStudents } from "@/services/results.service";

const schema = z.object({ ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(500) });

/** Delete several students at once (students in the middle of an exam are skipped). */
export const POST = handler(async (req) => {
  const admin = await requireAdmin();
  const { ids } = await parseBody(req, schema);
  return json(await deleteStudents(ids, admin.id));
});
