import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { AuditLog, Exam, User } from "@/models";
import { examConfigSchema } from "@/lib/validation/exams";
import { signupSchema } from "@/lib/validation/auth";

let adminId: string;
const now = Date.now();
let cse: string, it_: string;

async function svc() {
  const [acad, exam, attempt, live, auth] = await Promise.all([
    import("@/services/academic.service"),
    import("@/services/exam.service"),
    import("@/services/attempt.service"),
    import("@/services/student-exams.service"),
    import("@/services/auth.service"),
  ]);
  return { ...acad, ...exam, ...attempt, ...live, ...auth };
}

async function published(title: string, audience: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const { createExam, generateExamPaper, publishExam } = await svc();
  const exam = await createExam(
    examConfigSchema.parse({ title, durationMinutes: 30, totalQuestions: 5, startDate: new Date(now - 60_000).toISOString(), endDate: new Date(now + 86_400_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 5 }], audience, ...extra }),
    adminId,
  );
  await generateExamPaper(String(exam._id), adminId);
  return publishExam(String(exam._id), adminId);
}

async function student(kind: "12" | { branch: string; year: number; semester?: number }) {
  const { registerStudent } = await svc();
  const n = Math.random().toString(36).slice(2, 8);
  const base = { fullName: `S ${n}`, email: `${n}@cat.test`, mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123" };
  const input = kind === "12" ? { ...base, academicCategory: "12th_passed", passingYear12: 2025 } : { ...base, academicCategory: "college", enrollmentNumber: `EN${n}`, branchId: kind.branch, academicYear: kind.year };
  const u = await registerStudent(signupSchema.parse(input));
  if (kind !== "12" && kind.semester) await User.updateOne({ _id: u._id }, { $set: { "academicProfile.semester": kind.semester } });
  return String(u._id);
}

const titles = async (id: string) => (await (await svc()).listLiveExamsForStudent(id)).exams.map((e) => e.title).sort();

beforeAll(async () => {
  await setupTestDb("category");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 20, Medium: 20, Hard: 20 } });
  const { createBranch, branchSchema } = await svc();
  cse = String((await createBranch(branchSchema.parse({ name: "Computer Science", code: "CSE", program: "B.Tech", durationYears: 4, semestersPerYear: 2 }), adminId)).id);
  it_ = String((await createBranch(branchSchema.parse({ name: "Information Technology", code: "IT", program: "B.Tech", durationYears: 4, semestersPerYear: 2 }), adminId)).id);
});
afterAll(teardownTestDb);

describe("signup by academic category", () => {
  it("12th passed needs a passing year and no branch; college needs enrollment, branch and year (1–4)", async () => {
    const base = { fullName: "Riya", email: "r@x.com", mobile: "9876543210", password: "Student@123", confirmPassword: "Student@123" };
    expect(signupSchema.safeParse({ ...base }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, academicCategory: "12th_passed" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, academicCategory: "12th_passed", passingYear12: 2025 }).success).toBe(true);
    const c = signupSchema.safeParse({ ...base, academicCategory: "college" });
    expect(c.success).toBe(false);
    expect(c.error!.issues.map((i) => i.path[0]).sort()).toEqual(["academicYear", "branchId", "enrollmentNumber"]);
    expect(signupSchema.safeParse({ ...base, academicCategory: "college", enrollmentNumber: "E1", branchId: cse, academicYear: 5 }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, academicCategory: "college", enrollmentNumber: "EN01", branchId: cse, academicYear: 2 }).success).toBe(true);
  });

  it("stores the category and academic details in MongoDB", async () => {
    const t = await student("12");
    const c = await student({ branch: cse, year: 1 });
    const a = await User.findById(t).lean();
    const b = await User.findById(c).lean();
    expect(a).toMatchObject({ academicCategory: "12th_passed", passingYear12: 2025 });
    expect(a!.academicProfile).toMatchObject({ category: "12th_passed", branchId: null, academicYear: null });
    expect(b).toMatchObject({ academicCategory: "college" });
    expect(String(b!.academicProfile!.branchId)).toBe(cse);
    expect(b!.academicProfile!.academicYear).toBe(1);
    expect(b!.enrollmentNumber).toMatch(/^EN/);
  });
});

