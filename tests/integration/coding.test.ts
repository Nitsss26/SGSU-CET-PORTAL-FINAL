import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser } from "../helpers/fixtures";
import { ExamQuestion, Question } from "@/models";
import { LOCAL_DATASET_MAPPING, suggestMapping } from "@/lib/dataset/normalize";
import { parseJsonl } from "@/lib/dataset/parse-files";
import { examConfigSchema } from "@/lib/validation/exams";
import { CODING_TOPIC_TARGETS } from "@/lib/constants";
import { AppError } from "@/lib/errors";

let adminId: Types.ObjectId;
const FILE = "coding/sgsu_coding_verified.jsonl";
const now = Date.now();

async function svc() {
  const [local, imp, exam, coding] = await Promise.all([
    import("@/services/local-dataset.service"),
    import("@/services/import.service"),
    import("@/services/exam.service"),
    import("@/services/coding.service"),
  ]);
  return { ...local, ...imp, ...exam, ...coding };
}

async function codingExam(count: number, avoidRecentDays = 0, title = `Coding ${count} ${Math.random()}`) {
  const { createExam } = await svc();
  return createExam(
    examConfigSchema.parse({
      title,
      durationMinutes: 60,
      totalQuestions: count,
      startDate: new Date(now - 60_000).toISOString(),
      endDate: new Date(now + 86_400_000).toISOString(),
      subjectDistribution: [{ subject: "Coding", count }],
      difficultyDistribution: { Easy: Math.round(count * 0.3), Medium: Math.round(count * 0.4), Hard: count - Math.round(count * 0.3) - Math.round(count * 0.4) },
      selection: { mode: "random", avoidRecentDays },
    }),
    String(adminId),
  );
}

beforeAll(async () => {
  await setupTestDb("coding");
  adminId = (await createAdminUser())._id;
});
afterAll(teardownTestDb);

describe("Coding bank import", () => {
  it("imports all 1,000 shipped questions as verified, with language and verification metadata", async () => {
    const { loadLocalFiles, commitImport } = await svc();
    const { inputs, ambiguousImages } = loadLocalFiles([FILE]);
    const r = await commitImport(inputs, { sourceType: "local_dataset", mapping: LOCAL_DATASET_MAPPING, ambiguousImages, removeUnusable: true }, { userId: adminId });
    expect(r.stats.successfullyImported).toBe(1000);
    expect(await Question.countDocuments({ subject: "Coding", verificationStatus: "verified", "codeVerification.method": { $exists: true } })).toBe(1000);
    const q = await Question.findOne({ originalQuestionId: "SGSU-CD-0001" }).lean();
    expect(q?.language).toMatch(/^(python|c|cpp|java)$/);
    expect(q?.questionText).toContain("```");
    expect(q?.curationNotes.join(" ")).toMatch(/verified/i);
    expect(q?.sourceLicense).toMatch(/SGSU/);
    // Re-import is idempotent.
    const again = await commitImport(loadLocalFiles([FILE]).inputs, { sourceType: "local_dataset", mapping: LOCAL_DATASET_MAPPING }, { userId: adminId });
    expect(again.stats.successfullyImported).toBe(0);
  });

  it("does not trust verification claims in uploaded files", async () => {
    const { commitImport } = await svc();
    const line = JSON.stringify({ question: "Uploaded claim: what does print(7) print?", option_1: "7", option_2: "8", option_3: "6", option_4: "0", correct_option: 1, subject: "Coding", topic: "Arrays", difficulty: "Easy", language: "python", verification: { method: "code_execution", expected_output: "7" } });
    const p = parseJsonl(line);
    await commitImport([{ file: "u.jsonl", rows: p.rows, parseErrors: p.errors }], { sourceType: "jsonl_upload", mapping: suggestMapping(p.columns) }, { userId: adminId });
    const q = await Question.findOne({ questionText: /Uploaded claim/ }).lean();
    // Administrator uploads are trusted as ready for exams, but the file's "verified by running code" claim is not recorded.
    expect(q?.verificationStatus).toBe("verified");
    expect((q?.curationNotes ?? []).join(" ")).not.toMatch(/running the program/);
    expect(q?.language).toBe("python");
  });

  it("reports coverage against the topic targets", async () => {
    const { codingStats } = await svc();
    const s = await codingStats();
    expect(s.total).toBe(1001);
    for (const t of s.topics.filter((x) => x.target > 0)) {
      expect(t.total).toBe(CODING_TOPIC_TARGETS[t.topic as keyof typeof CODING_TOPIC_TARGETS] + (t.topic === "Arrays" ? 1 : 0));
    }
    expect(Object.values(s.byLanguage).reduce((a, n) => a + n, 0)).toBe(1001);
  });

  it("exports the filtered bank as JSONL and CSV", async () => {
    const { exportCodingQuestions } = await svc();
    const j = await exportCodingQuestions({ topic: "Graphs" }, "jsonl");
    expect(j.count).toBe(90);
    expect(JSON.parse(j.body.split("\n")[0])).toMatchObject({ subject: "Coding", topic: "Graphs" });
    const c = await exportCodingQuestions({ topic: "Graphs", difficulty: ["Hard"] }, "csv");
    expect(c.count).toBe(27);
    expect(c.body.split("\r\n")[0]).toContain("question_id");
  });
});

