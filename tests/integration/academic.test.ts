import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { ExamQuestion, ExamRegistration } from "@/models";
import { examConfigSchema } from "@/lib/validation/exams";
import { AppError } from "@/lib/errors";

let adminId: string;
const now = Date.now();

async function svc() {
  const [acad, exam, attempt] = await Promise.all([import("@/services/academic.service"), import("@/services/exam.service"), import("@/services/attempt.service")]);
  return { ...acad, ...exam, ...attempt };
}

async function publishedExam(audience: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const { createExam, generateExamPaper, publishExam } = await svc();
  const exam = await createExam(
    examConfigSchema.parse({
      title: `Sem exam ${Math.random()}`,
      durationMinutes: 30,
      totalQuestions: 10,
      startDate: new Date(now - 60_000).toISOString(),
      endDate: new Date(now + 86_400_000).toISOString(),
      subjectDistribution: [{ subject: "Physics", count: 10 }],
      audience,
      ...extra,
    }),
    adminId,
  );
  await generateExamPaper(String(exam._id), adminId);
  return publishExam(String(exam._id), adminId);
}

beforeAll(async () => {
  await setupTestDb("academic");
  // These tests check exact branch lists, so the standard B.Tech branches are not added here.
  const { SystemSettings } = await import("@/models");
  await SystemSettings.create({ key: "system", defaultBranchesSeeded: true });
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 20, Medium: 20, Hard: 20 } });
});
afterAll(teardownTestDb);

describe("branches", () => {
  it("creates, edits, deactivates and imports branches with unique codes", async () => {
    const { createBranch, updateBranch, setBranchStatus, listBranches, importBranches, branchSchema } = await svc();
    const cse = await createBranch(branchSchema.parse({ name: "Computer Science Engineering", code: "cse", department: "Engineering", program: "B.Tech" }), adminId);
    expect(cse.code).toBe("CSE");
    await expect(createBranch(branchSchema.parse({ name: "Duplicate", code: "CSE" }), adminId)).rejects.toThrow(/already used/);
    const edited = await updateBranch(cse.id, branchSchema.parse({ ...cse, description: "Core CS" }), adminId);
    expect(edited.description).toBe("Core CS");
    const r = await importBranches("name,code,department,program,years,semesters\nInformation Technology,IT,Engineering,B.Tech,4,2\nMBA Finance,MBAF,Management,MBA,2,2\nBroken line without code", adminId);
    expect(r).toMatchObject({ created: 2, updated: 0 });
    expect(r.errors).toHaveLength(1);
    const it = (await listBranches({ search: "Information" }))[0];
    await setBranchStatus(it.id, "inactive", adminId);
    expect((await listBranches({ status: "active" })).map((b) => b.code).sort()).toEqual(["CSE", "MBAF"]);
  });
});