describe("Examination For", () => {
  it("college exams need branch and year; semester is optional; 12th exams drop branch/year", async () => {
    const base = { title: "X exam", durationMinutes: 30, totalQuestions: 5, startDate: new Date(now).toISOString(), endDate: new Date(now + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 5 }] };
    expect(examConfigSchema.safeParse({ ...base, audience: { category: "college", branchIds: [cse] } }).success).toBe(false);
    expect(examConfigSchema.safeParse({ ...base, audience: { category: "college", years: [1] } }).success).toBe(false);
    expect(examConfigSchema.safeParse({ ...base, audience: { category: "college", branchIds: [cse], years: [1] } }).success).toBe(true);
    expect(examConfigSchema.safeParse({ ...base, title: "" }).success).toBe(false);
    const { createExam } = await svc();
    const e = await createExam(examConfigSchema.parse({ ...base, audience: { category: "12th_passed", branchIds: [cse], years: [2] } }), adminId);
    expect(e.audience).toMatchObject({ category: "12th_passed", branchIds: [], years: [] });
    const c = await createExam(examConfigSchema.parse({ ...base, audience: { category: "college", branchIds: [cse], years: [1], semesters: [2] } }), adminId);
    expect(c.audience).toMatchObject({ category: "college", mode: "restricted", years: [1], semesters: [2] });
  });

  it("publishing creates a persistent code and secure link", async () => {
    const e = await published("Persist", { category: "12th_passed" });
    const stored = await Exam.findById(e._id).lean();
    expect(stored!.accessCode).toMatch(/^[A-Z0-9]{4,}/);
    expect(stored!.shareToken).toBeTruthy();
  });
});