describe("Coding exams and repeat control", () => {
  it("generates a 50-question coding paper with the 30/40/30 split", async () => {
    const { generateExamPaper } = await svc();
    const exam = await codingExam(50);
    await generateExamPaper(String(exam._id), String(adminId));
    const qs = await ExamQuestion.find({ examId: exam._id }).lean();
    expect(qs).toHaveLength(50);
    expect(new Set(qs.map((q) => String(q.questionId))).size).toBe(50);
    const by = qs.reduce<Record<string, number>>((m, q) => ((m[q.questionSnapshot!.difficulty!] = (m[q.questionSnapshot!.difficulty!] ?? 0) + 1), m), {});
    expect(by).toEqual({ Easy: 15, Medium: 20, Hard: 15 });
  });

  it("skips questions used in other recent papers and stops with the exact shortage message", async () => {
    const { generateExamPaper, availabilityFor, SHORTAGE_MESSAGE } = await svc();
    const used = new Set((await ExamQuestion.find({}).lean()).map((q) => String(q.questionId)));
    const b = await codingExam(500, 30);
    await generateExamPaper(String(b._id), String(adminId));
    const bq = await ExamQuestion.find({ examId: b._id }).lean();
    expect(bq.filter((q) => used.has(String(q.questionId)))).toHaveLength(0);

    const avail = await availabilityFor({ subjectDistribution: [{ subject: "Coding", count: 0, difficulty: null, topics: [] }], selection: { mode: "random", sources: [], includeNumerical: false, manualQuestionIds: [], avoidRecentDays: 30 } });
    expect((avail.Coding.Easy ?? 0) + (avail.Coding.Medium ?? 0) + (avail.Coding.Hard ?? 0)).toBe(1001 - 550);

    const c = await codingExam(500, 30);
    const err = await generateExamPaper(String(c._id), String(adminId)).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).message.startsWith(SHORTAGE_MESSAGE)).toBe(true);
    expect(SHORTAGE_MESSAGE).toBe("Not enough eligible unique questions are available for the selected examination configuration.");

    // Without repeat control the same configuration succeeds.
    const d = await codingExam(500, 0);
    await expect(generateExamPaper(String(d._id), String(adminId))).resolves.toMatchObject({ count: 500 });
  });
});

describe("AI drafts", () => {
  it("are stored pending, labelled, and excluded from exams until verified", async () => {
    process.env.AI_PROVIDER = "mock";
    const { createAiDrafts, eligibleFilter } = await svc();
    const r = await createAiDrafts({ topic: "Arrays", difficulty: "Easy", language: "python", count: 3, focus: "" }, String(adminId));
    expect(r.created).toBe(3);
    const drafts = await Question.find({ sourceType: "ai_generated" }).lean();
    expect(drafts).toHaveLength(3);
    expect(drafts.every((d) => d.verificationStatus === "pending" && d.curationNotes[0].includes("not been verified"))).toBe(true);
    expect(await Question.countDocuments({ ...eligibleFilter({ subject: "Coding" }), sourceType: "ai_generated" })).toBe(0);
    await Question.updateOne({ _id: drafts[0]._id }, { verificationStatus: "verified" });
    expect(await Question.countDocuments({ ...eligibleFilter({ subject: "Coding" }), sourceType: "ai_generated" })).toBe(1);
    delete process.env.AI_PROVIDER;
  });

  it("reports when no provider is configured", async () => {
    const { createAiDrafts } = await svc();
    await expect(createAiDrafts({ topic: "Arrays", difficulty: "Easy", language: "c", count: 1, focus: "" }, String(adminId))).rejects.toThrow(/not configured/);
  });
});