describe("academic profile and eligibility", () => {
  it("students edit their profile until it is confirmed; only admins change it afterwards", async () => {
    const { listBranches, updateOwnAcademicProfile, adminSetAcademicProfile, setProfilesVerified, academicProfileSchema } = await svc();
    const cse = (await listBranches({ search: "Computer" }))[0];
    const s = await createStudentUser();
    await expect(updateOwnAcademicProfile(String(s._id), academicProfileSchema.parse({ branchId: cse.id, academicYear: 2, semester: 5 }))).rejects.toThrow(/does not belong/);
    const p = await updateOwnAcademicProfile(String(s._id), academicProfileSchema.parse({ branchId: cse.id, academicYear: 2, semester: 3, section: "a" }));
    expect(p).toMatchObject({ semester: 3, section: "A", verified: false });
    expect(await setProfilesVerified([String(s._id)], true, adminId)).toMatchObject({ updated: 1 });
    await expect(updateOwnAcademicProfile(String(s._id), academicProfileSchema.parse({ branchId: cse.id, academicYear: 3, semester: 5 }))).rejects.toThrow(/confirmed/);
    const a = await adminSetAcademicProfile(String(s._id), academicProfileSchema.parse({ branchId: cse.id, academicYear: 2, semester: 4 }), adminId);
    expect(a).toMatchObject({ semester: 4, verified: true });
  });

  it("a restricted examination cannot be started by a non-matching student, even with its link or code", async () => {
    const { listBranches, adminSetAcademicProfile, academicProfileSchema, startAttempt, studentAvailability } = await svc();
    const cse = (await listBranches({ search: "Computer" }))[0];
    const mba = (await listBranches({ search: "MBA" }))[0];
    const exam = await publishedExam({ mode: "restricted", branchIds: [cse.id], semesters: [3] });

    const match = await createStudentUser();
    await adminSetAcademicProfile(String(match._id), academicProfileSchema.parse({ branchId: cse.id, academicYear: 2, semester: 3 }), adminId);
    const other = await createStudentUser();
    await adminSetAcademicProfile(String(other._id), academicProfileSchema.parse({ branchId: mba.id, academicYear: 1, semester: 1 }), adminId);
    const unconfirmed = await createStudentUser();
    const { updateOwnAcademicProfile } = await svc();
    await updateOwnAcademicProfile(String(unconfirmed._id), academicProfileSchema.parse({ branchId: cse.id, academicYear: 2, semester: 3 }));

    expect((await studentAvailability(exam, String(match._id))).canStart).toBe(true);
    const av = await studentAvailability(exam, String(other._id));
    expect(av).toMatchObject({ eligible: false, canStart: false });
    expect(av.message).toMatch(/does not match/);
    // Verification is optional by default: a matching but unconfirmed profile may take the exam…
    expect((await studentAvailability(exam, String(unconfirmed._id))).canStart).toBe(true);
    // …unless the exam's security profile requires verified students.
    const strict = await publishedExam({ mode: "restricted", branchIds: [cse.id], semesters: [3] }, { settings: { security: { requireVerifiedStudent: true } } });
    expect((await studentAvailability(strict, String(unconfirmed._id))).message).toMatch(/confirmed by the CET Entrance Cell/);
    await expect(startAttempt(strict._id, String(unconfirmed._id))).rejects.toThrow(/confirmed/);
    expect((await studentAvailability(strict, String(match._id))).canStart).toBe(true);

    const err = await startAttempt(exam._id, String(other._id)).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).code).toBe("EXAM_NOT_AVAILABLE");
    await expect(startAttempt(exam._id, String(match._id))).resolves.toMatchObject({ resumed: false });
    expect(await ExamRegistration.countDocuments({ examId: exam._id, studentId: other._id })).toBe(0);
  });

  it("open (entrance) examinations stay available to every student", async () => {
    const { startAttempt } = await svc();
    const exam = await publishedExam({ mode: "open" });
    const s = await createStudentUser();
    await expect(startAttempt(exam._id, String(s._id))).resolves.toMatchObject({ resumed: false });
  });

  it("rejects inactive branches and empty restricted audiences when creating an examination", async () => {
    const { listBranches, createExam } = await svc();
    const it = (await listBranches({ search: "Information" }))[0];
    const base = { title: "Bad", durationMinutes: 30, totalQuestions: 10, startDate: new Date(now).toISOString(), endDate: new Date(now + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 10 }] };
    await expect(createExam(examConfigSchema.parse({ ...base, audience: { mode: "restricted", branchIds: [it.id] } }), adminId)).rejects.toThrow(/inactive/);
    expect(examConfigSchema.safeParse({ ...base, audience: { mode: "restricted" } }).success).toBe(false);
  });
});

describe("repeat control scoped to the same academic group", () => {
  it("only papers for an overlapping branch/semester count", async () => {
    const { listBranches, recentlyUsedQuestionIds } = await svc();
    const cse = (await listBranches({ search: "Computer" }))[0];
    const mba = (await listBranches({ search: "MBA" }))[0];
    const a = await publishedExam({ mode: "restricted", branchIds: [mba.id], semesters: [1] });
    const usedByA = new Set((await ExamQuestion.find({ examId: a._id }).lean()).map((q) => String(q.questionId)));
    // Questions that also appear in earlier papers (e.g. the open exam, which overlaps every group) are not unique to A.
    const elsewhere = new Set((await ExamQuestion.find({ examId: { $ne: a._id } }).lean()).map((q) => String(q.questionId)));
    const onlyA = new Set([...usedByA].filter((id) => !elsewhere.has(id)));
    const sameGroup = await recentlyUsedQuestionIds({ days: 30, scope: "same_audience", audience: { mode: "restricted", branchIds: [mba.id], years: [], semesters: [1], sections: [] } });
    expect(sameGroup.map(String).filter((id) => usedByA.has(id))).toHaveLength(usedByA.size);
    const otherGroup = await recentlyUsedQuestionIds({ days: 30, scope: "same_audience", audience: { mode: "restricted", branchIds: [mba.id], years: [], semesters: [2], sections: [] } });
    expect(otherGroup.map(String).filter((id) => onlyA.has(id))).toHaveLength(0);
    const cseGroup = await recentlyUsedQuestionIds({ days: 30, scope: "same_audience", audience: { mode: "restricted", branchIds: [cse.id], years: [], semesters: [3], sections: [] } });
    expect(cseGroup.length).toBeGreaterThan(0); // the earlier CSE semester-3 paper
  });
});