describe("visibility and entry", () => {
  let s12: string, cse1: string, it1: string, cse2: string;
  const ex: Record<string, { _id: unknown; accessCode?: string | null; shareToken?: string | null }> = {};
  beforeAll(async () => {
    s12 = await student("12");
    cse1 = await student({ branch: cse, year: 1, semester: 2 });
    it1 = await student({ branch: it_, year: 1 });
    cse2 = await student({ branch: cse, year: 2 });
    ex.t12 = await published("V 12th Passed", { category: "12th_passed" });
    ex.c1s1 = await published("V CSE Y1 Sem 1", { category: "college", branchIds: [cse], years: [1], semesters: [1] });
    ex.c1s2 = await published("V CSE Y1 Sem 2", { category: "college", branchIds: [cse], years: [1], semesters: [2] });
    ex.it1 = await published("V IT Y1", { category: "college", branchIds: [it_], years: [1] });
    ex.c2 = await published("V CSE Y2", { category: "college", branchIds: [cse], years: [2] });
    // Not live: scheduled later.
    ex.later = await published("V 12th Later", { category: "12th_passed" }, { startDate: new Date(now + 3_600_000).toISOString(), endDate: new Date(now + 7_200_000).toISOString() });
  });

  it("each student sees only their live examinations; semester never hides one", async () => {
    expect(await titles(s12)).toEqual(["Persist", "V 12th Passed"]);
    expect(await titles(cse1)).toEqual(["V CSE Y1 Sem 1", "V CSE Y1 Sem 2"]);
    expect(await titles(it1)).toEqual(["V IT Y1"]);
    expect(await titles(cse2)).toEqual(["V CSE Y2"]);
  });

  it("listings never contain the code or link token", async () => {
    const { listLiveExamsForStudent } = await svc();
    const json = JSON.stringify(await listLiveExamsForStudent(cse1));
    expect(json).not.toContain(String(ex.c1s1.accessCode));
    expect(json).not.toContain(String(ex.c1s1.shareToken));
  });

  it("Enter Examination checks code, category, branch, year, schedule and one attempt", async () => {
    const { verifyExamEntry, startAttempt, INVALID_CODE, NOT_AVAILABLE } = await svc();
    const id = (k: string) => String(ex[k]._id);
    await expect(verifyExamEntry(id("c1s1"), "WRONG1", cse1)).rejects.toThrow(INVALID_CODE);
    // The code of another exam does not open this one.
    await expect(verifyExamEntry(id("c1s1"), String(ex.c2.accessCode), cse1)).rejects.toThrow(INVALID_CODE);
    await expect(verifyExamEntry("64b000000000000000000000", String(ex.c1s1.accessCode), cse1)).rejects.toThrow(INVALID_CODE);
    await expect(verifyExamEntry(id("c1s1"), String(ex.c1s1.accessCode), it1)).rejects.toThrow(/not assigned to your academic category/); // wrong branch
    await expect(verifyExamEntry(id("c1s1"), String(ex.c1s1.accessCode), cse2)).rejects.toThrow(/not assigned/); // wrong year
    await expect(verifyExamEntry(id("c1s1"), String(ex.c1s1.accessCode), s12)).rejects.toThrow(/not assigned/); // wrong category
    await expect(verifyExamEntry(id("t12"), String(ex.t12.accessCode), cse1)).rejects.toThrow(/not assigned/);
    await expect(verifyExamEntry(id("later"), String(ex.later.accessCode), s12)).rejects.toThrow(NOT_AVAILABLE);
    const ok = await verifyExamEntry(id("c1s2"), String(ex.c1s2.accessCode).toLowerCase(), cse1);
    expect(ok.token).toBe(ex.c1s2.shareToken);
    // The secure link path enforces the same rules.
    await expect(startAttempt(ex.c1s1._id as never, it1)).rejects.toThrow(/not assigned/);
    const att = await startAttempt(ex.c1s2._id as never, cse1);
    const { submitAttempt } = await svc();
    await submitAttempt(att.attemptId, cse1);
    await expect(verifyExamEntry(id("c1s2"), String(ex.c1s2.accessCode), cse1)).rejects.toThrow(/already attempted/);
    const card = (await (await svc()).listLiveExamsForStudent(cse1)).exams.find((e) => e.title === "V CSE Y1 Sem 2");
    expect(card!.attempt).toBe("completed");
  });

  it("expired exams are blocked and leave the list", async () => {
    const { verifyExamEntry, NOT_AVAILABLE } = await svc();
    await Exam.updateOne({ _id: ex.it1._id }, { $set: { endDate: new Date(now - 1000), startDate: new Date(now - 7_200_000) } });
    expect(await titles(it1)).toEqual([]);
    await expect(verifyExamEntry(String(ex.it1._id), String(ex.it1.accessCode), it1)).rejects.toThrow(NOT_AVAILABLE);
  });
});

describe("existing students and profile changes", () => {
  it("accounts without a category must complete it; later changes need the examination cell and are audited", async () => {
    const { updateOwnAcademicProfile, adminSetAcademicProfile, academicProfileSchema, listLiveExamsForStudent } = await svc();
    const old = String((await createStudentUser())._id);
    expect((await listLiveExamsForStudent(old)).needsProfile).toBe(true);
    await updateOwnAcademicProfile(old, academicProfileSchema.parse({ category: "college", branchId: cse, academicYear: 1 }));
    expect((await listLiveExamsForStudent(old)).needsProfile).toBe(false);
    expect(await AuditLog.countDocuments({ action: "student.profile_completed", targetId: old })).toBe(1);
    await expect(updateOwnAcademicProfile(old, academicProfileSchema.parse({ category: "college", branchId: cse, academicYear: 2 }))).rejects.toThrow(/Contact the CET Entrance Cell/);
    await expect(updateOwnAcademicProfile(old, academicProfileSchema.parse({ category: "12th_passed", passingYear12: 2024 }))).rejects.toThrow(/Contact the CET Entrance Cell/);
    await adminSetAcademicProfile(old, academicProfileSchema.parse({ category: "college", branchId: it_, academicYear: 2 }), adminId);
    const log = await AuditLog.findOne({ action: "student.academic_profile", targetId: old }).lean();
    expect(log!.details).toMatchObject({ before: { category: "college", year: 1 }, after: { category: "college", year: 2 } });
  });
});
