import { z } from "zod";
import { handler, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/models";
import { MIME, fileResponse } from "@/lib/export";
import { questionListQuerySchema } from "@/lib/validation/questions";
import { exportCodingQuestions } from "@/services/coding.service";

const schema = questionListQuerySchema.omit({ page: true, pageSize: true, sort: true, subject: true }).extend({ format: z.enum(["jsonl", "csv"]).default("jsonl") });

/** Downloads the (filtered) Coding questions in the dataset JSONL format or as CSV. */
export const GET = handler(async (req) => {
  const admin = await requireAdmin();
  const { format, ...q } = parseQuery(req, schema);
  const { body, count } = await exportCodingQuestions(q, format);
  await audit(admin.id, "coding.export", "Question", "", { format, count });
  const stamp = new Date().toISOString().slice(0, 10);
  return fileResponse(body, `sgsu-coding-questions-${stamp}.${format}`, format === "csv" ? MIME.csv : "application/x-ndjson; charset=utf-8");
});
