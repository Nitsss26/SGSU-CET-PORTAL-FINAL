import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser } from "../helpers/fixtures";
import { Attempt, Branch, Result, User } from "@/models";
import { Types } from "mongoose";

let adminId: string;
let cse: Types.ObjectId;
beforeAll(async () => {
  await setupTestDb("studentsadmin");
  adminId = String((await createAdminUser())._id);
  cse = (await Branch.create({ name: "Computer Science", code: "CSE", program: "B.Tech", durationYears: 4, semestersPerYear: 2, status: "active" }))._id;
});
afterAll(teardownTestDb);

async function make(kind: "12" | number | null, name: string) {
  const u = await createStudentUser();
  const set: Record<string, unknown> = { fullName: name };
  if (kind === "12") Object.assign(set, { academicCategory: "12th_passed", passingYear12: 2025, academicProfile: { category: "12th_passed", branchId: null, academicYear: null } });
  else if (typeof kind === "number") Object.assign(set, { academicCategory: "college", academicProfile: { category: "college", branchId: cse, academicYear: kind, verified: false } });
  await User.updateOne({ _id: u._id }, { $set: set });
  return String(u._id);
}

describe("Students page groups, report and delete", () => {
  it("counts each group and filters by it", async () => {
    const { listStudents } = await import("@/services/results.service");
    await make("12", "Twelve A");
    await make("12", "Twelve B");
    await make(1, "First A");
    await make(2, "Second A");
    await make(4, "Fourth A");
    await make(null, "Old account");
    const all = await listStudents({ page: 1, pageSize: 50 });
    expect(all.segments).toMatchObject({ all: 6, "12th": 2, y1: 1, y2: 1, y3: 0, y4: 1, missing: 1 });
    const y1 = await listStudents({ page: 1, pageSize: 50, segment: "y1" });
    expect(y1.items.map((x: { fullName?: string }) => x.fullName)).toEqual(["First A"]);
    expect(y1.report).toMatchObject({ students: 1, attempted: 0 });
    const t = await listStudents({ page: 1, pageSize: 50, segment: "12th", passingYear12: 2025 });
    expect(t.items).toHaveLength(2);
    const miss = await listStudents({ page: 1, pageSize: 50, segment: "missing" });
    expect(miss.items.map((x: { fullName?: string }) => x.fullName)).toEqual(["Old account"]);
  });

  it("deletes students with their records, but not someone taking an exam right now", async () => {
    const { deleteStudents } = await import("@/services/results.service");
    const gone = await make(3, "Delete me");
    const busy = await make(3, "In exam");
    const examId = new Types.ObjectId();
    const done = await Attempt.create({ examId, examVersion: 1, studentId: gone, status: "submitted", isCurrent: true, startedAt: new Date(), deadlineAt: new Date(), questionOrder: [] });
    await Result.create({ attemptId: done._id, examId, studentId: gone, totalQuestions: 1, attemptedCount: 1, correctCount: 0, incorrectCount: 1, unansweredCount: 0, totalScore: 0, maxScore: 4, percentage: 0, passed: false });
    await Attempt.create({ examId: new Types.ObjectId(), examVersion: 1, studentId: busy, status: "in_progress", isCurrent: true, startedAt: new Date(), deadlineAt: new Date(Date.now() + 3_600_000), questionOrder: [] });
    const r = await deleteStudents([gone, busy], adminId);
    expect(r.deleted).toBe(1);
    expect(await User.exists({ _id: gone })).toBeNull();
    expect(await Attempt.countDocuments({ studentId: gone })).toBe(0);
    expect(await Result.countDocuments({ studentId: gone })).toBe(0);
    expect(r.skippedInProgress).toBe(1);
    expect(await User.exists({ _id: busy })).not.toBeNull();
  });
});
