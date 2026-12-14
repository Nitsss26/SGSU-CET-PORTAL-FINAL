import { handler, json } from "@/lib/api";
import { requireContributor } from "@/lib/auth";
import { badRequest } from "@/lib/errors";
import { detectFormat, parseByFormat } from "@/lib/dataset/parse-files";
import { suggestMapping } from "@/lib/dataset/normalize";
import { commitImport } from "@/services/import.service";
import { Types } from "mongoose";

const MAX = 5 * 1024 * 1024;

/** Contributor upload (JSON, JSONL or CSV). Everything imported waits for an administrator's verification. */
export const POST = handler(async (req) => {
  const user = await requireContributor();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Choose a file to upload.");
  if (file.size > MAX) throw badRequest("The file is larger than 5 MB.");
  const format = detectFormat(file.name);
  if (!format) throw badRequest("Upload a .json, .jsonl or .csv file.");
  const parsed = parseByFormat(format, await file.text());
  if (!parsed.rows.length) throw badRequest(parsed.errors[0]?.message ?? "The file has no questions.");
  const r = await commitImport(
    [{ file: file.name, rows: parsed.rows, parseErrors: parsed.errors }],
    { sourceType: `${format}_upload` as const, mapping: suggestMapping(parsed.columns), reviewRequired: true },
    { userId: new Types.ObjectId(user.id), filename: file.name, skipFlagged: true },
  );
  return json({ stats: r.stats, errors: r.errors.slice(0, 50), parseErrors: parsed.errors.slice(0, 50) });
});
