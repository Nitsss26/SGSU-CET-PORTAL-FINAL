import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { makeDocx } from "../helpers/docx";
import { Question } from "@/models";
import { examConfigSchema } from "@/lib/validation/exams";
import { categoryFromFilename, classifyTopic, estimateDifficulty } from "@/lib/placement/classify";

let adminId: string;

const TECH = [
  "SECTION A: TECHNICAL KNOWLEDGE",
  "1. Which data structure follows LIFO?",
  "A. Queue", "B. Stack", "C. Tree", "D. Graph",
  "2. Binary search on a sorted array takes:",
  "A. O(n)", "B. O(n²)", "C. O(log n)", "D. O(1)",
  "SECTION B: SQL",
  "3. Which SQL clause filters groups after aggregation?",
  "A. WHERE", "B. HAVING", "C. ORDER BY", "D. JOIN",
  "4. Which SQL JOIN returns only matching rows from both tables? [mock-answer: A]",
  "A. INNER JOIN", "B. LEFT JOIN", "C. RIGHT JOIN", "D. FULL JOIN",
  "5. In SQL, which statement is hard to say without more context and has no reliable answer?",
  "A. One", "B. Two", "C. Three", "D. Four",
  "ANSWER KEY",
  "1. B     2. C     3. B",
];

const PCM = [
  "SECTION A — PHYSICS (Q1–Q2)",
  "1. A uniform rod of mass M, length L is hinged at one end and released from horizontal. Determine its angular velocity at the vertical position, assuming no friction at the hinge.",
  "(A) √(3g/L)", "(B) √(6g/L)", "(C) √(2g/L)", "(D) √(g/L)",
  "2. The block in the figure is on a smooth incline. Find its acceleration.",
  "(A) g/2", "(B) g", "(C) 2g", "(D) 0",
  "SECTION C — MATHEMATICS (Q3–Q3)",
  "3. The sum of binomial coefficients ^n C_0 + ^n C_1 + ... + ^n C_n is:",
  "(A) 2^n     (B) 2^(n-1)     (C) n²     (D) 2^(n+1) - 1",
  "ANSWER KEY — EXAMINER COPY",
];

async function svc() {
  return { ...(await import("@/services/placement.service")), ...(await import("@/services/exam.service")), ...(await import("@/services/question.service")) };
}

beforeAll(async () => {
  process.env.AI_PROVIDER = "mock";
  await setupTestDb("placement");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 5, Medium: 5, Hard: 5 } });
});
afterAll(async () => {
  delete process.env.AI_PROVIDER;
  await teardownTestDb();
});

describe("rules", () => {
  it("classifies files: Non-Technical names before Technical, PCM is Non-Technical", () => {
    expect(categoryFromFilename("Non_Tech_2.docx")).toBe("non_technical");
    expect(categoryFromFilename("NON_tech_question.docx")).toBe("non_technical");
    expect(categoryFromFilename("techncal_question.docx")).toBe("technical");
    expect(categoryFromFilename("JEE_100_Questions_PCM.docx")).toBe("non_technical");
    expect(categoryFromFilename("Physics set.docx")).toBe("non_technical");
  });
  it("assigns topics from content and difficulty per question", () => {
    expect(classifyTopic({ text: "What is the time complexity of binary search?", category: "technical" }).topic).toBe("Binary Search");
    expect(classifyTopic({ text: "Which SQL JOIN returns only matching rows?", category: "technical" })).toMatchObject({ subject: "Computer Science", chapter: "DBMS", topic: "SQL" });
    expect(classifyTopic({ text: "A body obeys Newton's second law; the friction force on the block is", category: "non_technical", section: "PHYSICS" })).toMatchObject({ subject: "Physics", topic: "Laws of Motion" });
    expect(classifyTopic({ text: "What is 20% of 150?", category: "non_technical" })).toMatchObject({ subject: "Quantitative Aptitude", topic: "Percentages" });
    const easy = estimateDifficulty({ text: "Which memory is volatile?", options: ["ROM", "SSD", "RAM", "Flash"] });
    const hard = estimateDifficulty({ text: "Linearise the electric force about the origin and determine both the stability along the two axes and the angular frequency ω=√(4kq/(ma³)) for small oscillations, assuming q, Q > 0.", options: ["stable along x, unstable along y; ω=√(4kₑqQ/(ma³))", "b", "c", "d"], subject: "Physics", fileHint: "JEE_Advanced" });
    expect(easy.level).toBe("Easy");
    expect(hard.level).toBe("Hard");
  });
});

