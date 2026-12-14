import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { Passage, Question } from "@/models";
import { suggestMapping } from "@/lib/dataset/normalize";
import { parseByFormat } from "@/lib/dataset/parse-files";

const dir = path.join(process.cwd(), "public", "samples");
const userId = new Types.ObjectId();

beforeAll(() => setupTestDb("samples"));
afterAll(teardownTestDb);

describe("published sample import formats", () => {
  for (const fmt of ["json", "jsonl", "csv"] as const) {
    it(`${fmt.toUpperCase()} sample imports cleanly with every question type`, async () => {
      await Question.deleteMany({});
      await Passage.deleteMany({});
      const { commitImport } = await import("@/services/import.service");
      const text = fs.readFileSync(path.join(dir, `sgsu-sample-questions.${fmt}`), "utf8");
      const p = parseByFormat(fmt, text);
      expect(p.errors).toEqual([]);
      const r = await commitImport([{ file: `sample.${fmt}`, rows: p.rows, parseErrors: p.errors }], { sourceType: `${fmt}_upload`, mapping: suggestMapping(p.columns) }, { userId });
      expect(r.stats.successfullyImported).toBe(6);
      const qs = await Question.find({}).lean();
      expect(qs.every((q) => q.issues.length === 0)).toBe(true);
      expect(qs.map((q) => q.questionType).sort()).toEqual(["multiple_correct", "multiple_correct", "numerical", "single_correct", "single_correct", "single_correct"]);
      expect(qs.find((q) => q.subject === "Logical Reasoning")?.options).toHaveLength(3);
      expect(qs.find((q) => q.subject === "Mathematics")?.correctOptions).toEqual([1, 3]);
      const passages = await Passage.find({}).lean();
      expect(passages).toHaveLength(1);
      expect(qs.filter((q) => String(q.passageId) === String(passages[0]._id))).toHaveLength(2);
    });
  }
});
