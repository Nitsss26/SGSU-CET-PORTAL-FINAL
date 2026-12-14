import { z } from "zod";
import { handler, json, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { resultsOverview } from "@/services/results.service";

export const GET = handler(async (req) => {
  await requireAdmin();
  const { search } = parseQuery(req, z.object({ search: z.string().trim().max(100).optional() }));
  return json({ exams: await resultsOverview({ search }) });
});