describe("upload pipeline", () => {
  it("imports a Technical Word file: answer key, AI-solved missing answer, unresolved answer kept out of exams", async () => {
    const { processPlacementUpload } = await svc();
    const s = await processPlacementUpload([{ name: "techncal_question.docx", data: await makeDocx(TECH) }], adminId);
    expect(s).toMatchObject({ totalFiles: 1, extracted: 5, imported: 5, technical: 5, nonTechnical: 0, answersExtracted: 3, answersResolvedByAi: 1, unresolved: 1, examReady: 4 });
    const qs = await Question.find({ bank: "training_placement" }).sort({ originalQuestionId: 1 }).lean();
    expect(qs).toHaveLength(5);
    const q4 = qs.find((q) => q.questionText.startsWith("Which SQL JOIN"))!;
    expect(q4).toMatchObject({ correctOption: 1, answerSource: "ai_generated", answerStatus: "complete", verificationStatus: "verified", placementCategory: "technical" });
    expect(q4.explanation).toContain("option A");
    const q5 = qs.find((q) => q.questionText.includes("no reliable answer"))!;
    expect(q5).toMatchObject({ answerStatus: "incomplete", correctOption: null });
    const q1 = qs.find((q) => q.questionText.includes("LIFO"))!;
    expect(q1).toMatchObject({ correctOption: 2, answerSource: "uploaded", subject: "Coding", topic: "Stacks & Queues" });
  });

  it("re-uploading the same file adds nothing", async () => {
    const { processPlacementUpload } = await svc();
    const s = await processPlacementUpload([{ name: "techncal_question.docx", data: await makeDocx(TECH) }], adminId);
    expect(s.imported).toBe(0);
    expect(s.duplicates).toBe(5);
    expect(await Question.countDocuments({ bank: "training_placement" })).toBe(5);
  });

  it("imports a Non-Technical PCM paper with a figure and a table answer key", async () => {
    const { processPlacementUpload } = await svc();
    const data = await makeDocx(PCM, { imageAfter: 6, table: [["Q", "Ans", "Key step / working"], ["1", "A", "Energy: Mg L/2 = ½(ML²/3)ω²."], ["2", "A", "a = g sin30°."], ["3", "A", "Put x = 1 in (1+x)^n."]] });
    const s = await processPlacementUpload([{ name: "JEE_PCM_set.docx", data }], adminId);
    expect(s).toMatchObject({ imported: 3, nonTechnical: 3, answersExtracted: 3, unresolved: 0 });
    const fig = await Question.findOne({ bank: "training_placement", questionText: /block in the figure/ }).lean();
    expect(fig!.questionImages[0]).toMatch(/^\/api\/images\/[a-f0-9]{24}$/);
    expect(fig!.subject).toBe("Physics");
    const rod = await Question.findOne({ bank: "training_placement", questionText: /uniform rod/ }).lean();
    expect(rod!.explanation).toContain("ω²");
    const binom = await Question.findOne({ bank: "training_placement", questionText: /binomial/ }).lean();
    expect(binom!.options).toEqual(["2^n", "2^(n-1)", "n²", "2^(n+1) - 1"]);
    expect(binom!.subject).toBe("Mathematics");
  });

  it("keeps the database bank unchanged and lists the banks separately", async () => {
    const { listQuestions, questionStats } = await svc();
    const { questionListQuerySchema } = await import("@/lib/validation/questions");
    const db = await listQuestions(questionListQuerySchema.parse({}));
    expect(db.total).toBe(15);
    const tp = await listQuestions(questionListQuerySchema.parse({ bank: "training_placement", placementCategory: "technical" }));
    expect(tp.total).toBe(5);
    const st = await questionStats({ bank: "training_placement" });
    expect(st.byCategory).toEqual({ technical: 5, non_technical: 3 });
  });

  it("saving an answer makes an incomplete question exam-ready", async () => {
    const { setPlacementAnswer } = await svc();
    const q5 = await Question.findOne({ bank: "training_placement", answerStatus: "incomplete" }).lean();
    await setPlacementAnswer(String(q5!._id), 2, "Because.", adminId);
    expect(await Question.findById(q5!._id).lean()).toMatchObject({ answerStatus: "complete", correctOption: 2, answerSource: "manual" });
    await Question.updateOne({ _id: q5!._id }, { $set: { answerStatus: "incomplete", correctOption: null } });
  });
});

