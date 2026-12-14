import "server-only";
import { Types } from "mongoose";
import { Attempt, Branch, Exam, User, registerExamVisit } from "@/models";
import { AppError } from "@/lib/errors";
import { FINAL_ATTEMPT_STATUSES } from "@/lib/constants";
import { examLifecycle } from "@/lib/exam/lifecycle";
import { formatInZone, UNIVERSITY_TIMEZONE } from "@/lib/timezone";
import { normalizeAccessCode } from "./exam.service";
import { NOT_ASSIGNED, toAudience, yearLabel, type AcademicCategory } from "@/lib/academic";
import { studentAvailability } from "./attempt.service";

export const INVALID_CODE = "Invalid examination access code. Please check the code and try again.";
export const NOT_AVAILABLE = "This examination is no longer available.";

/** The student's category, branch and year as stored on the server (never taken from the browser). */
export async function studentAcademicKey(studentId: string) {
  const u = await User.findById(studentId).select("academicCategory academicProfile passingYear12").lean();
  const category = ((u?.academicCategory ?? u?.academicProfile?.category) || null) as AcademicCategory | null;
  return {
    category,
    branchId: u?.academicProfile?.branchId ? String(u.academicProfile.branchId) : null,
    academicYear: u?.academicProfile?.academicYear ?? null,
    passingYear12: u?.passingYear12 ?? null,
  };
}

/**
 * Live (active) examinations for this student, filtered on the server by category, and for college
 * students by branch AND year. The semester is never part of the filter. No code or link token is returned.
 */
export async function listLiveExamsForStudent(studentId: string, now = new Date()) {
  const key = await studentAcademicKey(studentId);
  if (!key.category || (key.category === "college" && (!key.branchId || !key.academicYear))) return { needsProfile: true as const, exams: [] };
  const filter: Record<string, unknown> = { status: "published", startDate: { $lte: now }, endDate: { $gt: now }, "audience.category": key.category };
  if (key.category === "college") {
    filter["audience.branchIds"] = new Types.ObjectId(key.branchId!);
    filter["audience.years"] = key.academicYear;
  }
  const exams = await Exam.find(filter)
    .sort({ endDate: 1 })
    .select("title category subjectDistribution totalQuestions durationMinutes totalMarks startDate endDate timezone status hardEndAt audience")
    .lean();
  const live = exams.filter((e) => examLifecycle(e, now) === "active");
  const [attempts, branches] = await Promise.all([
    Attempt.find({ studentId, isCurrent: true, examId: { $in: live.map((e) => e._id) } }).select("examId status").lean(),
    Branch.find({ _id: { $in: [...new Set(live.flatMap((e) => toAudience(e.audience).branchIds))] } }).select("code name").lean(),
  ]);
  const att = new Map(attempts.map((a) => [String(a.examId), a.status]));
  const codeOf = new Map(branches.map((b) => [String(b._id), b.code]));
  return {
    needsProfile: false as const,
    exams: live.map((e) => {
      const a = toAudience(e.audience);
      const tz = e.timezone || UNIVERSITY_TIMEZONE;
      const status = att.get(String(e._id)) ?? null;
      return {
        id: String(e._id),
        title: e.title,
        category: e.category,
        subjects: ((e.subjectDistribution ?? []) as { subject: string }[]).map((d) => d.subject),
        examFor: a.category,
        branches: a.branchIds.map((b) => codeOf.get(b) ?? "Branch"),
        years: a.years.map(yearLabel),
        semesterLabel: a.semesters.length ? `Semester ${a.semesters.join(", ")}` : null,
        totalQuestions: e.totalQuestions,
        durationMinutes: e.durationMinutes,
        totalMarks: e.totalMarks,
        startLabel: formatInZone(e.startDate, tz),
        endLabel: formatInZone(e.endDate, tz),
        attempt: !status ? "none" : status === "in_progress" ? "in_progress" : (FINAL_ATTEMPT_STATUSES as string[]).includes(status) ? "completed" : "none",
      };
    }),
  };
}

/**
 * "Enter Examination": the student must type the code of THIS exam. Checks run on the server in this
 * order: code, status/validity, category/branch/year, one attempt. Returns the exam link token only
 * when everything passes, so the instructions page can open.
 */
export async function verifyExamEntry(examId: string, code: string, studentId: string, now = new Date()) {
  if (!Types.ObjectId.isValid(examId)) throw new AppError("NOT_FOUND", INVALID_CODE);
  const exam = await Exam.findById(examId).lean();
  const normalized = normalizeAccessCode(code);
  // Same message for an unknown exam and a wrong code, so ids cannot be probed.
  if (!exam || !normalized || exam.accessCode !== normalized || !exam.shareToken || !["published", "closed"].includes(exam.status)) throw new AppError("VALIDATION_ERROR", INVALID_CODE, { reason: "invalid_code" });
  const a = await studentAvailability(exam, studentId, now);
  if (a.completed) throw new AppError("CONFLICT", "You have already attempted this examination.", { reason: "already_attempted" });
  if (!a.canResume) {
    if (a.lifecycle !== "active") throw new AppError("EXAM_NOT_AVAILABLE", NOT_AVAILABLE, { reason: a.lifecycle });
    if (!a.eligible) throw new AppError("FORBIDDEN", a.message === NOT_ASSIGNED ? NOT_ASSIGNED : (a.message ?? NOT_ASSIGNED), { reason: "not_eligible" });
  }
  await registerExamVisit(exam._id, studentId);
  return { token: exam.shareToken, resume: a.canResume };
}
