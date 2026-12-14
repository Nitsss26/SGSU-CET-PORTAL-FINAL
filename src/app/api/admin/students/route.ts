import { handler, json, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { listStudents } from "@/services/results.service";
import { studentQuerySchema } from "./schema";
import { cetSummaryForStudents } from "@/services/cet.service";

export const GET = handler(async (req) => {
  await requireAdmin();
  const data = await listStudents(parseQuery(req, studentQuerySchema));
  // CET students: booked slot and whether the exam was given.
  const cet = await cetSummaryForStudents((data.items as { id: string }[]).map((i) => i.id));
  return json({ ...data, items: (data.items as { id: string }[]).map((i) => ({ ...i, cet: cet[i.id] ?? null })) });
});