describe("exam generation from both banks", () => {
  const base = { durationMinutes: 30, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 86_400_000).toISOString() };

  it("draws only answer-complete placement questions and never from the wrong bank", async () => {
    const { createExam, generateExamPaper, availabilityFor } = await svc();
    const { ExamQuestion } = await import("@/models");
    const sel = { banks: ["training_placement"], placementCategories: ["technical"] };
    const cfg = examConfigSchema.parse({ ...base, title: "Technical Placement Test", totalQuestions: 4, subjectDistribution: [{ subject: "Coding", count: 2 }, { subject: "Computer Science", count: 2 }], selection: sel });
    const avail = await availabilityFor(cfg);
    const total = (s: string) => Object.values(avail[s] ?? {}).reduce((a, n) => a + n, 0);
    expect(total("Coding") + total("Computer Science")).toBe(4); // the unresolved one is excluded
    const e = await createExam(cfg, adminId);
    await generateExamPaper(String(e._id), adminId);
    const paper = await ExamQuestion.find({ examId: e._id }).lean();
    const ids = paper.map((p) => p.questionId);
    const src = await Question.find({ _id: { $in: ids } }).lean();
    expect(src.every((q) => q.bank === "training_placement" && q.answerStatus === "complete" && q.placementCategory === "technical")).toBe(true);
  });

  it("reports the real shortage instead of changing counts", async () => {
    const { createExam, generateExamPaper } = await svc();
    const e = await createExam(examConfigSchema.parse({ ...base, title: "Too big", totalQuestions: 6, subjectDistribution: [{ subject: "Coding", count: 6 }], selection: { banks: ["training_placement"] } }), adminId);
    await expect(generateExamPaper(String(e._id), adminId)).rejects.toThrow(/Coding/);
  });

  it("combines the database bank and the placement bank", async () => {
    const { createExam, generateExamPaper } = await svc();
    const { ExamQuestion } = await import("@/models");
    const e = await createExam(examConfigSchema.parse({ ...base, title: "Both banks", totalQuestions: 6, subjectDistribution: [{ subject: "Physics", count: 4 }, { subject: "Mathematics", count: 1 }, { subject: "Coding", count: 1 }], selection: { banks: ["database", "training_placement"] } }), adminId);
    await generateExamPaper(String(e._id), adminId);
    const ids = (await ExamQuestion.find({ examId: e._id }).lean()).map((p) => p.questionId);
    const banks = new Set((await Question.find({ _id: { $in: ids } }).lean()).map((q) => q.bank));
    expect(banks).toEqual(new Set(["database", "training_placement"]));
  });
});

describe("solving stored missing answers", () => {
  it("re-uploads complete earlier incomplete copies and the AI button solves cross-checked answers only", async () => {
    const { processPlacementUpload, resolveMissingAnswers } = await svc();
    const lines = ["SECTION B: SQL", "1. Which SQL keyword sorts rows? [mock-answer: C]", "A. WHERE", "B. GROUP", "C. ORDER BY", "D. LIMIT", "2. Which keyword removes duplicate rows in SQL?", "A. UNIQUE", "B. DISTINCT", "C. ONLY", "D. SINGLE"];
    process.env.AI_PROVIDER = "";
    const first = await processPlacementUpload([{ name: "tech_extra.docx", data: await makeDocx(lines) }], adminId);
    expect(first).toMatchObject({ imported: 2, unresolved: 2, ai: { enabled: false } });
    await expect(resolveMissingAnswers(adminId)).rejects.toThrow(/AI is not configured/);
    process.env.AI_PROVIDER = "mock";
    const r = await resolveMissingAnswers(adminId);
    expect(r.solved).toBeGreaterThanOrEqual(1);
    expect(await Question.findOne({ questionText: /sorts rows/ }).lean()).toMatchObject({ correctOption: 3, answerStatus: "complete", answerSource: "ai_generated" });
    expect(await Question.findOne({ questionText: /removes duplicate/ }).lean()).toMatchObject({ answerStatus: "incomplete" });
    const again = await processPlacementUpload([{ name: "tech_extra.docx", data: await makeDocx([...lines, "ANSWER KEY", "1. C   2. B"]) }], adminId);
    expect(again.imported).toBe(0);
    expect(await Question.findOne({ questionText: /removes duplicate/ }).lean()).toMatchObject({ answerStatus: "complete", correctOption: 2, answerSource: "uploaded" });
  });
});
