import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Types } from "mongoose";
import JSZip from "jszip";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser } from "../helpers/fixtures";
import { examConfigSchema } from "@/lib/validation/exams";
import { Attempt, Exam, Result, User } from "@/models";

let adminId: string;
beforeAll(async () => {
  await setupTestDb("ranking");
  adminId = String((await createAdminUser())._id);
});
afterAll(teardownTestDb);

async function setup(showRanking: boolean) {
  const { createExam } = await import("@/services/exam.service");
  const now = Date.now();
  const e = await createExam(examConfigSchema.parse({ title: `Rank ${now}`, durationMinutes: 30, totalQuestions: 3, startDate: new Date(now - 3_600_000).toISOString(), endDate: new Date(now + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 3 }] }), adminId);
  await Exam.updateOne({ _id: e._id }, { $set: { status: "published", "settings.resultRelease": "immediate", "settings.showRanking": showRanking } });
  const people: { id: string; attemptId: string; name: string }[] = [];
  for (const [i, score] of [8, 12, 8, 4].entries()) {
    const u = await createStudentUser();
    await User.updateOne({ _id: u._id }, { $set: { fullName: `Student ${i + 1}` } });
    const a = await Attempt.create({ examId: e._id, examVersion: 1, studentId: u._id, status: "submitted", isCurrent: true, startedAt: new Date(now - 60_000), submittedAt: new Date(now - 50_000 + i * 1000), deadlineAt: new Date(now), questionOrder: [] });
    await Result.create({ attemptId: a._id, examId: e._id, studentId: u._id, totalQuestions: 3, attemptedCount: 3, correctCount: 0, incorrectCount: 0, unansweredCount: 0, totalScore: score, maxScore: 12, percentage: (score / 12) * 100, passed: score >= 6 });
    people.push({ id: String(u._id), attemptId: String(a._id), name: `Student ${i + 1}` });
  }
  return { examId: e._id as Types.ObjectId, people };
}

describe("ranking", () => {
  it("orders by marks; equal marks share a rank (1, 2, 2, 4); admin rows and top performers carry the rank", async () => {
    const { examRanking, listExamResults } = await import("@/services/results.service");
    const { examId } = await setup(false);
    expect((await examRanking(examId)).map((r) => [r.totalScore, r.rank])).toEqual([[12, 1], [8, 2], [8, 2], [4, 4]]);
    const list = await listExamResults(String(examId), { page: 1, pageSize: 10, sort: "-score" } as never);
    expect(list.topPerformers.map((r) => [r.name, r.rank])).toEqual([["Student 2", 1], ["Student 1", 2], ["Student 3", 2]]);
    expect(list.items.map((r: { rank?: number | null }) => r.rank)).toEqual([1, 2, 2, 4]);
  });

  it("students see the ranking only when it is allowed and the exam has closed", async () => {
    const { getStudentResult } = await import("@/services/results.service");
    const off = await setup(false);
    await Exam.updateOne({ _id: off.examId }, { $set: { endDate: new Date(Date.now() - 1000) } });
    expect((await getStudentResult(off.people[0].attemptId, off.people[0].id)) as { ranking?: unknown }).toMatchObject({ ranking: null });

    const on = await setup(true);
    expect(((await getStudentResult(on.people[0].attemptId, on.people[0].id)) as { ranking?: unknown }).ranking).toBeNull(); // still open
    await Exam.updateOne({ _id: on.examId }, { $set: { endDate: new Date(Date.now() - 1000) } });
    const r = (await getStudentResult(on.people[3].attemptId, on.people[3].id)) as { ranking: { myRank: number; total: number; list: { name: string; me: boolean }[] } };
    expect(r.ranking).toMatchObject({ myRank: 4, total: 4 });
    expect(r.ranking.list.find((x) => x.me)!.name).toBe("Student 4");
  });
});

describe("Rankings page", () => {
  it("filters hide rows but every student keeps the overall rank", async () => {
    const { examRankingReport } = await import("@/services/results.service");
    const { examId, people } = await setup(false);
    await User.updateOne({ _id: people[3].id }, { $set: { academicCategory: "12th_passed", enrollmentNumber: "ROLL4" } });
    const all = await examRankingReport(String(examId));
    expect(all.totalRanked).toBe(4);
    const twelfth = await examRankingReport(String(examId), { segment: "12th" });
    expect(twelfth.rows.map((r) => [r.name, r.rank, r.enrollmentNumber])).toEqual([["Student 4", 4, "ROLL4"]]);
    expect((await examRankingReport(String(examId), { search: "student 2" })).rows.map((r) => r.rank)).toEqual([1]);
    expect((await examRankingReport(String(examId), { outcome: "failed" })).rows.map((r) => r.name)).toEqual(["Student 4"]);
  });
});

describe("Word export", () => {
  it("builds a .docx with the title and one table row per record", async () => {
    const { toDocx } = await import("@/lib/export");
    const buf = await toDocx({ title: "Test report", subtitle: "sub", summary: [{ label: "Students", value: "2" }], rows: [{ a: "Riya", b: 5 }, { a: "Aman", b: 7 }], columns: [{ header: "Name", value: (r: { a: string }) => r.a }, { header: "Marks", value: (r: { b: number }) => r.b, align: "right" }] } as never);
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("Test report");
    expect(xml).toContain("Riya");
    expect((xml.match(/<w:tr>/g) ?? []).length + (xml.match(/<w:tr><w:trPr>/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(await zip.file("[Content_Types].xml")!.async("string")).toContain("wordprocessingml.document.main+xml");
  });
});
