import "server-only";
import crypto from "node:crypto";
import mongoose, { Types } from "mongoose";
import {
  Attempt,
  audit,
  CetPayment,
  CetRegistration,
  Course,
  DiscountCode,
  EmailNotification,
  EntranceExam,
  Exam,
  ExaminationSlot,
  ExamQuestion,
  ExamRegistration,
  Accommodation,
  IntegrityEvent,
  Result,
  Session,
  nextSequence,
  StudentDocument,
  SystemSettings,
  User,
} from "@/models";
import { AppError, badRequest, conflict, notFound } from "@/lib/errors";
import { env } from "@/lib/env";
import { generateToken, hashPassword, hashToken } from "@/lib/auth";
import { createRazorpayOrder, razorpayKeys, verifyCheckoutSignature } from "@/lib/razorpay";
import { cashfreeKeys, createCashfreeOrder, getCashfreeOrder, getCashfreeSuccessfulPayment } from "@/lib/cashfree";
import { sendMail } from "@/lib/mailer";
import { emailHtml } from "@/lib/email-template";
import { CATEGORY_LABEL, dateLabel, datesBetween, endsNextDay, entryStatus, istDateTime, minutesBetween, REPORTING_MINUTES, slotLabel, time12 } from "@/lib/cet";
import { FINAL_ATTEMPT_STATUSES } from "@/lib/constants";
import type { CourseInput, EntranceSetupInput, RegistrationInput } from "@/lib/validation/cet";
import { generateExamPaper, publishExam } from "./exam.service";
import { generateStudentId } from "./auth.service";

const RESERVATION_MINUTES = 15;

/* ------------------------------------------------------------------ */
/*  Payment mode                                                       */
/* ------------------------------------------------------------------ */

/** Mock payments: only with PAYMENT_MODE=mock, and in production only when MOCK_PAYMENTS_ALLOWED=true (restricted staging). */
export function paymentMode(): "mock" | "razorpay" | "cashfree" | "disabled" {
  const mode = (process.env.PAYMENT_MODE || (env.isProduction ? "" : "mock")).toLowerCase();
  // Cashfree is used only when its keys are present.
  if (mode === "cashfree") return cashfreeKeys().configured ? "cashfree" : "disabled";
  // Razorpay is used only when its keys are present (otherwise the fee cannot be collected).
  if (mode === "razorpay") return razorpayKeys().configured ? "razorpay" : "disabled";
  if (mode === "mock" && (!env.isProduction || process.env.MOCK_PAYMENTS_ALLOWED === "true")) return "mock";
  return "disabled";
}

/* ------------------------------------------------------------------ */
/*  Courses                                                            */
/* ------------------------------------------------------------------ */

const DEFAULT_COURSES: CourseInput[] = [
  {
    name: "B.Tech",
    code: "BTECH",
    category: "technical",
    degreeLevel: "UG",
    eligibleQualifications: ["12th_appearing", "12th_passed"],
    isActive: true,
    branches: [
      "Computer Science & Engineering - AI-DS (GOG)",
      "Computer Science & Engineering - Cloud Computing (Google)",
      "Computer Science Engineering",
      "Information Technology",
      "Electronics & Communication",
      "Mechanical Engineering",
      "Civil Engineering",
      "Electrical Engineering",
    ],
  },
  {
    name: "BCA",
    code: "BCA",
    category: "technical",
    degreeLevel: "UG",
    eligibleQualifications: ["12th_appearing", "12th_passed"],
    isActive: true,
    branches: [
      "AI-ML (GOG)",
      "Cyber Security (GOG)",
    ],
  },
  {
    name: "BBA",
    code: "BBA",
    category: "non_technical",
    degreeLevel: "UG",
    eligibleQualifications: ["12th_appearing", "12th_passed"],
    isActive: true,
    branches: [
      "Event Management (MSEED)",
      "Hospitality & Restaurant Management (NRAI)",
      "Branding & Advertising (Roaring Minds India LLP)",
      "Business Analytics with AI (GOG)",
    ],
  },
  {
    name: "BA",
    code: "BA",
    category: "non_technical",
    degreeLevel: "UG",
    eligibleQualifications: ["12th_appearing", "12th_passed"],
    isActive: true,
    branches: [
      "Cosmetology & Wellness (IICA)",
      "Animation & Film Making (Reliance Animation Studio)",
    ],
  },
  {
    name: "BSc",
    code: "BSC",
    category: "non_technical",
    degreeLevel: "UG",
    eligibleQualifications: ["12th_appearing", "12th_passed"],
    isActive: true,
    branches: [
      "Animation & Film Making (Reliance Animation Studio)",
      "Cosmetology & Wellness (IICA)",
      "(Hons / Research) in Clinical Embryology & Assisted Reproductive Technology (ITHS)",
    ],
  },
  { name: "B.Com", code: "BCOM", category: "non_technical", degreeLevel: "UG", eligibleQualifications: ["12th_appearing", "12th_passed"], isActive: true, branches: [] },
];

const PARTNER_COURSES_V3: { code: string; name: string; category: "technical" | "non_technical"; branches: string[] }[] = [
  {
    code: "BTECH",
    name: "B.Tech",
    category: "technical",
    branches: ["Computer Science & Engineering - AI-DS (GOG)", "Computer Science & Engineering - Cloud Computing (Google)"],
  },
  {
    code: "BA",
    name: "BA",
    category: "non_technical",
    branches: ["Cosmetology & Wellness (IICA)", "Animation & Film Making (Reliance Animation Studio)"],
  },
  {
    code: "BBA",
    name: "BBA",
    category: "non_technical",
    branches: [
      "Event Management (MSEED)",
      "Hospitality & Restaurant Management (NRAI)",
      "Branding & Advertising (Roaring Minds India LLP)",
      "Business Analytics with AI (GOG)",
    ],
  },
  {
    code: "BCA",
    name: "BCA",
    category: "technical",
    branches: ["AI-ML (GOG)", "Cyber Security (GOG)"],
  },
  {
    code: "BSC",
    name: "BSc",
    category: "non_technical",
    branches: [
      "Animation & Film Making (Reliance Animation Studio)",
      "Cosmetology & Wellness (IICA)",
      "(Hons / Research) in Clinical Embryology & Assisted Reproductive Technology (ITHS)",
    ],
  },
];

let cetMigration: Promise<void> | null = null;
/**
 * One-time data updates for the registration-first workflow: courses and entrance examinations open to 12th Passed
 * students are opened to 12th Appearing / Appeared students too (admins can untick it later).
 */
export function ensureCetMigrations() {
  cetMigration ??= (async () => {
    // Entrance examinations still showing the old default result notice get the new wording (custom texts stay).
    await EntranceExam.updateMany({ resultNotice: "Your personal interview will come in soon." }, { $set: { resultNotice: "Your personal interview will commence soon." } });
    const s = await SystemSettings.findOne({ key: "system" }).select("cetV2Migrated cetCoursesV3Migrated").lean<{ cetV2Migrated?: boolean; cetCoursesV3Migrated?: boolean }>();
    if (!s?.cetV2Migrated) {
      await Course.updateMany({ eligibleQualifications: "12th_passed" }, { $addToSet: { eligibleQualifications: "12th_appearing" } });
      await EntranceExam.updateMany({ targetCategories: "12th_passed" }, { $addToSet: { targetCategories: "12th_appearing" } });
      await SystemSettings.updateOne({ key: "system" }, { $set: { cetV2Migrated: true }, $setOnInsert: { key: "system" } }, { upsert: true });
    }
    if (!s?.cetCoursesV3Migrated) {
      for (const pc of PARTNER_COURSES_V3) {
        const existing = await Course.findOne({ code: pc.code }).lean<{ _id: unknown; branches?: { name: string }[] }>();
        if (!existing) {
          await Course.create({
            name: pc.name,
            code: pc.code,
            category: pc.category,
            degreeLevel: "UG",
            eligibleQualifications: ["12th_appearing", "12th_passed"],
            isActive: true,
            branches: pc.branches.map((name) => ({ name })),
          }).catch((err) => { if ((err as { code?: number }).code !== 11000) throw err; });
        } else {
          const currentNames = new Set((existing.branches ?? []).map((b) => b.name));
          const toAdd = pc.branches.filter((name) => !currentNames.has(name)).map((name) => ({ name }));
          if (toAdd.length) {
            await Course.updateOne({ _id: existing._id }, { $push: { branches: { $each: toAdd } } });
          }
        }
      }
      await SystemSettings.updateOne({ key: "system" }, { $set: { cetCoursesV3Migrated: true }, $setOnInsert: { key: "system" } }, { upsert: true });
    }
  })().catch((err) => {
    cetMigration = null;
    console.error("[cet-migration]", err);
  });
  return cetMigration;
}

/** Adds the initial course list once (courses deleted or edited later are never re-created). */
export async function ensureDefaultCourses() {
  const s = await SystemSettings.findOne({ key: "system" }).select("defaultCoursesSeeded").lean<{ defaultCoursesSeeded?: boolean }>();
  if (s?.defaultCoursesSeeded) return;
  for (const c of DEFAULT_COURSES) await Course.updateOne({ code: c.code }, { $setOnInsert: { ...c, branches: c.branches.map((name) => ({ name })) } }, { upsert: true }).catch((err) => { if ((err as { code?: number }).code !== 11000) throw err; });
  await SystemSettings.updateOne({ key: "system" }, { $set: { defaultCoursesSeeded: true }, $setOnInsert: { key: "system" } }, { upsert: true }).catch(() => undefined);
}

export function courseView(c: { _id: unknown; name: string; code: string; category: string; degreeLevel?: string | null; branches?: { name: string }[] | null; eligibleQualifications?: string[] | null; isActive?: boolean | null }) {
  return { id: String(c._id), name: c.name, code: c.code, category: c.category as "technical" | "non_technical", degreeLevel: c.degreeLevel ?? "UG", branches: (c.branches ?? []).map((b) => b.name), eligibleQualifications: c.eligibleQualifications ?? [], isActive: c.isActive !== false };
}

/** CET is for 12th-passed students: only courses open to them are listed and offered. */
export async function listCourses(activeOnly = false) {
  await ensureDefaultCourses();
  await ensureCetMigrations();
  const rows = await Course.find({ ...(activeOnly ? { isActive: true } : {}), eligibleQualifications: { $in: ["12th_appearing", "12th_passed"] } }).sort({ category: 1, degreeLevel: 1, name: 1 }).lean();
  return rows.map(courseView);
}

export async function saveCourse(input: CourseInput, adminId: string, id?: string) {
  const doc = { ...input, eligibleQualifications: input.eligibleQualifications?.length ? input.eligibleQualifications : ["12th_appearing", "12th_passed"], code: input.code.toUpperCase(), branches: [...new Set(input.branches)].map((name) => ({ name })) };
  try {
    const c = id ? await Course.findByIdAndUpdate(id, { $set: doc }, { returnDocument: "after", runValidators: true }).lean() : (await Course.create(doc)).toObject();
    if (!c) throw notFound("Course");
    await audit(adminId, id ? "cet.course.update" : "cet.course.create", "Course", String(c._id), { code: doc.code, category: doc.category });
    return courseView(c);
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw conflict("A course with this code already exists.");
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/*  Entrance examination setup (blueprint → slots → slot papers)       */
/* ------------------------------------------------------------------ */

/** Examination days: only the picked dates, or every day of the range. */
export function examDays(input: { startDate: string; endDate: string; dateMode?: string | null; examDates?: string[] | null }) {
  return input.dateMode === "specific" && input.examDates?.length ? [...input.examDates].sort() : datesBetween(input.startDate, input.endDate);
}

export function slotPlan(input: Pick<EntranceSetupInput, "startDate" | "endDate" | "slots"> & { dateMode?: string | null; examDates?: string[] | null }) {
  return examDays(input).flatMap((date) =>
    [...input.slots].sort((a, b) => a.start.localeCompare(b.start)).map((s) => ({ date, start: s.start, end: s.end, capacity: s.capacity, startAt: istDateTime(date, s.start), endAt: new Date(istDateTime(date, s.end).getTime() + (endsNextDay(s.start, s.end) ? 86_400_000 : 0)) })),
  );
}

async function loadBlueprint(baseExamId: string) {
  if (!Types.ObjectId.isValid(baseExamId)) throw notFound("Exam");
  const base = await Exam.findById(baseExamId).lean();
  if (!base) throw notFound("Exam");
  if (base.examinationType !== "entrance" || base.entrance?.role === "slot") throw badRequest("Only an entrance examination made in the Entrance Examination tab can be set up here.");
  return base;
}

export async function entranceView(e: Record<string, unknown> & { _id: unknown }) {
  const slots = await ExaminationSlot.find({ entranceExamId: e._id }).sort({ startAt: 1 }).lean();
  const exams = await Exam.find({ _id: { $in: slots.map((s) => s.examId).filter(Boolean) } }).select("status version totalQuestions shareToken accessCode").lean();
  const examById = new Map(exams.map((x) => [String(x._id), x]));
  const regCounts = await CetRegistration.aggregate([{ $match: { entranceExamId: e._id } }, { $group: { _id: { slot: "$slotId", status: "$status" }, n: { $sum: 1 } } }]);
  const submitted = await Attempt.aggregate([{ $match: { examId: { $in: exams.map((x) => x._id) }, isCurrent: true } }, { $group: { _id: { exam: "$examId", status: "$status" }, n: { $sum: 1 } } }]);
  const courses = await Course.find({ _id: { $in: (e.courseIds as Types.ObjectId[]) ?? [] } }).select("name code").lean();
  return {
    id: String(e._id),
    title: e.title as string,
    category: e.category as string,
    courseIds: ((e.courseIds as unknown[]) ?? []).map(String),
    courses: courses.map((c) => c.name),
    targetCategories: (e.targetCategories as string[]) ?? [],
    startDate: e.startDate as string,
    endDate: e.endDate as string,
    dateMode: ((e.dateMode as string) ?? "range") as "range" | "specific",
    examDates: (e.examDates as string[]) ?? [],
    registrationStart: e.registrationStart as Date,
    registrationEnd: e.registrationEnd as Date,
    slots: (e.slots as { start: string; end: string; capacity: number | null }[]) ?? [],
    fee: e.fee as number,
    reminderHour: (e.reminderHour as number) ?? 8,
    warningsAllowed: (e.warningsAllowed as number) ?? 10,
    requireDocuments: e.requireDocuments !== false,
    resultNotice: (e.resultNotice as string) === "Your personal interview will come in soon." || !e.resultNotice ? "Your personal interview will commence soon." : (e.resultNotice as string),
    baseExamId: String(e.baseExamId),
    status: e.status as string,
    generationReport: e.generationReport ?? null,
    slotRecords: slots.map((s) => {
      const ex = s.examId ? examById.get(String(s.examId)) : null;
      const count = (status: string) => regCounts.find((r) => String(r._id.slot) === String(s._id) && r._id.status === status)?.n ?? 0;
      const att = (status: string[]) => submitted.filter((r) => ex && String(r._id.exam) === String(ex._id) && status.includes(r._id.status)).reduce((a, r) => a + r.n, 0);
      return {
        id: String(s._id),
        date: s.date,
        dateLabel: dateLabel(s.date),
        label: slotLabel(s),
        startAt: s.startAt,
        endAt: s.endAt,
        capacity: s.capacity,
        reserved: s.reservedSeats,
        confirmed: s.confirmedBookings,
        available: s.capacity == null ? null : Math.max(0, s.capacity - s.reservedSeats - s.confirmedBookings),
        status: s.status,
        examId: ex ? String(ex._id) : null,
        paperStatus: ex ? (ex.version ? (ex.status === "draft" ? "Generated" : "Published") : "Not generated") : "Not generated",
        questions: ex?.totalQuestions ?? 0,
        overlap: s.overlap ?? null,
        registrations: { pending: count("payment_pending"), confirmed: count("confirmed") },
        attempts: { inProgress: att(["in_progress"]), submitted: att(FINAL_ATTEMPT_STATUSES as string[]) },
      };
    }),
  };
}

export async function getEntranceForBase(baseExamId: string) {
  const base = await loadBlueprint(baseExamId);
  const e = await EntranceExam.findOne({ baseExamId: base._id }).lean();
  return { base: { id: String(base._id), title: base.title, durationMinutes: base.durationMinutes, totalQuestions: base.totalQuestions, version: base.version ?? 0 }, entrance: e ? await entranceView(e) : null };
}

export async function getEntrance(id: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Entrance examination");
  const e = await EntranceExam.findById(id).lean();
  if (!e) throw notFound("Entrance examination");
  return entranceView(e);
}

export async function listEntrances() {
  const rows = await EntranceExam.find({}).sort({ createdAt: -1 }).limit(200).lean();
  return Promise.all(rows.map(entranceView));
}

export async function saveEntranceSetup(baseExamId: string, input: EntranceSetupInput, adminId: string) {
  const base = await loadBlueprint(baseExamId);
  const existing = await EntranceExam.findOne({ baseExamId: base._id }).lean();
  if (existing && existing.status !== "draft") throw conflict("This entrance examination is already published. Its dates and slots can no longer change.");
  const courses = await Course.find({ _id: { $in: input.courseIds }, isActive: true }).select("category eligibleQualifications").lean();
  if (courses.length !== input.courseIds.length) throw badRequest("One or more selected courses are inactive or no longer exist.");
  if (courses.some((c) => !((c.eligibleQualifications ?? []) as string[]).some((q) => (input.targetCategories as string[]).includes(q)))) throw badRequest("Every selected course must be open to at least one chosen academic category (12th Appearing / Appeared or 12th Passed).");
  const wrong = courses.filter((c) => c.category !== input.category);
  if (wrong.length) throw badRequest(`All eligible courses must be ${CATEGORY_LABEL[input.category]} courses (Technical and Non-Technical are never mixed).`);
  const longest = Math.min(...input.slots.map((s) => minutesBetween(s.start, s.end)));
  if (base.durationMinutes > longest) throw badRequest(`Each slot must be at least ${base.durationMinutes} minutes long (the examination duration). The shortest slot is ${longest} minutes.`);
  if (slotPlan(input).length > 200) throw badRequest("Too many slots. Keep it under 200 date × slot combinations.");
  const doc = {
    title: base.title,
    category: input.category,
    courseIds: input.courseIds.map((c) => new Types.ObjectId(c)),
    targetCategories: input.targetCategories,
    startDate: input.startDate,
    endDate: input.endDate,
    dateMode: input.dateMode,
    examDates: input.examDates,
    registrationStart: input.registrationStart,
    registrationEnd: input.registrationEnd,
    slots: input.slots,
    fee: input.fee,
    reminderHour: input.reminderHour,
    warningsAllowed: input.warningsAllowed,
    requireDocuments: input.requireDocuments,
    resultNotice: input.resultNotice,
  };
  const e = await EntranceExam.findOneAndUpdate({ baseExamId: base._id }, { $set: doc, $setOnInsert: { baseExamId: base._id, createdBy: adminId, status: "draft" } }, { upsert: true, returnDocument: "after" }).lean();
  // Warnings: the next confirmed violation after the last allowed warning ends the attempt (no screen freeze).
  await Exam.updateOne({ _id: base._id }, { $set: { entrance: { entranceExamId: e!._id, role: "blueprint", slotId: null, warningsAllowed: input.warningsAllowed, terminateAfter: input.warningsAllowed + 1 }, "settings.security.maxWarnings": input.warningsAllowed + 1 } });
  await audit(adminId, "cet.entrance.save", "EntranceExam", String(e!._id), { slots: input.slots.length, from: input.startDate, to: input.endDate });
  return entranceView(e!);
}

/** Copies the blueprint exam (all its settings) into one slot's exam. */
function slotExamDoc(base: Record<string, unknown>, e: { _id: Types.ObjectId; title: string; warningsAllowed?: number | null }, slot: { _id: Types.ObjectId; date: string; start: string; end: string; startAt: Date; endAt: Date }, adminId: string) {
  const omit = new Set(["_id", "__v", "createdAt", "updatedAt", "shareToken", "accessCode", "status", "version", "generatedAt", "publishedAt", "closedAt", "archivedAt", "entrance", "duplicatedFrom"]);
  const rest = Object.fromEntries(Object.entries(base).filter(([k]) => !omit.has(k)));
  return {
    ...rest,
    title: `${e.title} · ${dateLabel(slot.date)} · ${slotLabel(slot)}`.slice(0, 200),
    startDate: slot.startAt,
    endDate: slot.endAt,
    scheduleMode: "scheduled",
    // Hard end: every attempt is submitted automatically when the slot ends (e.g. 11:00–1:00 → 1:00).
    hardEndAt: slot.endAt,
    timezone: "Asia/Kolkata",
    audience: { category: "any", mode: "open", branchIds: [], years: [], semesters: [], sections: [] },
    examinationType: "entrance",
    settings: (() => {
      const st = { ...((rest as { settings?: Record<string, unknown> }).settings ?? {}), allowAnswerReview: false, resultRelease: "immediate" } as Record<string, unknown>;
      st.security = { ...((st.security as Record<string, unknown>) ?? {}), maxWarnings: (e.warningsAllowed ?? 10) + 1, terminateOnMaxWarnings: true };
      return st;
    })(),
    entrance: { entranceExamId: e._id, role: "slot", slotId: slot._id, warningsAllowed: e.warningsAllowed ?? 10, terminateAfter: (e.warningsAllowed ?? 10) + 1 },
    status: "draft",
    version: 0,
    createdBy: adminId,
  };
}

/**
 * Creates one slot record per date × slot and generates a separate paper for each, preferring questions not yet used
 * by an earlier slot. When the bank runs short, nothing is reused unless the admin approved controlled reuse.
 */
export async function generateSlotPapers(entranceId: string, adminId: string, opts: { allowReuse?: boolean } = {}) {
  const e = await EntranceExam.findById(entranceId);
  if (!e) throw notFound("Entrance examination");
  if (e.status !== "draft") throw conflict("Papers of a published entrance examination are frozen.");
  const base = await Exam.findById(e.baseExamId).lean();
  if (!base) throw notFound("Exam");
  // Slots that have already started (e.g. earlier today) are skipped; papers are made for the remaining ones.
  const fullPlan = slotPlan({ startDate: e.startDate, endDate: e.endDate, dateMode: e.dateMode, examDates: e.examDates, slots: e.slots as { start: string; end: string; capacity: number | null }[] });
  const plan = fullPlan.filter((p) => p.startAt > new Date());
  const skipped = fullPlan.length - plan.length;
  if (!plan.length) throw badRequest("All slots in these dates have already started. Choose future dates or later slot times.");

  // Start again from a clean state (only drafts exist at this point).
  const old = await ExaminationSlot.find({ entranceExamId: e._id }).select("examId").lean();
  const oldExamIds = old.map((o) => o.examId).filter(Boolean) as Types.ObjectId[];
  await ExamQuestion.deleteMany({ examId: { $in: oldExamIds } });
  await Exam.deleteMany({ _id: { $in: oldExamIds }, status: "draft" });
  await ExaminationSlot.deleteMany({ entranceExamId: e._id });

  const used: Types.ObjectId[] = [];
  const usedSet = new Set<string>();
  const report: { slot: string; questions: number; overlap: number; reused: boolean }[] = [];
  let shortage: string | null = null;
  for (const p of plan) {
    const slot = await ExaminationSlot.create({ entranceExamId: e._id, date: p.date, start: p.start, end: p.end, startAt: p.startAt, endAt: p.endAt, capacity: p.capacity, status: "draft" });
    const exam = await Exam.create(slotExamDoc(base as unknown as Record<string, unknown>, e, slot, adminId));
    slot.examId = exam._id;
    await slot.save();
    let reused = false;
    try {
      await generateExamPaper(String(exam._id), adminId, { excludeIds: used });
    } catch (err) {
      if (!(err instanceof AppError) || err.code !== "INSUFFICIENT_QUESTIONS") throw err;
      if (!opts.allowReuse) {
        shortage = `Not enough unused questions for ${dateLabel(p.date)} ${slotLabel(p)}: ${err.message}`;
        break;
      }
      await generateExamPaper(String(exam._id), adminId);
      reused = true;
    }
    const qs = (await ExamQuestion.find({ examId: exam._id }).select("questionId").lean()).map((q) => q.questionId as Types.ObjectId);
    const overlap = qs.filter((q) => usedSet.has(String(q))).length;
    for (const q of qs) if (!usedSet.has(String(q))) (usedSet.add(String(q)), used.push(q));
    slot.overlap = { questions: qs.length, sharedWithEarlierSlots: overlap, reused };
    await slot.save();
    report.push({ slot: `${p.date} ${p.start}-${p.end}`, questions: qs.length, overlap, reused });
  }
  e.generationReport = { generatedAt: new Date(), slots: plan.length, skippedStarted: skipped, generated: report.length, shortage, uniqueQuestions: usedSet.size, papers: report, reuseApproved: !!opts.allowReuse };
  e.allowReuse = !!opts.allowReuse;
  await e.save();
  await audit(adminId, "cet.papers.generate", "EntranceExam", entranceId, { slots: plan.length, generated: report.length, shortage, allowReuse: !!opts.allowReuse });
  if (shortage) throw new AppError("INSUFFICIENT_QUESTIONS", `${shortage} Approve controlled reuse to continue, or add more questions.`, { shortage, generated: report.length, total: plan.length, needsApproval: true });
  return entranceView(e.toObject());
}

export async function publishEntrance(entranceId: string, adminId: string) {
  const e = await EntranceExam.findById(entranceId);
  if (!e) throw notFound("Entrance examination");
  if (e.status !== "draft") throw conflict("This entrance examination is already published.");
  const slots = await ExaminationSlot.find({ entranceExamId: e._id }).sort({ startAt: 1 });
  const report = (e.generationReport ?? {}) as { slots?: number; generated?: number; shortage?: string | null };
  if (!slots.length || report.shortage || (report.slots ?? 0) !== slots.length || slots.some((s) => !s.examId)) throw badRequest("Generate the slot-wise question papers before publishing.");
  if (slots.some((s) => new Date(s.startAt) <= new Date())) throw badRequest("Some generated slots have already started. Generate the papers again (started slots are skipped).");
  for (const s of slots) {
    const ex = await Exam.findById(s.examId).select("status version").lean();
    if (!ex?.version) throw badRequest(`The paper for ${s.date} ${s.start} is missing. Generate the papers again.`);
    if (ex.status === "draft") await publishExam(String(s.examId), adminId);
    s.status = "open";
    await s.save();
  }
  e.status = "published";
  e.publishedAt = new Date();
  await e.save();
  await audit(adminId, "cet.entrance.publish", "EntranceExam", entranceId, { slots: slots.length });
  return entranceView(e.toObject());
}

/* ------------------------------------------------------------------ */
/*  Public registration                                                */
/* ------------------------------------------------------------------ */

/** Seats whose payment window passed go back to the pool (atomic per registration). */
export async function releaseExpiredReservations(now = new Date()) {
  const stale = await CetRegistration.find({ status: "payment_pending", seatHeld: true, reservationExpiresAt: { $lt: now } }).select("_id slotId").limit(500).lean();
  for (const r of stale) {
    const freed = await CetRegistration.findOneAndUpdate({ _id: r._id, seatHeld: true, status: "payment_pending" }, { $set: { seatHeld: false } });
    if (freed) await ExaminationSlot.updateOne({ _id: r.slotId, reservedSeats: { $gt: 0 } }, { $inc: { reservedSeats: -1 } });
  }
  return stale.length;
}

async function reserveSeat(slotId: Types.ObjectId | string, now = new Date()) {
  return ExaminationSlot.findOneAndUpdate(
    // No seat limit (capacity null), or a free seat left.
    { _id: slotId, status: "open", startAt: { $gt: now }, $or: [{ capacity: null }, { $expr: { $lt: [{ $add: ["$reservedSeats", "$confirmedBookings"] }, "$capacity"] } }] },
    { $inc: { reservedSeats: 1 } },
    { returnDocument: "after" },
  ).lean();
}

function regWindowOpen(e: { status: string; registrationStart: Date; registrationEnd: Date }, now: Date) {
  return e.status === "published" && new Date(e.registrationStart) <= now && now <= new Date(e.registrationEnd);
}

/** Registration options for a course and qualification: the matching entrance examinations and their bookable slots. */
export async function registrationOptions(courseId: string, qualification: string, now = new Date()) {
  await releaseExpiredReservations(now);
  if (!Types.ObjectId.isValid(courseId)) throw badRequest("Select a valid course.");
  const course = await Course.findOne({ _id: courseId, isActive: true }).lean();
  if (!course) throw badRequest("Select a valid course.");
  const courseEligible = (course.eligibleQualifications ?? []).includes(qualification);
  const exams = courseEligible ? await EntranceExam.find({ status: "published", category: course.category, courseIds: course._id, targetCategories: qualification }).lean() : [];
  const open = exams.filter((e) => regWindowOpen(e, now));
  const out = [];
  for (const e of open) {
    const slots = await ExaminationSlot.find({ entranceExamId: e._id, status: "open", startAt: { $gt: now } }).sort({ startAt: 1 }).lean();
    const base = await Exam.findById(e.baseExamId).select("durationMinutes totalQuestions").lean();
    out.push({
      id: String(e._id),
      title: e.title,
      category: e.category,
      fee: e.fee,
      durationMinutes: base?.durationMinutes ?? 0,
      totalQuestions: base?.totalQuestions ?? 0,
      slots: slots.map((s) => ({ id: String(s._id), date: s.date, dateLabel: dateLabel(s.date), label: slotLabel(s), available: s.capacity == null ? null : Math.max(0, s.capacity - s.reservedSeats - s.confirmedBookings), capacity: s.capacity })),
    });
  }
  return {
    course: courseView(course),
    examinationType: course.category,
    courseEligible,
    message: !courseEligible ? `${course.name} is not open to the selected qualification.` : !open.length ? `No ${CATEGORY_LABEL[course.category]} entrance examination is open for registration for ${course.name} right now.` : null,
    exams: out,
    serverNow: now,
  };
}

async function newApplicationNumber() {
  const y = new Date().getFullYear();
  return `CET${y}${String(await nextSequence(`cet-app-${y}`)).padStart(6, "0")}`;
}
async function newLoginId() {
  const y = new Date().getFullYear();
  for (let i = 0; i < 5; i++) {
    const id = `SGSUCET${y}${String(await nextSequence(`cet-login-${y}`)).padStart(5, "0")}`;
    if (!(await User.exists({ loginId: id }))) return id;
  }
  throw new AppError("INTERNAL_ERROR", "Could not create a unique Login ID.");
}

/**
 * Student password (chosen by the CET Entrance Cell): first 4 letters of the name + "@" + birth year + 3 random
 * digits, e.g. "Aayu@2004517". Easy to read, not guessable from public details. No forced change; stored only as a hash.
 */
export function studentPassword(fullName: string, dateOfBirth: string) {
  const letters = (fullName.replace(/[^A-Za-z]/g, "") + "xxxx").slice(0, 4).toLowerCase();
  const digits = String(crypto.randomInt(0, 1000)).padStart(3, "0");
  return `${letters.charAt(0).toUpperCase()}${letters.slice(1)}@${dateOfBirth.slice(0, 4)}${digits}`;
}

const QUAL_LABEL: Record<string, string> = { "12th_appearing": "12th Appearing / Appeared", "12th_passed": "12th Passed", college: "College Student", graduate: "Graduate" };

/** Original fee, admin discount and the amount payable. */
type CouponHolder = { discountPercent?: number | null; couponCode?: string | null; couponPercent?: number | null; couponEntranceId?: unknown };

/** The discount actually applied: the higher of the admin discount and the student's code (a code tied to one entrance counts only there). */
export function effectiveDiscount(reg: CouponHolder, entranceExamId: unknown) {
  const admin = reg.discountPercent ?? 0;
  const codeFits = !!reg.couponCode && (!reg.couponEntranceId || String(reg.couponEntranceId) === String(entranceExamId));
  const code = codeFits ? (reg.couponPercent ?? 0) : 0;
  return { percent: Math.max(admin, code), couponCode: codeFits && code >= admin ? reg.couponCode! : null };
}

/** Fee for one entrance examination for this student (admin discount / discount code applied). */
export function regFee(fee: number, reg: CouponHolder, entranceExamId: unknown) {
  const d = effectiveDiscount(reg, entranceExamId);
  return { ...feeBreakdown(fee, d.percent), couponCode: d.couponCode };
}

export const PAYMENT_TAX_PERCENT = 1.95;

export function feeBreakdown(fee: number, discountPercent = 0) {
  const pct = Math.min(100, Math.max(0, discountPercent || 0));
  const discountAmount = Math.round((fee * pct) / 100);
  const subtotal = Math.max(0, fee - discountAmount);
  const taxAmount = subtotal > 0 ? Math.round(subtotal * (PAYMENT_TAX_PERCENT / 100) * 100) / 100 : 0;
  const finalAmount = subtotal > 0 ? Math.round((subtotal + taxAmount) * 100) / 100 : 0;
  return { originalAmount: fee, discountPercent: pct, discountAmount, taxPercent: PAYMENT_TAX_PERCENT, taxAmount, finalAmount };
}

function reportingTime(startAt: Date) {
  return time12(new Date(new Date(startAt).getTime() - REPORTING_MINUTES * 60_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
}

/** Registration email: Login ID + password (no payment needed). */
async function registrationCredentialsEmail(reg: InstanceType<typeof CetRegistration>, password: string, reissued = false) {
  const subject = reissued ? "SGSU CET – New Login Credentials" : "SGSU CET – Registration Successful | Your Login Credentials";
  const loginUrl = `${env.appUrl}/login`;
  const text = `Dear ${reg.fullName},

${reissued ? "New login credentials were issued for your SGSU CET registration. Your earlier password no longer works." : "Your registration for the SGSU CET Entrance Portal has been completed successfully."}

REGISTRATION DETAILS
Application Number: ${reg.applicationNumber}
Student Name: ${reg.fullName}
Registered Email: ${reg.email}

LOGIN CREDENTIALS
Login ID: ${reg.loginId}
Password: ${password}
(First 4 letters of your name + @ + your birth year + 3 digits. This password cannot be changed. Keep it safe.)
Student Login Portal: ${loginUrl}

Please log in to your student dashboard to review your preferred course, select your examination slot and complete the examination fee payment.
Your examination booking will be confirmed only after successful payment.

Regards,
Geeks of Gurukul × Scope Global Skills University`;
  const html = emailHtml({
    appUrl: env.appUrl,
    heading: reissued ? "New Login Credentials" : "Registration Successful",
    greeting: `Dear ${reg.fullName},`,
    intro: reissued ? "New login credentials were issued for your SGSU CET registration. Your earlier password no longer works." : "Your registration for the SGSU CET Entrance Portal has been completed successfully.",
    blocks: [
      { kind: "highlight", title: "Your login credentials", rows: [["Login ID", reg.loginId ?? ""], ["Password", password]], note: "Your password is the first 4 letters of your name + @ + your birth year + 3 digits. This password cannot be changed. Keep it safe and do not share it." },
      { kind: "button", label: "Open Student Login", href: loginUrl },
      { kind: "rows", title: "Registration details", rows: [["Application Number", reg.applicationNumber], ["Student Name", reg.fullName], ["Registered Email", reg.email]] },
      { kind: "list", title: "Next steps", items: ["Log in to your student dashboard.", "Review your preferred course (you can change it before booking).", "Select your examination date and slot.", "Complete the examination fee payment – your booking is confirmed only after successful payment."] },
    ],
  });
  return sendLoggedEmail({ to: reg.email, type: "credentials", subject, text, html, sensitive: true, registrationId: reg._id, studentId: reg.studentId });
}

/** Booking email after verified payment: slot, payment and examination link. Never contains the password. */
async function bookingConfirmedEmail(reg: InstanceType<typeof CetRegistration>, entryToken: string, pay: { amount: number; reference: string; provider: string }) {
  const [e, slot] = await Promise.all([EntranceExam.findById(reg.entranceExamId).lean(), ExaminationSlot.findById(reg.slotId).lean()]);
  const reporting = slot ? reportingTime(slot.startAt) : "";
  const subject = "SGSU CET – Payment Successful & Examination Slot Confirmed";
  const paid = pay.provider === "waived" ? "Fee waived (100% discount)" : `₹${pay.amount} received · Reference ${pay.reference}`;
  const text = `Dear ${reg.fullName},

Your payment has been completed successfully and your examination slot is confirmed.

Student Name: ${reg.fullName}
Application Number: ${reg.applicationNumber}
Login ID: ${reg.loginId}
Preferred Course: ${reg.preferredCourseName}
Preferred Branch: ${reg.preferredBranch || "—"}
Examination: ${e?.title ?? ""}
Examination Date: ${slot ? dateLabel(slot.date) : ""}
Confirmed Slot: ${slot ? slotLabel(slot) : ""}
Reporting Time: ${reporting} (10 minutes before the slot)
Payment: ${paid}

Student Login: ${env.appUrl}/login
Your examination link: ${entryLink(entryToken)}

Your password is unchanged (from your registration email).

Regards,
Geeks of Gurukul × Scope Global Skills University`;
  const html = emailHtml({
    appUrl: env.appUrl,
    heading: "Examination Slot Confirmed",
    greeting: `Dear ${reg.fullName},`,
    intro: "Your payment has been completed successfully and your examination slot is confirmed.",
    blocks: [
      { kind: "highlight", title: "Your examination", rows: [["Examination", e?.title ?? ""], ["Date", slot ? dateLabel(slot.date) : ""], ["Slot", slot ? slotLabel(slot) : ""], ["Reporting Time", reporting], ["Login ID", reg.loginId ?? ""]], note: "Your password is unchanged (from your registration email)." },
      { kind: "button", label: "Open Your Examination Link", href: entryLink(entryToken), note: "Shows a live countdown. Log in with your registered name, Login ID and password on the examination day." },
      { kind: "rows", title: "Booking details", rows: [["Application Number", reg.applicationNumber], ["Preferred Course", reg.preferredCourseName], ["Preferred Branch", reg.preferredBranch || "—"], ["Payment", paid]] },
      { kind: "button", label: "Student Login", href: `${env.appUrl}/login` },
      { kind: "list", title: "Before the examination", items: ["Keep a recent photograph and your Aadhaar card (masked copy) ready to upload.", "Log in 10 minutes early and check your camera and microphone.", "The examination is submitted automatically when your slot ends."] },
    ],
  });
  return sendLoggedEmail({ to: reg.email, type: "slot_confirmation", subject, text, html, sensitive: true, registrationId: reg._id, studentId: reg.studentId, examId: reg.examId, slotId: reg.slotId });
}

/**
 * Free registration: saves the details, creates (or reuses) the student account with a Login ID and password and emails
 * them. No slot and no payment yet – the student books a slot and pays after logging in.
 */
export async function createRegistration(input: RegistrationInput, now = new Date()) {
  await ensureCetMigrations();
  const course = await Course.findOne({ _id: input.courseId, isActive: true }).lean();
  if (!course) throw badRequest("Select a valid course.");
  const branches = ((course.branches ?? []) as { name: string }[]).map((b) => b.name);
  if (branches.length ? !branches.includes(input.branch) : !!input.branch) throw badRequest(branches.length ? `Select a valid branch / specialization for ${course.name}.` : `${course.name} has no branches to choose from.`);
  if (!(course.eligibleQualifications ?? []).includes(input.qualification)) throw badRequest(`${course.name} is not open to ${QUAL_LABEL[input.qualification]} students.`);
  // One open registration per email: log in to continue instead of registering again.
  const open = await CetRegistration.findOne({ email: input.email, status: { $in: ["registered", "payment_pending", "paid_slot_pending"] } }).select("_id").lean();
  if (open) throw conflict("This email is already registered. Log in with the Login ID from your registration email to book your examination slot.");
  const booked = await CetRegistration.find({ email: input.email, status: "confirmed" }).select("slotId").lean();
  if (booked.length) {
    const live = await ExaminationSlot.exists({ _id: { $in: booked.map((b) => b.slotId) }, endAt: { $gt: now } });
    if (live) throw conflict("This email already has a confirmed examination booking. Log in to see it.");
  }
  let user = await User.findOne({ email: input.email });
  if (user && user.role !== "STUDENT") throw conflict("This email belongs to a staff account. Contact the CET Entrance Cell.");
  const password = studentPassword(input.fullName, input.dateOfBirth);
  const passwordHash = await hashPassword(password);
  const academicLevel = input.qualification === "12th_appearing" ? "Class 12 Appearing" : "Class 12 Passed";
  if (!user) {
    user = await User.create({
      fullName: input.fullName,
      email: input.email,
      mobile: input.mobile,
      passwordHash,
      role: "STUDENT",
      studentId: await generateStudentId(),
      academicCategory: "12th_passed",
      academicLevel,
      institutionName: input.academic.schoolName,
      status: "active",
      credentialsIssuedAt: now,
      loginId: await newLoginId(),
    });
  } else {
    user.passwordHash = passwordHash;
    user.credentialsIssuedAt = now;
    user.passwordResetRequired = false;
    if (!user.loginId) user.loginId = await newLoginId();
    await user.save();
  }
  const reg = await CetRegistration.create({
    applicationNumber: await newApplicationNumber(),
    fullName: input.fullName,
    fatherName: input.fatherName,
    motherName: input.motherName,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    email: input.email,
    mobile: input.mobile,
    guardianMobile: input.guardianMobile,
    address: input.address,
    qualification: input.qualification,
    academic: input.academic,
    preferredCourseId: course._id,
    preferredCourseName: course.name,
    preferredBranch: input.branch,
    examinationType: course.category,
    status: "registered",
    paymentStatus: "pending",
    accessTokenHash: hashToken(generateToken()),
    studentId: user._id,
    loginId: user.loginId,
    credentialsIssuedAt: now,
  });
  const mail = await registrationCredentialsEmail(reg, password);
  await audit(String(user._id), "cet.registration.create", "CetRegistration", String(reg._id), { course: course.name, qualification: input.qualification, emailStatus: mail.status });
  return { applicationNumber: reg.applicationNumber, email: reg.email, emailStatus: mail.status };
}

/* ------------------------------------------------------------------ */
/*  Student booking (after login): course → slot → payment              */
/* ------------------------------------------------------------------ */

/** The student's current registration (latest that is not cancelled). */
async function currentRegistration(studentId: string) {
  return CetRegistration.findOne({ studentId, status: { $ne: "cancelled" } }).sort({ createdAt: -1 });
}

const EDITABLE = ["registered", "payment_pending", "payment_failed"];

async function eligibleExams(reg: { examinationType: string; preferredCourseId: unknown; qualification: string } & CouponHolder, now: Date) {
  const exams = await EntranceExam.find({ status: "published", category: reg.examinationType, courseIds: reg.preferredCourseId, targetCategories: reg.qualification }).lean();
  const out = [];
  for (const e of exams.filter((x) => regWindowOpen(x, now))) {
    const [slots, base] = await Promise.all([
      ExaminationSlot.find({ entranceExamId: e._id, status: "open", startAt: { $gt: now }, examId: { $ne: null } }).sort({ startAt: 1 }).lean(),
      Exam.findById(e.baseExamId).select("durationMinutes totalQuestions").lean(),
    ]);
    out.push({
      id: String(e._id),
      title: e.title,
      category: CATEGORY_LABEL[e.category],
      durationMinutes: base?.durationMinutes ?? 0,
      totalQuestions: base?.totalQuestions ?? 0,
      ...regFee(e.fee, reg, e._id),
      slots: slots.map((sl) => ({ id: String(sl._id), date: sl.date, dateLabel: dateLabel(sl.date), label: slotLabel(sl), available: sl.capacity == null ? null : Math.max(0, sl.capacity - sl.reservedSeats - sl.confirmedBookings) })),
    });
  }
  return out;
}

/** Everything the student dashboard needs for booking: locked details, course, eligible slots, fee and status. */
export async function studentBooking(studentId: string, now = new Date()) {
  await ensureCetMigrations();
  await releaseExpiredReservations(now);
  let reg = await currentRegistration(studentId);
  if (!reg) return null;
  if (await ensureAutoCoupon(reg, now)) reg = (await currentRegistration(studentId))!;
  const autoCode = reg.couponId ? await DiscountCode.findById(reg.couponId).select("batchId").lean() : null;
  const [e, slot, course] = await Promise.all([
    reg.entranceExamId ? EntranceExam.findById(reg.entranceExamId).lean() : null,
    reg.slotId ? ExaminationSlot.findById(reg.slotId).lean() : null,
    Course.findById(reg.preferredCourseId).lean(),
  ]);
  const base = e ? await Exam.findById(e.baseExamId).select("durationMinutes").lean() : null;
  const canEditCourse = EDITABLE.includes(reg.status);
  const slotStatus = reg.status === "confirmed" ? "confirmed" : reg.status === "paid_slot_pending" ? "confirmation_pending" : reg.status === "payment_pending" && reg.seatHeld ? "reserved" : "not_booked";
  const courses = canEditCourse ? (await Course.find({ isActive: true, eligibleQualifications: reg.qualification }).sort({ category: 1, name: 1 }).lean()).map(courseView) : [];
  return {
    registration: {
      id: String(reg._id),
      applicationNumber: reg.applicationNumber,
      fullName: reg.fullName,
      fatherName: reg.fatherName,
      motherName: reg.motherName,
      dateOfBirth: reg.dateOfBirth,
      gender: reg.gender,
      email: reg.email,
      mobile: reg.mobile,
      address: reg.address,
      qualification: QUAL_LABEL[reg.qualification] ?? reg.qualification,
      academic: reg.academic,
      loginId: reg.loginId,
      courseId: String(reg.preferredCourseId),
      course: reg.preferredCourseName,
      branch: reg.preferredBranch,
      branches: ((course?.branches ?? []) as { name: string }[]).map((b) => b.name),
      category: CATEGORY_LABEL[reg.examinationType],
      status: reg.status,
      paymentStatus: reg.paymentStatus,
      slotStatus,
      createdAt: reg.createdAt,
      courseChanges: (reg.courseChanges ?? []).map((c: { fromCourse: string; fromBranch: string; toCourse: string; toBranch: string; at: Date }) => ({ from: `${c.fromCourse}${c.fromBranch ? ` – ${c.fromBranch}` : ""}`, to: `${c.toCourse}${c.toBranch ? ` – ${c.toBranch}` : ""}`, at: c.at })),
    },
    canEditCourse,
    courses,
    exams: reg.status === "confirmed" || reg.status === "paid_slot_pending" ? [] : await eligibleExams(reg, now),
    selected: e && slot
      ? {
          examination: e.title,
          category: CATEGORY_LABEL[e.category],
          entranceExamId: String(e._id),
          slotId: String(slot._id),
          date: dateLabel(slot.date),
          slot: slotLabel(slot),
          startAt: slot.startAt,
          durationMinutes: base?.durationMinutes ?? 0,
          reservationExpiresAt: reg.seatHeld ? reg.reservationExpiresAt : null,
          ...regFee(e.fee, reg, e._id),
        }
      : null,
    coupon: reg.couponCode ? { code: reg.couponCode, percent: reg.couponPercent ?? 0, adminPercent: reg.discountPercent ?? 0, appliesHere: !reg.couponEntranceId || !e || String(reg.couponEntranceId) === String(e._id), auto: autoCode?.batchId === AUTO_BATCH } : null,
    adminDiscountPercent: reg.discountPercent ?? 0,
    paymentMode: paymentMode(),
    serverNow: now,
  };
}

/** Student changes the preferred course / branch before the booking is confirmed (audited, personal details stay locked). */
export async function changePreferredCourse(studentId: string, input: { courseId: string; branch: string }, now = new Date()) {
  const reg = await currentRegistration(studentId);
  if (!reg) throw notFound("Registration");
  if (!EDITABLE.includes(reg.status)) throw conflict("Your examination booking is confirmed. Contact the CET Entrance Cell to correct your course.");
  const course = await Course.findOne({ _id: input.courseId, isActive: true }).lean();
  if (!course) throw badRequest("Select a valid course.");
  if (!(course.eligibleQualifications ?? []).includes(reg.qualification)) throw badRequest(`${course.name} is not open to ${QUAL_LABEL[reg.qualification]} students.`);
  const branches = ((course.branches ?? []) as { name: string }[]).map((b) => b.name);
  if (branches.length ? !branches.includes(input.branch) : !!input.branch) throw badRequest(branches.length ? `Select a valid branch / specialization for ${course.name}.` : `${course.name} has no branches to choose from.`);
  if (String(course._id) === String(reg.preferredCourseId) && input.branch === reg.preferredBranch) return studentBooking(studentId, now);
  // A held slot of an examination that does not cover the new course is released (no incompatible booking is kept).
  if (reg.entranceExamId) {
    const e = await EntranceExam.findById(reg.entranceExamId).select("category courseIds").lean();
    const fits = !!e && e.category === course.category && (e.courseIds as unknown[]).some((c) => String(c) === String(course._id));
    if (!fits) await releaseRegistrationSlot(reg);
  }
  reg.courseChanges.push({
    fromCourseId: reg.preferredCourseId,
    fromCourse: reg.preferredCourseName,
    fromBranch: reg.preferredBranch,
    fromCategory: reg.examinationType,
    toCourseId: course._id,
    toCourse: course.name,
    toBranch: input.branch,
    toCategory: course.category,
    by: "student",
    byUserId: new Types.ObjectId(studentId),
    at: now,
  });
  reg.preferredCourseId = course._id;
  reg.preferredCourseName = course.name;
  reg.preferredBranch = input.branch;
  reg.examinationType = course.category as "technical" | "non_technical";
  await reg.save();
  await audit(studentId, "cet.registration.course_change", "CetRegistration", String(reg._id), { to: course.name, branch: input.branch, category: course.category });
  return studentBooking(studentId, now);
}

/** Frees a held seat and clears the chosen slot (payment failed, cancelled, expired or course changed). */
async function releaseRegistrationSlot(reg: InstanceType<typeof CetRegistration>, paymentStatus?: "failed" | "cancelled") {
  const freed = await CetRegistration.findOneAndUpdate({ _id: reg._id, seatHeld: true, status: { $ne: "confirmed" } }, { $set: { seatHeld: false } });
  if (freed && freed.slotId) await ExaminationSlot.updateOne({ _id: freed.slotId, reservedSeats: { $gt: 0 } }, { $inc: { reservedSeats: -1 } });
  reg.seatHeld = false;
  reg.slotId = null;
  reg.examId = null;
  reg.entranceExamId = null;
  reg.reservationExpiresAt = null;
  reg.status = "registered";
  if (paymentStatus) reg.paymentStatus = paymentStatus;
  await CetRegistration.updateOne({ _id: reg._id, status: { $ne: "confirmed" } }, { $set: { seatHeld: false, slotId: null, examId: null, entranceExamId: null, reservationExpiresAt: null, status: "registered", ...(paymentStatus ? { paymentStatus } : {}) } });
}

/** Student picks a date and slot: the seat is held for the checkout period (not confirmed until payment). */
export async function bookSlot(studentId: string, input: { entranceExamId: string; slotId: string }, now = new Date()) {
  await releaseExpiredReservations(now);
  const reg = await currentRegistration(studentId);
  if (!reg) throw notFound("Registration");
  if (!EDITABLE.includes(reg.status)) throw conflict(reg.status === "confirmed" ? "Your examination slot is already confirmed." : "Your payment is being confirmed. Contact the CET Entrance Cell if this takes long.");
  const e = await EntranceExam.findById(input.entranceExamId).lean();
  if (!e || e.status !== "published" || e.category !== reg.examinationType || !(e.courseIds as unknown[]).some((c) => String(c) === String(reg.preferredCourseId)) || !(e.targetCategories ?? []).includes(reg.qualification))
    throw badRequest("This entrance examination is not available for your course.");
  if (!regWindowOpen(e, now)) throw badRequest("Booking for this entrance examination is closed.");
  const slot = await ExaminationSlot.findOne({ _id: input.slotId, entranceExamId: e._id }).lean();
  if (!slot || !slot.examId || slot.status !== "open" || new Date(slot.startAt) <= now) throw badRequest("This slot can no longer be booked. Choose another slot.");
  if (reg.seatHeld && String(reg.slotId) === String(slot._id)) {
    await CetRegistration.updateOne({ _id: reg._id }, { $set: { reservationExpiresAt: new Date(now.getTime() + RESERVATION_MINUTES * 60_000) } });
    return studentBooking(studentId, now);
  }
  if (reg.seatHeld) await releaseRegistrationSlot(reg);
  const held = await reserveSeat(slot._id, now);
  if (!held) throw conflict("This slot is full. Choose another slot.");
  await CetRegistration.updateOne(
    { _id: reg._id },
    { $set: { entranceExamId: e._id, slotId: slot._id, examId: slot.examId, status: "payment_pending", paymentStatus: "pending", seatHeld: true, reservationExpiresAt: new Date(now.getTime() + RESERVATION_MINUTES * 60_000) } },
  );
  await audit(studentId, "cet.slot.hold", "CetRegistration", String(reg._id), { slotId: String(slot._id) });
  return studentBooking(studentId, now);
}

/** Payment for the logged-in student's held slot (mock testing mode). */
export async function studentMockPay(studentId: string, outcome: "success" | "failed" | "cancelled", now = new Date()) {
  const reg = await currentRegistration(studentId);
  if (!reg) throw notFound("Registration");
  if (reg.status === "confirmed") return { status: "confirmed" as const, applicationNumber: reg.applicationNumber, loginId: reg.loginId, alreadyConfirmed: true };
  if (reg.status !== "payment_pending" || !reg.slotId) throw badRequest("Select an examination slot first.");
  const e = await EntranceExam.findById(reg.entranceExamId).lean();
  if (!e) throw notFound("Entrance examination");
  await recheckCoupon(reg, now);
  const fee = regFee(e.fee, reg, e._id);
  // Nothing to pay (100 % discount): confirmed without a payment gateway.
  if (fee.finalAmount === 0) return confirmPaidRegistration(reg, now, { provider: "waived", reference: `WAIVED-${reg.applicationNumber}-${Date.now().toString(36).toUpperCase()}`, isTest: false });
  if (paymentMode() !== "mock") throw new AppError("FORBIDDEN", "Test payments are not available on this server.");
  await releaseExpiredReservations(now);
  const reference = `MOCK-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  if (outcome !== "success") {
    await CetPayment.create({ registrationId: reg._id, studentId: reg.studentId, entranceExamId: e._id, slotId: reg.slotId, amount: fee.finalAmount, originalAmount: fee.originalAmount, discountPercent: fee.discountPercent, discountAmount: fee.discountAmount, couponCode: fee.couponCode, provider: "mock", reference, status: outcome, isTest: true });
    await releaseRegistrationSlot(reg, outcome);
    await audit(studentId, "cet.payment.failed", "CetRegistration", String(reg._id), { outcome });
    return { status: "payment_failed" as const, applicationNumber: reg.applicationNumber, loginId: reg.loginId, alreadyConfirmed: false };
  }
  return confirmPaidRegistration(reg, now, { provider: "mock", reference, isTest: true });
}

async function regByToken(token: string) {
  if (!token || token.length < 20) throw notFound("Application");
  const reg = await CetRegistration.findOne({ accessTokenHash: hashToken(token) });
  if (!reg) throw notFound("Application");
  return reg;
}

export async function applicationSummary(token: string) {
  await releaseExpiredReservations();
  const reg = await regByToken(token);
  const [e, slot] = await Promise.all([EntranceExam.findById(reg.entranceExamId).lean(), ExaminationSlot.findById(reg.slotId).lean()]);
  const base = e ? await Exam.findById(e.baseExamId).select("durationMinutes").lean() : null;
  return {
    applicationNumber: reg.applicationNumber,
    fullName: reg.fullName,
    email: reg.email,
    mobile: reg.mobile,
    qualification: reg.qualification,
    course: reg.preferredCourseName,
    branch: reg.preferredBranch,
    examination: e?.title ?? "",
    category: CATEGORY_LABEL[reg.examinationType],
    date: slot ? dateLabel(slot.date) : "",
    slot: slot ? slotLabel(slot) : "",
    durationMinutes: base?.durationMinutes ?? 0,
    fee: regFee(e?.fee ?? 0, reg, reg.entranceExamId).finalAmount,
    status: reg.status,
    paymentStatus: reg.paymentStatus,
    seatHeld: reg.seatHeld,
    reservationExpiresAt: reg.reservationExpiresAt,
    loginId: reg.status === "confirmed" ? reg.loginId : null,
    paymentMode: paymentMode(),
  };
}

function entryLink(token: string) {
  return `${env.appUrl}/cet/exam/${token}`;
}

/** Issues (or re-issues) a temporary password and a fresh examination link. The old link stops working. */
async function issueCredentials(reg: InstanceType<typeof CetRegistration>, existingUser: boolean) {
  const entryToken = generateToken();
  reg.entryTokenHash = hashToken(entryToken);
  reg.entryLinkCreatedAt = new Date();
  await reg.save();
  // Every registration / resend issues the password and emails it. Students cannot change it themselves.
  void existingUser;
  const password: string | null = studentPassword(reg.fullName, reg.dateOfBirth);
  await User.updateOne(
    { _id: reg.studentId },
    { $set: { passwordHash: await hashPassword(password), passwordResetRequired: false, temporaryCredentialExpiresAt: null, credentialsIssuedAt: new Date() } },
  );
  return { entryToken, password };
}

async function credentialsEmail(reg: InstanceType<typeof CetRegistration>, issued: { entryToken: string; password: string | null }, reissued = false) {
  const [e, slot] = await Promise.all([EntranceExam.findById(reg.entranceExamId).lean(), ExaminationSlot.findById(reg.slotId).lean()]);
  const reporting = slot ? time12(new Date(new Date(slot.startAt).getTime() - REPORTING_MINUTES * 60_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })) : "";
  const pw = issued.password
    ? `Password: ${issued.password}\n(First 4 letters of your name + @ + your birth year + 3 digits. This password cannot be changed. Keep it safe.)`
    : "Password: use your existing portal password (or 'Forgot password' on the login page).";
  const subject = reissued ? "SGSU CET – New Login Credentials & Examination Link" : "SGSU CET Examination – Registration Successful & Login Credentials";
  const text = `Dear ${reg.fullName},

${reissued ? "New login credentials and a new examination link were issued for your application. Earlier links no longer work." : "Congratulations! Your registration for the SGSU CET Examination has been completed successfully.\nYour examination application and selected slot have been confirmed."}

APPLICATION DETAILS
Application Number: ${reg.applicationNumber}
Student Name: ${reg.fullName}
Course Applied For: ${reg.preferredCourseName}
Preferred Branch: ${reg.preferredBranch || "—"}
Examination Name: ${e?.title ?? ""}
Examination Category: ${CATEGORY_LABEL[reg.examinationType]}

SELECTED EXAMINATION SLOT
Examination Date: ${slot ? dateLabel(slot.date) : ""}
Slot Timing: ${slot ? slotLabel(slot) : ""}
Reporting Time: ${reporting} (10 minutes before the slot)

LOGIN CREDENTIALS
Login ID: ${reg.loginId}
${pw}
Student Login Portal: ${env.appUrl}/login

YOUR EXAMINATION LINK
${entryLink(issued.entryToken)}
Open it to see your schedule and live countdown. On the examination day, log in with your registered name, Login ID and password.

IMPORTANT INSTRUCTIONS
1. Open the Student Login Portal and log in with your Login ID and password.
2. Log in at least 10 minutes before your examination and complete the camera and microphone checks.
3. The examination is submitted automatically when your slot ends.

Regards,
Geeks of Gurukul × Scope Global Skills University`;
  // The log keeps the subject and status only – never the password or the link.
  const html = emailHtml({
    appUrl: env.appUrl,
    heading: reissued ? "New Login Credentials" : "Registration Successful",
    greeting: `Dear ${reg.fullName},`,
    intro: reissued ? "New login credentials and a new examination link were issued for your application. Earlier links no longer work." : "Congratulations! Your registration for the SGSU CET Examination is complete and your examination slot is confirmed.",
    blocks: [
      {
        kind: "highlight",
        title: "Your login credentials",
        rows: [["Login ID", reg.loginId ?? ""], ...(issued.password ? ([["Password", issued.password]] as [string, string][]) : [])],
        note: issued.password ? "Your password is the first 4 letters of your name + @ + your birth year + 3 digits. This password cannot be changed. Keep it safe and do not share it." : "Use your existing portal password (or 'Forgot password' on the login page).",
      },
      { kind: "button", label: "Open Student Login", href: `${env.appUrl}/login` },
      { kind: "rows", title: "Selected examination slot", rows: [["Examination Date", slot ? dateLabel(slot.date) : ""], ["Slot Timing", slot ? slotLabel(slot) : ""], ["Reporting Time", `${reporting} (10 minutes before the slot)`]] },
      { kind: "rows", title: "Application details", rows: [["Application Number", reg.applicationNumber], ["Student Name", reg.fullName], ["Course Applied For", reg.preferredCourseName], ["Preferred Branch", reg.preferredBranch || "—"], ["Examination", e?.title ?? ""], ["Examination Category", CATEGORY_LABEL[reg.examinationType]]] },
      { kind: "button", label: "Open Your Examination Link", href: entryLink(issued.entryToken), note: "Shows your schedule and a live countdown. On the examination day, log in with your registered name, Login ID and password." },
      { kind: "list", title: "Important instructions", items: ["Log in with your Login ID and password.", "Log in at least 10 minutes before your slot and keep your camera and microphone ready.", "The examination is submitted automatically when your slot ends."] },
    ],
  });
  return sendLoggedEmail({ to: reg.email, type: "credentials", subject, text, html, sensitive: true, registrationId: reg._id, studentId: reg.studentId, examId: reg.examId, slotId: reg.slotId });
}

/**
 * Mock payment (testing only). Success confirms the slot, activates the account, issues the Login ID and a temporary
 * password, creates the examination link and admit card, and emails the credentials. Repeated calls never activate twice.
 */
export async function mockPayment(token: string, outcome: "success" | "failed" | "cancelled", now = new Date()) {
  if (paymentMode() !== "mock") throw new AppError("FORBIDDEN", "Test payments are not available on this server.");
  await releaseExpiredReservations(now);
  const reg = await regByToken(token);
  if (reg.status === "confirmed") return { status: "confirmed" as const, applicationNumber: reg.applicationNumber, loginId: reg.loginId, alreadyConfirmed: true };
  const e = await EntranceExam.findById(reg.entranceExamId).lean();
  if (!e) throw notFound("Entrance examination");
  const reference = `MOCK-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  if (outcome !== "success") {
    await CetPayment.create({ registrationId: reg._id, entranceExamId: e._id, amount: e.fee, provider: "mock", reference, status: outcome, isTest: true });
    const freed = await CetRegistration.findOneAndUpdate({ _id: reg._id, status: "payment_pending", seatHeld: true }, { $set: { seatHeld: false, status: "payment_failed", paymentStatus: outcome } });
    if (freed) await ExaminationSlot.updateOne({ _id: reg.slotId, reservedSeats: { $gt: 0 } }, { $inc: { reservedSeats: -1 } });
    else await CetRegistration.updateOne({ _id: reg._id, status: { $ne: "confirmed" } }, { $set: { status: "payment_failed", paymentStatus: outcome } });
    return { status: "payment_failed" as const, applicationNumber: reg.applicationNumber, loginId: null, alreadyConfirmed: false };
  }

  return confirmPaidRegistration(reg, now, { provider: "mock", reference, isTest: true });
}

/* ------------------------------------------------------------------ */
/*  Razorpay                                                           */
/* ------------------------------------------------------------------ */

/** Starts a Razorpay payment: holds the seat and creates an order for the payable fee (amount set by the server). */
async function startRazorpay(reg: InstanceType<typeof CetRegistration>, now: Date) {
  if (paymentMode() !== "razorpay") throw new AppError("FORBIDDEN", "Online payments are not enabled on this server.");
  if (reg.status === "confirmed") throw conflict("This application is already paid.");
  if (reg.status === "cancelled") throw conflict("This application was cancelled. Please register again.");
  if (!reg.slotId) throw badRequest("Select an examination slot first.");
  const e = await EntranceExam.findById(reg.entranceExamId).lean();
  if (!e) throw notFound("Entrance examination");
  if (!reg.seatHeld) {
    const ok = await reserveSeat(reg.slotId, now);
    if (!ok) throw conflict("Your seat reservation expired and this slot is now full. Please choose another slot.");
    await CetRegistration.updateOne({ _id: reg._id }, { $set: { seatHeld: true, status: "payment_pending", reservationExpiresAt: new Date(now.getTime() + RESERVATION_MINUTES * 60_000) } });
  }
  await recheckCoupon(reg, now);
  const fee = regFee(e.fee, reg, e._id);
  if (fee.finalAmount <= 0) throw badRequest("Nothing to pay for this booking.");
  let order;
  try {
    order = await createRazorpayOrder(fee.finalAmount, reg.applicationNumber, { registrationId: String(reg._id), applicationNumber: reg.applicationNumber });
  } catch (err) {
    console.error("[razorpay-order]", err);
    throw new AppError("UPSTREAM_ERROR", "The payment gateway is not reachable right now. Please try again in a few minutes.");
  }
  await CetPayment.create({ registrationId: reg._id, studentId: reg.studentId, entranceExamId: e._id, slotId: reg.slotId, amount: fee.finalAmount, originalAmount: fee.originalAmount, discountPercent: fee.discountPercent, discountAmount: fee.discountAmount, couponCode: fee.couponCode, provider: "razorpay", reference: order.id, orderId: order.id, status: "created", isTest: razorpayKeys().keyId.startsWith("rzp_test_") });
  return {
    keyId: razorpayKeys().keyId,
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    name: "SGSU CET Entrance Examination",
    description: `Examination fee · ${reg.applicationNumber}`,
    prefill: { name: reg.fullName, email: reg.email, contact: reg.mobile },
  };
}

/** Older application links (payment page by token). */
export async function razorpayOrder(token: string, now = new Date()) {
  await releaseExpiredReservations(now);
  return startRazorpay(await regByToken(token), now);
}

/** Logged-in student pays for the held slot. */
export async function studentRazorpayOrder(studentId: string, now = new Date()) {
  await releaseExpiredReservations(now);
  const reg = await currentRegistration(studentId);
  if (!reg) throw notFound("Registration");
  return startRazorpay(reg, now);
}

/** Confirms a Razorpay payment after checkout (signature verified on the server) or from the webhook. */
export async function razorpayConfirm(orderId: string, paymentId: string, opts: { signature?: string; token?: string; studentId?: string; fromWebhook?: boolean }, now = new Date()) {
  if (!opts.fromWebhook && !verifyCheckoutSignature(orderId, paymentId, opts.signature ?? "")) throw badRequest("Payment verification failed. If money was deducted, it will be confirmed automatically or refunded by Razorpay.");
  const order = await CetPayment.findOne({ provider: "razorpay", orderId }).sort({ createdAt: -1 });
  if (!order) throw notFound("Payment order");
  const reg = await CetRegistration.findById(order.registrationId);
  if (!reg) throw notFound("Application");
  // The checkout call must come from the same application link.
  if (opts.token && reg.accessTokenHash !== hashToken(opts.token)) throw new AppError("FORBIDDEN", "This payment belongs to another application.");
  if (opts.studentId && String(reg.studentId) !== opts.studentId) throw new AppError("FORBIDDEN", "This payment belongs to another application.");
  if (order.status === "created") await CetPayment.updateOne({ _id: order._id }, { $set: { status: "success", paymentId, verifiedAt: now } });
  if (reg.status === "confirmed" || reg.status === "paid_slot_pending") return { status: reg.status as "confirmed", applicationNumber: reg.applicationNumber, loginId: reg.loginId, alreadyConfirmed: true };
  return confirmPaidRegistration(reg, now, { provider: "razorpay", reference: paymentId, isTest: order.isTest, orderId, paymentId });
}

/* ------------------------------------------------------------------ */
/*  Cashfree                                                           */
/* ------------------------------------------------------------------ */

/** Starts a Cashfree payment: holds the seat and creates an order for the payable fee (amount set by the server). */
async function startCashfree(reg: InstanceType<typeof CetRegistration>, now: Date) {
  if (paymentMode() !== "cashfree") throw new AppError("FORBIDDEN", "Online payments are not enabled on this server.");
  if (reg.status === "confirmed") throw conflict("This application is already paid.");
  if (reg.status === "cancelled") throw conflict("This application was cancelled. Please register again.");
  if (!reg.slotId) throw badRequest("Select an examination slot first.");
  const e = await EntranceExam.findById(reg.entranceExamId).lean();
  if (!e) throw notFound("Entrance examination");
  if (!reg.seatHeld) {
    const ok = await reserveSeat(reg.slotId, now);
    if (!ok) throw conflict("Your seat reservation expired and this slot is now full. Please choose another slot.");
    await CetRegistration.updateOne({ _id: reg._id }, { $set: { seatHeld: true, status: "payment_pending", reservationExpiresAt: new Date(now.getTime() + RESERVATION_MINUTES * 60_000) } });
  }
  await recheckCoupon(reg, now);
  const fee = regFee(e.fee, reg, e._id);
  if (fee.finalAmount <= 0) throw badRequest("Nothing to pay for this booking.");
  const orderId = `${reg.applicationNumber}_${now.getTime().toString(36)}`.toUpperCase();
  let order;
  try {
    order = await createCashfreeOrder({
      orderId,
      amount: fee.finalAmount,
      customer: { id: String(reg.studentId ?? reg._id), name: reg.fullName, email: reg.email, phone: reg.mobile },
      returnUrl: `${env.appUrl}/student/booking?cf_order={order_id}`,
      notifyUrl: `${env.appUrl}/api/public/cet/cashfree-webhook`,
      note: `SGSU CET examination fee · ${reg.applicationNumber}`,
      tags: { registrationId: String(reg._id), applicationNumber: reg.applicationNumber },
    });
  } catch (err) {
    console.error("[cashfree-order]", err);
    throw new AppError("UPSTREAM_ERROR", "The payment gateway is not reachable right now. Please try again in a few minutes.");
  }
  await CetPayment.create({ registrationId: reg._id, studentId: reg.studentId, entranceExamId: e._id, slotId: reg.slotId, amount: fee.finalAmount, originalAmount: fee.originalAmount, discountPercent: fee.discountPercent, discountAmount: fee.discountAmount, couponCode: fee.couponCode, provider: "cashfree", reference: order.orderId, orderId: order.orderId, status: "created", isTest: cashfreeKeys().env !== "production" });
  return { mode: cashfreeKeys().env, orderId: order.orderId, paymentSessionId: order.paymentSessionId, amount: order.amount, currency: order.currency };
}

/** Logged-in student pays for the held slot through Cashfree. */
export async function studentCashfreeOrder(studentId: string, now = new Date()) {
  await releaseExpiredReservations(now);
  const reg = await currentRegistration(studentId);
  if (!reg) throw notFound("Registration");
  return startCashfree(reg, now);
}

/**
 * Confirms a Cashfree payment (after the checkout, on return from the bank page, or from the webhook). The order
 * status and amount are read from Cashfree itself, so a browser cannot fake a payment.
 */
export async function cashfreeConfirm(orderId: string, opts: { studentId?: string; fromWebhook?: boolean }, now = new Date()) {
  const order = await CetPayment.findOne({ provider: "cashfree", orderId }).sort({ createdAt: -1 });
  if (!order) throw notFound("Payment order");
  const reg = await CetRegistration.findById(order.registrationId);
  if (!reg) throw notFound("Application");
  if (opts.studentId && String(reg.studentId) !== opts.studentId) throw new AppError("FORBIDDEN", "This payment belongs to another application.");
  if (reg.status === "confirmed" || reg.status === "paid_slot_pending") return { status: reg.status as "confirmed", applicationNumber: reg.applicationNumber, loginId: reg.loginId, alreadyConfirmed: true };
  let cf;
  try {
    cf = await getCashfreeOrder(orderId);
  } catch (err) {
    console.error("[cashfree-status]", err);
    throw new AppError("UPSTREAM_ERROR", "Could not check the payment with Cashfree. If money was deducted, your slot will be confirmed automatically in a few minutes.");
  }
  if (cf.status !== "PAID") {
    if (["EXPIRED", "TERMINATED"].includes(cf.status) && order.status === "created") await CetPayment.updateOne({ _id: order._id }, { $set: { status: "failed" } });
    throw badRequest("The payment is not complete. If money was deducted, your slot will be confirmed automatically in a few minutes – otherwise please try again.");
  }
  if (Math.abs(cf.amount - order.amount) > 0.01 || cf.currency !== "INR") {
    console.error("[cashfree-amount-mismatch]", orderId, cf.amount, order.amount);
    throw badRequest("The paid amount does not match the fee. Please contact the CET Entrance Cell.");
  }
  const p = await getCashfreeSuccessfulPayment(orderId).catch(() => null);
  const paymentId = p?.paymentId ?? orderId;
  if (order.status === "created") await CetPayment.updateOne({ _id: order._id }, { $set: { status: "success", paymentId, verifiedAt: now } });
  return confirmPaidRegistration(reg, now, { provider: "cashfree", reference: paymentId, isTest: order.isTest, orderId, paymentId });
}

/**
 * Confirms a paid registration (mock, Razorpay or fully discounted): seat, examination link, admit card and the
 * booking email. Exactly one call confirms; repeats return the confirmed state. When the money is already taken
 * (Razorpay) but the seat can no longer be held, the record becomes "paid_slot_pending" for the admin to resolve –
 * a successful payment is never lost.
 */
async function confirmPaidRegistration(
  reg: InstanceType<typeof CetRegistration>,
  now: Date,
  pay: { provider: "mock" | "razorpay" | "cashfree" | "waived"; reference: string; isTest: boolean; orderId?: string; paymentId?: string },
) {
  const e = await EntranceExam.findById(reg.entranceExamId).lean();
  if (!e) throw notFound("Entrance examination");
  const fee = regFee(e.fee, reg, e._id);
  const reference = pay.reference;
  const recordPayment = async (studentId: unknown) => {
    if (pay.provider === "razorpay" || pay.provider === "cashfree") await CetPayment.updateOne({ provider: pay.provider, orderId: pay.orderId }, { $set: { studentId, status: "success", paymentId: pay.paymentId, verifiedAt: now } });
    else await CetPayment.create({ registrationId: reg._id, studentId, entranceExamId: e._id, slotId: reg.slotId, amount: fee.finalAmount, originalAmount: fee.originalAmount, discountPercent: fee.discountPercent, discountAmount: fee.discountAmount, couponCode: fee.couponCode, provider: pay.provider, reference, status: "success", isTest: pay.isTest, verifiedAt: now });
  };
  // Seat expired while paying: try to take it again.
  if (!reg.seatHeld) {
    const ok = reg.slotId ? await reserveSeat(reg.slotId, now) : null;
    if (!ok) {
      if (pay.provider !== "razorpay" && pay.provider !== "cashfree") throw conflict("Your seat reservation expired and this slot is now full. Please choose another slot.");
      const parked = await CetRegistration.findOneAndUpdate({ _id: reg._id, status: { $in: ["payment_pending", "payment_failed", "registered"] } }, { $set: { status: "paid_slot_pending", paymentStatus: "successful", seatHeld: false, reservationExpiresAt: null } }, { returnDocument: "after" });
      if (parked) {
        await recordPayment(reg.studentId);
        await audit(reg.studentId ? String(reg.studentId) : null, "cet.payment.slot_pending", "CetRegistration", String(reg._id), { reference, provider: pay.provider });
        await sendLoggedEmail({
          to: reg.email,
          type: "payment_success",
          subject: "SGSU CET – Payment Received, Slot Confirmation Pending",
          text: `Dear ${reg.fullName},\n\nWe received your payment (${reference}) for application ${reg.applicationNumber}, but your selected slot could not be confirmed. The CET Entrance Cell will confirm a slot for you and email you. You do not need to pay again.\n\nRegards,\nGeeks of Gurukul × Scope Global Skills University`,
          registrationId: reg._id,
          studentId: reg.studentId,
        });
      }
      return { status: "paid_slot_pending" as const, applicationNumber: reg.applicationNumber, loginId: reg.loginId, alreadyConfirmed: false };
    }
    await CetRegistration.updateOne({ _id: reg._id }, { $set: { seatHeld: true } });
  }
  // Exactly one request wins the confirmation.
  const won = await CetRegistration.findOneAndUpdate({ _id: reg._id, status: { $in: ["payment_pending", "payment_failed"] } }, { $set: { status: "confirmed", paymentStatus: "successful", confirmedAt: now, seatHeld: false, reservationExpiresAt: null } }, { returnDocument: "after" });
  if (!won) {
    reg = (await CetRegistration.findById(reg._id))!;
    return { status: "confirmed" as const, applicationNumber: reg.applicationNumber, loginId: reg.loginId, alreadyConfirmed: true };
  }
  await ExaminationSlot.updateOne({ _id: reg.slotId }, { $inc: { reservedSeats: -1, confirmedBookings: 1 } });
  await ExaminationSlot.updateOne({ _id: reg.slotId, reservedSeats: { $lt: 0 } }, { $set: { reservedSeats: 0 } });
  // The discount code counts as used only once the payment is confirmed.
  if (won.couponId && fee.couponCode) await DiscountCode.updateOne({ _id: won.couponId }, { $inc: { usedCount: 1 } });

  // Registration-first flow: the account and Login ID already exist (credentials were emailed at registration).
  if (won.studentId && won.credentialsIssuedAt) {
    const entryToken = generateToken();
    won.entryTokenHash = hashToken(entryToken);
    won.entryLinkCreatedAt = now;
    won.admitCardGeneratedAt = now;
    await won.save();
    await recordPayment(won.studentId);
    const mail = await bookingConfirmedEmail(won, entryToken, { amount: fee.finalAmount, reference, provider: pay.provider });
    await audit(String(won.studentId), "cet.payment.success", "CetRegistration", String(won._id), { reference, provider: pay.provider, test: pay.isTest, amount: fee.finalAmount, discount: fee.discountPercent });
    return { status: "confirmed" as const, applicationNumber: won.applicationNumber, loginId: won.loginId, alreadyConfirmed: false, emailStatus: mail.status };
  }

  // Older applications (paid before an account existed): create the account and email the credentials now.
  let user = await User.findOne({ email: won.email });
  const existingUser = !!user;
  if (user && user.role !== "STUDENT") throw conflict("This email belongs to a staff account. Contact the CET Entrance Cell.");
  if (!user) {
    user = await User.create({
      fullName: won.fullName,
      email: won.email,
      mobile: won.mobile,
      passwordHash: await hashPassword(generateToken(16)),
      role: "STUDENT",
      studentId: await generateStudentId(),
      academicCategory: "12th_passed",
      academicLevel: won.qualification === "12th_appearing" ? "Class 12 Appearing" : "Class 12 Passed",
      institutionName: (won.academic as { schoolName?: string; collegeName?: string })?.schoolName || (won.academic as { collegeName?: string })?.collegeName || "",
      status: "active",
    });
  }
  if (!user.loginId) {
    user.loginId = await newLoginId();
    await user.save();
  }
  won.studentId = user._id;
  won.loginId = user.loginId!;
  won.admitCardGeneratedAt = now;
  won.credentialsIssuedAt = now;
  await won.save();
  await recordPayment(user._id);
  const issued = await issueCredentials(won, existingUser);
  const mail = await credentialsEmail(won, issued);
  await audit(String(user._id), "cet.payment.success", "CetRegistration", String(won._id), { reference, provider: pay.provider, test: pay.isTest, loginId: won.loginId });
  return { status: "confirmed" as const, applicationNumber: won.applicationNumber, loginId: won.loginId, alreadyConfirmed: false, emailStatus: mail.status };
}

/** Admin: new temporary password + new examination link, emailed (passwords are never shown to admins). */
export async function resendCredentials(registrationId: string, adminId: string) {
  if (!Types.ObjectId.isValid(registrationId)) throw notFound("Registration");
  const reg = await CetRegistration.findById(registrationId);
  if (!reg) throw notFound("Registration");
  if (!reg.studentId) throw badRequest("Credentials are issued only after a successful payment.");
  let mail;
  if (reg.status === "confirmed") {
    const issued = await issueCredentials(reg, false);
    mail = await credentialsEmail(reg, issued, true);
  } else {
    // Before the booking is confirmed: a new password only (there is no examination link yet).
    const password = studentPassword(reg.fullName, reg.dateOfBirth);
    await User.updateOne({ _id: reg.studentId }, { $set: { passwordHash: await hashPassword(password), credentialsIssuedAt: new Date(), passwordResetRequired: false } });
    mail = await registrationCredentialsEmail(reg, password, true);
  }
  await audit(adminId, "cet.credentials.resend", "CetRegistration", registrationId, { emailStatus: mail.status });
  return { emailStatus: mail.status, failureReason: mail.failureReason };
}

/* ------------------------------------------------------------------ */
/*  Email log                                                          */
/* ------------------------------------------------------------------ */

export async function sendLoggedEmail(o: { to: string; type: string; subject: string; text: string; html?: string; sensitive?: boolean; registrationId?: unknown; studentId?: unknown; examId?: unknown; slotId?: unknown; dedupeKey?: string }) {
  let rec;
  try {
    rec = await EmailNotification.create({ to: o.to, type: o.type, subject: o.subject, registrationId: o.registrationId ?? null, studentId: o.studentId ?? null, examId: o.examId ?? null, slotId: o.slotId ?? null, status: "processing", dedupeKey: o.dedupeKey ?? null });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return { status: "duplicate" as const, failureReason: null };
    throw err;
  }
  try {
    const ok = await sendMail(o.to, o.subject, o.text, { sensitive: o.sensitive, html: o.html });
    await EmailNotification.updateOne({ _id: rec._id }, ok ? { $set: { status: "sent", sentAt: new Date() } } : { $set: { status: "failed", failureReason: "SMTP is not configured on the server." } });
    return { status: ok ? ("sent" as const) : ("failed" as const), failureReason: ok ? null : "SMTP is not configured on the server." };
  } catch (err) {
    const reason = String((err as Error).message || err).slice(0, 300);
    await EmailNotification.updateOne({ _id: rec._id }, { $set: { status: "failed", failureReason: reason }, $inc: { retryCount: 1 } });
    return { status: "failed" as const, failureReason: reason };
  }
}

/** Exam-day reminders (default 8:00 AM IST). One per registration; never includes a password. */
export async function sendDueReminders(now = new Date()) {
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const hour = Number(now.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  const slots = await ExaminationSlot.find({ date: today, status: "open", endAt: { $gt: now } }).lean();
  let sent = 0;
  for (const s of slots) {
    const e = await EntranceExam.findById(s.entranceExamId).select("title reminderHour").lean();
    if (!e || hour < (e.reminderHour ?? 8)) continue;
    const regs = await CetRegistration.find({ slotId: s._id, status: "confirmed" }).lean();
    for (const r of regs) {
      const res = await sendLoggedEmail({
        to: r.email,
        type: "reminder",
        subject: "SGSU CET – Your Examination Is Scheduled for Today",
        text: `Dear ${r.fullName},\n\nThis is a reminder that your SGSU CET Examination is scheduled for today.\n\nExamination: ${e.title}\nApplication Number: ${r.applicationNumber}\nDate: ${dateLabel(s.date)}\nSlot: ${slotLabel(s)}\nReporting Time: 10 minutes before the start\nLogin ID: ${r.loginId}\nStudent Login Portal: ${env.appUrl}/login\nExamination link: the link in your registration email (or Dashboard → Open Examination Link).\n\nPlease log in at least 10 minutes before the scheduled time and complete your camera, microphone and device checks.\n\nRegards,\nGeeks of Gurukul × Scope Global Skills University`,
        registrationId: r._id,
        studentId: r.studentId,
        examId: r.examId,
        slotId: s._id,
        dedupeKey: `reminder:${r._id}${r.reschedules?.length ? `:r${r.reschedules.length}` : ""}`,
        html: emailHtml({
          appUrl: env.appUrl,
          heading: "Your Examination Is Today",
          greeting: `Dear ${r.fullName},`,
          intro: "This is a reminder that your SGSU CET Examination is scheduled for today.",
          blocks: [
            { kind: "highlight", title: "Today's examination", rows: [["Slot", `${dateLabel(s.date)} · ${slotLabel(s)}`], ["Login ID", r.loginId ?? ""]], note: "Log in at least 10 minutes before the start and complete the camera and microphone checks." },
            { kind: "rows", title: "Details", rows: [["Examination", e.title], ["Application Number", r.applicationNumber]] },
            { kind: "button", label: "Open Student Login", href: `${env.appUrl}/login` },
          ],
        }),
      });
      if (res.status === "sent" || res.status === "failed") sent++;
    }
  }
  return { processed: sent };
}

/* ------------------------------------------------------------------ */
/*  Personalised examination link                                      */
/* ------------------------------------------------------------------ */

async function regByEntryToken(token: string) {
  if (!token || token.length < 20) return null;
  return CetRegistration.findOne({ entryTokenHash: hashToken(token), status: "confirmed" }).lean();
}

/** Landing page data. Before sign-in it shows only the schedule – never personal details or questions. */
export async function entryPage(token: string, viewerId: string | null, now = new Date()) {
  const reg = await regByEntryToken(token);
  if (!reg) return null;
  const [e, slot, exam] = await Promise.all([EntranceExam.findById(reg.entranceExamId).select("title").lean(), ExaminationSlot.findById(reg.slotId).lean(), Exam.findById(reg.examId).select("shareToken durationMinutes").lean()]);
  if (!slot || !exam) return null;
  const attempt = reg.studentId ? await Attempt.findOne({ examId: reg.examId, studentId: reg.studentId, isCurrent: true }).select("status").lean() : null;
  const completed = !!attempt && (FINAL_ATTEMPT_STATUSES as string[]).includes(attempt.status);
  const owner = !!viewerId && String(reg.studentId) === viewerId;
  return {
    examination: e?.title ?? "",
    date: dateLabel(slot.date),
    slot: slotLabel(slot),
    startAt: slot.startAt,
    endAt: slot.endAt,
    reportingAt: new Date(new Date(slot.startAt).getTime() - REPORTING_MINUTES * 60_000),
    durationMinutes: exam.durationMinutes,
    status: entryStatus(slot.startAt, slot.endAt, now, completed),
    serverNow: now,
    signedIn: owner,
    wrongAccount: !!viewerId && !owner,
    examPath: owner ? `/exam/${exam.shareToken}` : null,
    attemptInProgress: owner && attempt?.status === "in_progress",
  };
}

/** Name + Login ID + password check for the examination link. One generic error for every failure. */
export async function verifyEntryLogin(input: { token: string; fullName: string; loginId: string; password: string }, now = new Date()) {
  // 400, not 401: a failed check shows this message on the page instead of sending the browser to the sign-in page.
  const generic = new AppError("BAD_REQUEST", "Unable to verify your examination credentials. Please check your details and try again.");
  const reg = await regByEntryToken(input.token);
  const { authenticate } = await import("./auth.service");
  let user;
  try {
    user = await authenticate(input.loginId, input.password);
  } catch {
    throw generic;
  }
  if (!reg || user.status !== "active") throw generic;
  // A different student's link (e.g. an older email): send this student to their own dashboard instead.
  if (String(reg.studentId) !== String(user._id)) {
    const own = await CetRegistration.exists({ studentId: user._id, status: "confirmed", paymentStatus: "successful" });
    if (!own) throw generic;
    return { user, status: "upcoming" as const, examPath: "/student", redirect: "/student", mustChangePassword: false };
  }
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  if (norm(reg.fullName) !== norm(input.fullName)) {
    // The password is already proven here, so the student can be told exactly what is wrong.
    throw new AppError("BAD_REQUEST", `Full name does not match your registration. Enter it exactly as registered: "${reg.fullName}".`);
  }
  if (reg.paymentStatus !== "successful") throw generic;
  const slot = await ExaminationSlot.findById(reg.slotId).lean();
  const exam = await Exam.findById(reg.examId).select("shareToken status").lean();
  if (!slot || !exam || exam.status === "archived") throw generic;
  const attempt = await Attempt.findOne({ examId: reg.examId, studentId: user._id, isCurrent: true }).select("status").lean();
  if (attempt && (FINAL_ATTEMPT_STATUSES as string[]).includes(attempt.status)) throw new AppError("CONFLICT", "You have already completed this examination.");
  const status = entryStatus(slot.startAt, slot.endAt, now);
  if (status === "expired") throw new AppError("EXAM_NOT_AVAILABLE", "Your examination slot has ended.");
  await audit(String(user._id), "cet.entry.login", "CetRegistration", String(reg._id), { status });
  return { user, status, examPath: `/exam/${exam.shareToken}`, redirect: null as string | null, mustChangePassword: false };
}

/* ------------------------------------------------------------------ */
/*  Student dashboard and admin tracking                               */
/* ------------------------------------------------------------------ */

export async function myApplications(studentId: string, now = new Date()) {
  const docsReady = (await documentsReady(studentId)).ready;
  const regs = await CetRegistration.find({ studentId, status: "confirmed" }).sort({ createdAt: -1 }).lean();
  const out = [];
  for (const r of regs) {
    const [e, slot, exam, attempt] = await Promise.all([
      EntranceExam.findById(r.entranceExamId).select("title resultNotice requireDocuments").lean(),
      ExaminationSlot.findById(r.slotId).lean(),
      Exam.findById(r.examId).select("shareToken durationMinutes settings.resultRelease settings.resultsReleased endDate status").lean(),
      Attempt.findOne({ examId: r.examId, studentId, isCurrent: true }).select("status").lean(),
    ]);
    const completed = !!attempt && (FINAL_ATTEMPT_STATUSES as string[]).includes(attempt.status);
    // Result: only once the exam's result release rule allows it.
    let result: { score: number; max: number; percentage: number } | null = null;
    if (completed && exam) {
      const { resultsVisible } = await import("./attempt.service");
      if (resultsVisible(exam as never, now)) {
        const { Result } = await import("@/models");
        const res = await Result.findOne({ attemptId: attempt!._id }).select("totalScore maxScore percentage").lean();
        if (res) result = { score: res.totalScore, max: res.maxScore, percentage: res.percentage };
      }
    }
    out.push({
      id: String(r._id),
      applicationNumber: r.applicationNumber,
      fullName: r.fullName,
      course: r.preferredCourseName,
      branch: r.preferredBranch,
      registrationStatus: r.status,
      paymentStatus: r.paymentStatus,
      examination: e?.title ?? "",
      category: CATEGORY_LABEL[r.examinationType],
      date: slot ? dateLabel(slot.date) : "",
      slot: slot ? slotLabel(slot) : "",
      durationMinutes: exam?.durationMinutes ?? 0,
      status: slot ? entryStatus(slot.startAt, slot.endAt, now, completed) : "upcoming",
      startAt: slot?.startAt ?? null,
      examPath: exam?.shareToken ? `/exam/${exam.shareToken}` : null,
      attemptId: attempt ? String(attempt._id) : null,
      completed,
      inProgress: attempt?.status === "in_progress",
      endAt: slot?.endAt ?? null,
      result,
      resultNotice: result ? (!e?.resultNotice || e.resultNotice === "Your personal interview will come in soon." ? "Your personal interview will commence soon." : e.resultNotice) : null,
      requireDocuments: e?.requireDocuments !== false,
      documentsReady: docsReady,
    });
  }
  return out;
}

export interface RegistrationFilters {
  /** registered = not paid yet; paid = payment successful (incl. slot-confirmation exceptions). */
  view?: string;
  entranceExamId?: string;
  category?: string;
  courseId?: string;
  branch?: string;
  date?: string;
  slotId?: string;
  payment?: string;
  credentials?: string;
  search?: string;
}

export async function listRegistrations(f: RegistrationFilters) {
  const q: Record<string, unknown> = {};
  if (f.view === "registered") Object.assign(q, { paymentStatus: { $ne: "successful" }, status: { $in: ["registered", "payment_pending", "payment_failed"] } });
  if (f.view === "paid") q.paymentStatus = "successful";
  if (f.entranceExamId && Types.ObjectId.isValid(f.entranceExamId)) q.entranceExamId = new Types.ObjectId(f.entranceExamId);
  if (f.category) q.examinationType = f.category;
  if (f.courseId && Types.ObjectId.isValid(f.courseId)) q.preferredCourseId = new Types.ObjectId(f.courseId);
  if (f.branch) q.preferredBranch = f.branch;
  if (f.slotId && Types.ObjectId.isValid(f.slotId)) q.slotId = new Types.ObjectId(f.slotId);
  if (f.payment === "pending") q.paymentStatus = { $in: ["pending", "failed", "cancelled"] };
  if (f.payment === "successful") q.paymentStatus = "successful";
  if (f.search) {
    const rx = new RegExp(f.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    q.$or = [{ fullName: rx }, { email: rx }, { applicationNumber: rx }, { loginId: rx }, { mobile: rx }];
  }
  let regs = await CetRegistration.find(q).sort({ createdAt: -1 }).limit(2000).lean();
  const slotIds = [...new Set(regs.map((r) => r.slotId).filter(Boolean).map(String))];
  const slots = await ExaminationSlot.find({ _id: { $in: slotIds } }).lean();
  const slotById = new Map(slots.map((s) => [String(s._id), s]));
  if (f.date) regs = regs.filter((r) => slotById.get(String(r.slotId))?.date === f.date);
  const exams = await EntranceExam.find({ _id: { $in: [...new Set(regs.map((r) => r.entranceExamId).filter(Boolean).map(String))] } }).select("title fee").lean();
  const examById = new Map(exams.map((x) => [String(x._id), x.title]));
  const feeByExam = new Map(exams.map((x) => [String(x._id), x.fee]));
  const payments = await CetPayment.find({ registrationId: { $in: regs.map((r) => r._id) }, status: "success" }).sort({ createdAt: -1 }).select("registrationId amount originalAmount discountPercent discountAmount couponCode provider reference verifiedAt isTest").lean();
  const payByReg = new Map<string, (typeof payments)[number]>();
  for (const pm of payments) if (!payByReg.has(String(pm.registrationId))) payByReg.set(String(pm.registrationId), pm);
  const emails = await EmailNotification.find({ registrationId: { $in: regs.map((r) => r._id) } }).sort({ createdAt: 1 }).lean();
  const users = await User.find({ _id: { $in: regs.map((r) => r.studentId).filter(Boolean) } }).select("lastLoginAt credentialsIssuedAt passwordResetRequired status").lean();
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const attempts = await Attempt.find({ isCurrent: true, examId: { $in: regs.map((r) => r.examId) }, studentId: { $in: regs.map((r) => r.studentId).filter(Boolean) } }).select("examId studentId status startedAt submittedAt warningCount").lean();
  const attemptKey = new Map(attempts.map((a) => [`${a.examId}:${a.studentId}`, a]));
  // Live photograph + Aadhaar card (current files) for the list and the Excel export.
  const docs = await StudentDocument.find({ studentId: { $in: regs.map((r) => r.studentId).filter(Boolean) }, replaced: false }).select("studentId kind status").sort({ createdAt: -1 }).lean();
  const docOf = new Map<string, { id: string; status: string }>();
  for (const d of docs) {
    const k = `${d.studentId}:${d.kind}`;
    if (!docOf.has(k)) docOf.set(k, { id: String(d._id), status: d.status });
  }
  let rows = regs.map((r) => {
    const s = slotById.get(String(r.slotId));
    const mails = emails.filter((m) => String(m.registrationId) === String(r._id));
    const cred = [...mails].reverse().find((m) => m.type === "credentials");
    const u = r.studentId ? userById.get(String(r.studentId)) : null;
    const a = r.studentId && r.examId ? attemptKey.get(`${r.examId}:${r.studentId}`) : null;
    const pm = payByReg.get(String(r._id));
    const examFee = r.entranceExamId ? feeByExam.get(String(r.entranceExamId)) : undefined;
    const fee = pm ? { originalAmount: pm.originalAmount ?? pm.amount, discountPercent: pm.discountPercent ?? 0, discountAmount: pm.discountAmount ?? 0, finalAmount: pm.amount, couponCode: pm.couponCode ?? null } : examFee !== undefined ? regFee(examFee, r, r.entranceExamId) : null;
    return {
      id: String(r._id),
      applicationNumber: r.applicationNumber,
      fullName: r.fullName,
      email: r.email,
      mobile: r.mobile,
      qualification: r.qualification,
      qualificationLabel: QUAL_LABEL[r.qualification] ?? r.qualification,
      course: r.preferredCourseName,
      branch: r.preferredBranch,
      category: CATEGORY_LABEL[r.examinationType],
      examination: examById.get(String(r.entranceExamId)) ?? "",
      date: s?.date ?? "",
      slot: s ? slotLabel(s) : "",
      slotId: r.slotId ? String(r.slotId) : "",
      registrationStatus: r.status,
      bookingStatus: r.status === "confirmed" ? "Slot confirmed" : r.status === "paid_slot_pending" ? "Slot confirmation pending" : r.status === "payment_pending" && r.seatHeld ? "Slot reserved" : "Not booked",
      discountPercent: r.discountPercent ?? 0,
      couponCode: fee?.couponCode ?? r.couponCode ?? null,
      livePhoto: r.studentId ? (docOf.get(`${r.studentId}:photo`) ?? null) : null,
      aadhaar: r.studentId ? (docOf.get(`${r.studentId}:identity`) ?? null) : null,
      fee,
      paidAmount: pm ? pm.amount : null,
      paymentRef: pm ? pm.reference : null,
      paidAt: pm?.verifiedAt ?? null,
      courseChanges: (r.courseChanges ?? []).length,
      payment: r.paymentStatus,
      account: u ? (u.status === "active" ? "Active" : "Disabled") : "Inactive",
      loginId: r.loginId ?? null,
      credentialsIssued: !!u?.credentialsIssuedAt,
      credentialsEmail: cred ? cred.status : "not_sent",
      firstLoginAt: u?.lastLoginAt ?? null,
      passwordChanged: u ? !u.passwordResetRequired : false,
      examStatus: a ? a.status : r.status === "confirmed" ? "scheduled" : r.status === "paid_slot_pending" ? "slot_pending" : "not_booked",
      startedAt: a?.startedAt ?? null,
      submittedAt: a?.submittedAt ?? null,
      warnings: a?.warningCount ?? 0,
      admitCard: !!r.admitCardGeneratedAt,
      reschedules: (r.reschedules ?? []).length,
      emails: mails.map((m) => ({ type: m.type, status: m.status, subject: m.subject, at: m.sentAt ?? m.createdAt, failureReason: m.failureReason ?? null })),
      createdAt: r.createdAt,
    };
  });
  if (f.credentials === "sent") rows = rows.filter((r) => r.credentialsEmail === "sent");
  if (f.credentials === "not_sent") rows = rows.filter((r) => r.credentialsEmail !== "sent");
  return rows;
}


/* ------------------------------------------------------------------ */
/*  Admin dashboard: entrance examination charts                       */
/* ------------------------------------------------------------------ */

export async function cetDashboardSummary(now = new Date()) {
  const [entrances, slots, regs, attemptsSubmitted] = await Promise.all([
    EntranceExam.countDocuments({}),
    ExaminationSlot.find({ status: { $ne: "draft" } }).sort({ startAt: 1 }).lean(),
    CetRegistration.find({}).select("status paymentStatus examinationType preferredCourseName createdAt slotId").lean(),
    CetRegistration.find({ status: "confirmed" }).select("examId studentId").lean(),
  ]);
  const done = attemptsSubmitted.length
    ? await Attempt.countDocuments({ isCurrent: true, status: { $in: FINAL_ATTEMPT_STATUSES }, $or: attemptsSubmitted.map((r) => ({ examId: r.examId, studentId: r.studentId })) })
    : 0;
  const confirmed = regs.filter((r) => r.status === "confirmed");
  // Registrations per day (last 14 days, India time).
  const days = Array.from({ length: 14 }, (_, i) => new Date(now.getTime() - (13 - i) * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const dayOf = (d: Date) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const daily = days.map((d) => ({
    date: new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    registrations: regs.filter((r) => dayOf(r.createdAt as Date) === d).length,
    paid: confirmed.filter((r) => dayOf(r.createdAt as Date) === d).length,
  }));
  const courses = new Map<string, { course: string; technical: number; nonTechnical: number }>();
  for (const r of confirmed) {
    const c = courses.get(r.preferredCourseName) ?? { course: r.preferredCourseName, technical: 0, nonTechnical: 0 };
    if (r.examinationType === "technical") c.technical++;
    else c.nonTechnical++;
    courses.set(r.preferredCourseName, c);
  }
  const upcoming = slots.filter((s) => new Date(s.endAt) > now).slice(0, 8);
  return {
    totals: {
      entrances,
      registrations: regs.length,
      paid: confirmed.length,
      pending: regs.filter((r) => r.status === "payment_pending" || r.status === "registered").length,
      failed: regs.filter((r) => r.status === "payment_failed").length,
      technical: confirmed.filter((r) => r.examinationType === "technical").length,
      nonTechnical: confirmed.filter((r) => r.examinationType !== "technical").length,
      slots: slots.length,
      upcomingSlots: slots.filter((s) => new Date(s.endAt) > now).length,
      submitted: done,
    },
    daily,
    byCourse: [...courses.values()].sort((a, b) => b.technical + b.nonTechnical - (a.technical + a.nonTechnical)).slice(0, 8),
    bySlot: upcoming.map((s) => ({ slot: `${new Date(`${s.date}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ${time12(s.start)}`, booked: s.confirmedBookings, available: s.capacity == null ? 0 : Math.max(0, s.capacity - s.confirmedBookings - s.reservedSeats) })),
  };
}

/* ------------------------------------------------------------------ */
/*  Academic Management → Students: CET details                        */
/* ------------------------------------------------------------------ */

function examStatusLabel(status: string | null | undefined) {
  if (!status) return "Not attempted";
  if (status === "in_progress") return "In progress";
  if ((FINAL_ATTEMPT_STATUSES as string[]).includes(status)) return status === "terminated" ? "Given (terminated)" : "Given";
  return status;
}

/** Short CET summary per student for the Students list: slot and whether the exam was given. */
export async function cetSummaryForStudents(studentIds: string[]) {
  const regs = await CetRegistration.find({ studentId: { $in: studentIds }, status: "confirmed" }).sort({ createdAt: -1 }).select("studentId slotId examId applicationNumber").lean();
  const slots = await ExaminationSlot.find({ _id: { $in: regs.map((r) => r.slotId) } }).lean();
  const attempts = await Attempt.find({ isCurrent: true, $or: regs.length ? regs.map((r) => ({ examId: r.examId, studentId: r.studentId })) : [{ _id: null }] }).select("examId studentId status").lean();
  const out: Record<string, { applicationNumber: string; date: string; slot: string; examStatus: string }> = {};
  for (const r of regs) {
    const k = String(r.studentId);
    if (out[k]) continue;
    const s = slots.find((x) => String(x._id) === String(r.slotId));
    const a = attempts.find((x) => String(x.examId) === String(r.examId) && String(x.studentId) === k);
    out[k] = { applicationNumber: r.applicationNumber, date: s ? dateLabel(s.date) : "", slot: s ? slotLabel(s) : "", examStatus: examStatusLabel(a?.status) };
  }
  return out;
}

/** Everything the student filled in at CET registration, plus booking, payment, login and exam status. */
export async function studentCetDetails(studentId: string) {
  if (!Types.ObjectId.isValid(studentId)) throw notFound("Student");
  const regs = await CetRegistration.find({ studentId }).sort({ createdAt: -1 }).lean();
  // Live photograph + Aadhaar card kept with the student's record (the files stay encrypted; admins open them via /api/documents/:id).
  const docs = (await StudentDocument.find({ studentId, replaced: false }).sort({ createdAt: -1 }).lean()).map((d) => ({ id: String(d._id), kind: d.kind, documentType: d.documentType, status: d.status, remarks: d.remarks, uploadedAt: d.createdAt, mimeType: d.mimeType }));
  const out = [];
  for (const r of regs) {
    const [e, slot, attempt, pay, user] = await Promise.all([
      EntranceExam.findById(r.entranceExamId).select("title").lean(),
      ExaminationSlot.findById(r.slotId).lean(),
      Attempt.findOne({ examId: r.examId, studentId, isCurrent: true }).select("status startedAt submittedAt warningCount").lean(),
      CetPayment.findOne({ registrationId: r._id, status: "success" }).select("reference amount isTest verifiedAt").lean(),
      User.findById(studentId).select("lastLoginAt passwordResetRequired").lean(),
    ]);
    const result = attempt ? await (await import("@/models")).Result.findOne({ attemptId: attempt._id }).select("totalScore maxScore percentage").lean() : null;
    const ac = (r.academic ?? {}) as Record<string, string>;
    out.push({
      id: String(r._id),
      applicationNumber: r.applicationNumber,
      personal: { fullName: r.fullName, fatherName: r.fatherName, motherName: r.motherName, dateOfBirth: r.dateOfBirth, gender: r.gender, email: r.email, mobile: r.mobile, guardianMobile: r.guardianMobile },
      address: r.address,
      academic: { qualification: r.qualification, ...ac },
      course: r.preferredCourseName,
      branch: r.preferredBranch,
      category: CATEGORY_LABEL[r.examinationType],
      examination: e?.title ?? "",
      date: slot ? dateLabel(slot.date) : "",
      slot: slot ? slotLabel(slot) : "",
      registrationStatus: r.status,
      payment: { status: r.paymentStatus, reference: pay?.reference ?? null, amount: pay?.amount ?? null, test: pay?.isTest ?? null, at: pay?.verifiedAt ?? null },
      loginId: r.loginId,
      lastLoginAt: user?.lastLoginAt ?? null,
      passwordChanged: user ? !user.passwordResetRequired : false,
      exam: { status: examStatusLabel(attempt?.status), startedAt: attempt?.startedAt ?? null, submittedAt: attempt?.submittedAt ?? null, warnings: attempt?.warningCount ?? 0, attemptId: attempt ? String(attempt._id) : null },
      result: result ? { score: result.totalScore, max: result.maxScore, percentage: result.percentage } : null,
      registeredAt: r.createdAt,
      documents: docs,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  Score email as soon as the result is visible on the portal          */
/* ------------------------------------------------------------------ */

/**
 * For every slot of the last 7 days whose result is visible on the portal (by default: once the slot has ended):
 * finish attempts that are still open, then email each student who appeared their score (score and percentage
 * only, never the answers). One email per registration (dedupe key). Safe to call often.
 */
/** One score email per registration (and again after each reschedule). */
const resultKey = (r: { _id: unknown; reschedules?: unknown[] | null }) => `result:${r._id}${r.reschedules?.length ? `:r${r.reschedules.length}` : ""}`;

export async function sendDueResultEmails(now = new Date()) {
  // Older slot papers released the score only after the slot; entrance scores are now shown at once.
  await Exam.updateMany({ "entrance.role": "slot", "settings.resultRelease": { $ne: "immediate" } }, { $set: { "settings.resultRelease": "immediate" } });
  const candidates = await ExaminationSlot.find({ status: { $ne: "draft" }, examId: { $ne: null }, startAt: { $lte: now }, endAt: { $gte: new Date(now.getTime() - 7 * 86_400_000) } }).lean();
  const { finalizeOverdueAttempts, resultsVisible } = await import("./attempt.service");
  const slotExams = await Exam.find({ _id: { $in: candidates.map((c) => c.examId) } }).select("settings.resultRelease settings.resultsReleased endDate status").lean();
  const visible = new Set(slotExams.filter((x) => resultsVisible(x as never, now)).map((x) => String(x._id)));
  const slots = candidates.filter((c) => visible.has(String(c.examId)));
  let sent = 0;
  const { Result } = await import("@/models");
  for (const s of slots) {
    await finalizeOverdueAttempts(String(s.examId), 1000);
    const regs = await CetRegistration.find({ slotId: s._id, status: "confirmed", studentId: { $ne: null } }).lean();
    if (!regs.length) continue;
    const pending = await EmailNotification.find({ dedupeKey: { $in: regs.map(resultKey) } }).select("dedupeKey").lean();
    const done = new Set(pending.map((p) => p.dedupeKey));
    const e = await EntranceExam.findById(s.entranceExamId).select("title").lean();
    for (const r of regs) {
      if (done.has(resultKey(r))) continue;
      const attempt = await Attempt.findOne({ examId: r.examId, studentId: r.studentId, isCurrent: true, status: { $in: FINAL_ATTEMPT_STATUSES } }).select("_id").lean();
      if (!attempt) continue; // absent or still being evaluated: nothing to send yet
      const res = await Result.findOne({ attemptId: attempt._id }).select("totalScore maxScore percentage").lean();
      if (!res) continue;
      const out = await sendLoggedEmail({
        to: r.email,
        type: "result",
        subject: "SGSU CET – Your Examination Score",
        text: `Dear ${r.fullName},\n\nThank you for appearing in the SGSU CET Examination.\n\nExamination: ${e?.title ?? ""}\nApplication Number: ${r.applicationNumber}\nDate: ${dateLabel(s.date)}\nSlot: ${slotLabel(s)}\n\nYOUR SCORE: ${res.totalScore} / ${res.maxScore} (${res.percentage.toFixed(1)}%)\n\nYou can also see your score after signing in at ${env.appUrl}/login.\n\nRegards,\nGeeks of Gurukul × Scope Global Skills University`,
        registrationId: r._id,
        studentId: r.studentId,
        examId: r.examId,
        slotId: s._id,
        dedupeKey: resultKey(r),
        html: emailHtml({
          appUrl: env.appUrl,
          heading: "Your Examination Score",
          greeting: `Dear ${r.fullName},`,
          intro: "Thank you for appearing in the SGSU CET Examination. Here is your score.",
          blocks: [
            { kind: "highlight", title: "Your score", rows: [["Score", `${res.totalScore} / ${res.maxScore}`], ["Percentage", `${res.percentage.toFixed(1)}%`]] },
            { kind: "rows", title: "Examination", rows: [["Examination", e?.title ?? ""], ["Application Number", r.applicationNumber], ["Date", dateLabel(s.date)], ["Slot", slotLabel(s)]] },
            { kind: "button", label: "Sign in to the portal", href: `${env.appUrl}/login` },
          ],
        }),
      });
      if (out.status !== "duplicate") sent++;
    }
  }
  return { resultEmails: sent };
}

let resultRun: Promise<unknown> | null = null;
/** Opportunistic trigger (page visits, exam submission) in addition to the scheduled job; never runs twice at once. */
export function triggerResultEmails() {
  if (!resultRun) resultRun = sendDueResultEmails().catch((err) => console.error("[cet-result-emails]", err)).finally(() => (resultRun = null));
  return resultRun;
}

/* ------------------------------------------------------------------ */
/*  Entrance ranking: overall (all slots together) and slot-wise        */
/* ------------------------------------------------------------------ */

/**
 * Every slot paper has the same marks, so one overall ranking across all slots is fair. Competition ranking
 * (1, 2, 2, 4): higher score first, then earlier submission. Each row also carries its rank within its slot.
 */
export async function entranceRanking(entranceId: string, f: { slotId?: string; search?: string } = {}) {
  if (!Types.ObjectId.isValid(entranceId)) throw notFound("Entrance examination");
  const e = await EntranceExam.findById(entranceId).select("title").lean();
  if (!e) throw notFound("Entrance examination");
  const slots = await ExaminationSlot.find({ entranceExamId: e._id, examId: { $ne: null } }).sort({ startAt: 1 }).lean();
  const slotByExam = new Map(slots.map((s) => [String(s.examId), s]));
  const { Result } = await import("@/models");
  const rows = await Result.aggregate<{ attemptId: Types.ObjectId; examId: Types.ObjectId; studentId: Types.ObjectId; totalScore: number; maxScore: number; percentage: number; passed: boolean; submittedAt: Date | null }>([
    { $match: { examId: { $in: slots.map((s) => s.examId) }, superseded: false } },
    { $lookup: { from: "attempts", localField: "attemptId", foreignField: "_id", as: "a", pipeline: [{ $project: { submittedAt: 1 } }] } },
    { $set: { submittedAt: { $first: "$a.submittedAt" } } },
    { $sort: { totalScore: -1, submittedAt: 1, _id: 1 } },
    { $project: { attemptId: 1, examId: 1, studentId: 1, totalScore: 1, maxScore: 1, percentage: 1, passed: 1, submittedAt: 1 } },
  ]);
  const rankOf = <T extends { totalScore: number }>(list: T[]) => {
    let rank = 0;
    let prev: number | null = null;
    return list.map((r, i) => {
      if (prev === null || r.totalScore !== prev) rank = i + 1;
      prev = r.totalScore;
      return rank;
    });
  };
  const overall = rankOf(rows);
  const slotRank = new Map<string, number>();
  for (const s of slots) {
    const inSlot = rows.filter((r) => String(r.examId) === String(s.examId));
    rankOf(inSlot).forEach((rk, i) => slotRank.set(String(inSlot[i].attemptId), rk));
  }
  const regs = await CetRegistration.find({ entranceExamId: e._id, status: "confirmed" }).select("studentId examId fullName applicationNumber preferredCourseName preferredBranch email").lean();
  const regKey = new Map(regs.map((r) => [`${r.examId}:${r.studentId}`, r]));
  let out = rows.map((r, i) => {
    const s = slotByExam.get(String(r.examId));
    const reg = regKey.get(`${r.examId}:${r.studentId}`);
    return {
      overallRank: overall[i],
      slotRank: slotRank.get(String(r.attemptId)) ?? 0,
      attemptId: String(r.attemptId),
      name: reg?.fullName ?? "—",
      email: reg?.email ?? "",
      applicationNumber: reg?.applicationNumber ?? "",
      course: reg?.preferredCourseName ?? "",
      branch: reg?.preferredBranch ?? "",
      slotId: s ? String(s._id) : "",
      slot: s ? `${dateLabel(s.date)} · ${slotLabel(s)}` : "",
      score: r.totalScore,
      maxScore: r.maxScore,
      percentage: Math.round(r.percentage * 10) / 10,
      passed: !!r.passed,
      submittedAt: r.submittedAt,
    };
  });
  if (f.slotId) out = out.filter((r) => r.slotId === f.slotId).sort((a, b) => a.slotRank - b.slotRank);
  if (f.search) {
    const q = f.search.toLowerCase();
    out = out.filter((r) => [r.name, r.email, r.applicationNumber].some((v) => v.toLowerCase().includes(q)));
  }
  return { title: e.title, slots: slots.map((s) => ({ id: String(s._id), label: `${dateLabel(s.date)} · ${slotLabel(s)}` })), rows: out, total: rows.length };
}

/**
 * Permanently deletes an entrance examination with everything made for it: the setup paper, every slot paper,
 * slots, registrations, payments, email log, attempts and results. Student accounts created only for this
 * examination are removed too, so the same email can register again. Used to clean up test examinations.
 */
export async function deleteEntrance(id: string, adminId: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Entrance examination");
  const e = await EntranceExam.findById(id).lean();
  if (!e) throw notFound("Entrance examination");
  const slots = await ExaminationSlot.find({ entranceExamId: e._id }).select("examId").lean();
  const slotExamIds = (await Exam.find({ "entrance.entranceExamId": e._id }).select("_id").lean()).map((x) => x._id);
  const examIds = [e.baseExamId, ...slotExamIds, ...slots.map((s) => s.examId).filter(Boolean)] as Types.ObjectId[];
  const regs = await CetRegistration.find({ entranceExamId: e._id }).select("studentId").lean();
  const regIds = regs.map((r) => r._id);
  const studentIds = [...new Set(regs.map((r) => r.studentId).filter(Boolean).map(String))];

  await Promise.all([
    Result.deleteMany({ examId: { $in: examIds } }),
    IntegrityEvent.deleteMany({ examId: { $in: examIds } }),
    Attempt.deleteMany({ examId: { $in: examIds } }),
    ExamQuestion.deleteMany({ examId: { $in: examIds } }),
    ExamRegistration.deleteMany({ examId: { $in: examIds } }),
    Accommodation.deleteMany({ examId: { $in: examIds } }),
    CetPayment.deleteMany({ registrationId: { $in: regIds } }),
    EmailNotification.deleteMany({ $or: [{ registrationId: { $in: regIds } }, { examId: { $in: examIds } }] }),
  ]);
  await CetRegistration.deleteMany({ _id: { $in: regIds } });
  await ExaminationSlot.deleteMany({ entranceExamId: e._id });
  await Exam.deleteMany({ _id: { $in: examIds } });
  await EntranceExam.deleteOne({ _id: e._id });

  // Remove student accounts that existed only for this examination (no other CET registration or attempt).
  let removedStudents = 0;
  for (const sid of studentIds) {
    const other = (await CetRegistration.exists({ studentId: sid })) || (await Attempt.exists({ studentId: sid }));
    if (other) continue;
    const r = await User.deleteOne({ _id: sid, role: "STUDENT" });
    if (r.deletedCount) {
      removedStudents++;
      await Session.deleteMany({ userId: sid });
    }
  }
  await audit(adminId, "entrance.delete", "EntranceExam", id, { title: e.title, registrations: regIds.length, removedStudents });
  return { registrations: regIds.length, papers: examIds.length, removedStudents };
}

/* ------------------------------------------------------------------ */
/*  Reschedule (admin): move a student to a later slot                 */
/* ------------------------------------------------------------------ */

/** Later slots of the same entrance examination the student can be moved to (not started, paper ready, seat free). */
export async function rescheduleOptions(registrationId: string, now = new Date()) {
  if (!Types.ObjectId.isValid(registrationId)) throw notFound("Registration");
  const reg = await CetRegistration.findById(registrationId).lean();
  if (!reg) throw notFound("Registration");
  const slots = await ExaminationSlot.find({ entranceExamId: reg.entranceExamId, ...(reg.status === "confirmed" ? { _id: { $ne: reg.slotId } } : {}), startAt: { $gt: now }, examId: { $ne: null } }).sort({ startAt: 1 }).lean();
  const exams = await Exam.find({ _id: { $in: slots.map((s) => s.examId) } }).select("status").lean();
  const published = new Set(exams.filter((x) => x.status === "published").map((x) => String(x._id)));
  return {
    slots: slots.map((s) => {
      const available = s.capacity == null ? null : Math.max(0, s.capacity - s.reservedSeats - s.confirmedBookings);
      return { id: String(s._id), date: s.date, dateLabel: dateLabel(s.date), label: slotLabel(s), available, ready: published.has(String(s.examId)) && available !== 0 };
    }),
  };
}

/**
 * Moves a confirmed student to another (not yet started) slot of the same entrance examination – used when an
 * attempt ended because of a technical problem. The old attempt and score are kept for audit but no longer count
 * (they leave the ranking); the student gets the new slot's paper, a new examination link (password unchanged)
 * and an email. Seats are moved atomically.
 */
export async function rescheduleRegistration(registrationId: string, input: { slotId: string; reason?: string }, adminId: string, now = new Date()) {
  if (!Types.ObjectId.isValid(registrationId)) throw notFound("Registration");
  if (!Types.ObjectId.isValid(input.slotId)) throw badRequest("Choose a slot.");
  const reg = await CetRegistration.findById(registrationId);
  if (!reg) throw notFound("Registration");
  if (!["confirmed", "paid_slot_pending"].includes(reg.status) || reg.paymentStatus !== "successful") throw badRequest("Only paid registrations can be rescheduled.");
  if (reg.status === "confirmed" && String(reg.slotId) === input.slotId) throw badRequest("The student is already booked in this slot.");
  const target = await ExaminationSlot.findById(input.slotId).lean();
  if (!target || String(target.entranceExamId) !== String(reg.entranceExamId)) throw badRequest("Choose a slot of the same entrance examination.");
  if (new Date(target.startAt) <= now) throw badRequest("That slot has already started. Choose a later slot.");
  const paper = target.examId ? await Exam.findById(target.examId).select("status").lean() : null;
  if (!paper || paper.status !== "published") throw badRequest("The question paper of that slot is not published yet. Generate and publish it first.");
  const fromAttempt = await Attempt.findOne({ examId: reg.examId, studentId: reg.studentId, isCurrent: true }).select("status").lean();
  if (fromAttempt?.status === "in_progress") throw new AppError("CONFLICT", "The student is writing the examination right now. Reschedule after the attempt ends.");

  // Take a seat in the new slot first (atomic capacity check), then free the old one.
  const took = await ExaminationSlot.findOneAndUpdate(
    { _id: target._id, $or: [{ capacity: null }, { $expr: { $lt: [{ $add: ["$reservedSeats", "$confirmedBookings"] }, "$capacity"] } }] },
    { $inc: { confirmedBookings: 1 } },
  );
  if (!took) throw new AppError("CONFLICT", "That slot is full. Choose another slot.");
  // Paid but the slot was never confirmed: this confirms the booking (no earlier seat to free).
  if (reg.status === "paid_slot_pending") {
    const entryToken = generateToken();
    reg.slotId = target._id;
    reg.examId = target.examId!;
    reg.status = "confirmed";
    reg.confirmedAt = now;
    reg.entryTokenHash = hashToken(entryToken);
    reg.entryLinkCreatedAt = now;
    reg.admitCardGeneratedAt = now;
    await reg.save();
    const pm = await CetPayment.findOne({ registrationId: reg._id, status: "success" }).sort({ createdAt: -1 }).lean();
    const mail = await bookingConfirmedEmail(reg, entryToken, { amount: pm?.amount ?? 0, reference: pm?.reference ?? "", provider: pm?.provider ?? "razorpay" });
    await audit(adminId, "cet.registration.slot_confirmed", "CetRegistration", registrationId, { toSlotId: String(target._id), emailStatus: mail.status });
    return { slot: `${dateLabel(target.date)} · ${slotLabel(target)}`, emailStatus: mail.status, failureReason: mail.failureReason ?? null };
  }
  await ExaminationSlot.updateOne({ _id: reg.slotId, confirmedBookings: { $gt: 0 } }, { $inc: { confirmedBookings: -1 } });

  const fromSlotId = reg.slotId;
  const fromExamId = reg.examId;
  // The old score stays on record but leaves the ranking and reports.
  const { Result } = await import("@/models");
  await Result.updateMany({ examId: fromExamId, studentId: reg.studentId }, { $set: { superseded: true } });

  const entryToken = generateToken();
  reg.reschedules.push({ fromSlotId, toSlotId: target._id, fromExamId, reason: (input.reason ?? "").slice(0, 300), by: new Types.ObjectId(adminId), at: now });
  reg.slotId = target._id;
  reg.examId = target.examId!;
  reg.entryTokenHash = hashToken(entryToken);
  reg.entryLinkCreatedAt = now;
  reg.admitCardGeneratedAt = now;
  await reg.save();

  const [e, from] = await Promise.all([EntranceExam.findById(reg.entranceExamId).select("title").lean(), ExaminationSlot.findById(fromSlotId).lean()]);
  const reporting = time12(new Date(new Date(target.startAt).getTime() - REPORTING_MINUTES * 60_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  const mail = await sendLoggedEmail({
    to: reg.email,
    type: "reschedule",
    subject: "SGSU CET – Your Examination Has Been Rescheduled",
    text: `Dear ${reg.fullName},\n\nYour SGSU CET examination has been rescheduled by the CET Entrance Cell.\n\nExamination: ${e?.title ?? ""}\nApplication Number: ${reg.applicationNumber}\nNew Date: ${dateLabel(target.date)}\nNew Slot: ${slotLabel(target)}\nReporting Time: ${reporting}\nLogin ID: ${reg.loginId ?? ""}\nPassword: unchanged (from your registration email)\n\nYour new examination link:\n${entryLink(entryToken)}\nEarlier links no longer work.\n\nRegards,\nGeeks of Gurukul × Scope Global Skills University`,
    html: emailHtml({
      appUrl: env.appUrl,
      heading: "Examination Rescheduled",
      greeting: `Dear ${reg.fullName},`,
      intro: "Your SGSU CET examination has been rescheduled by the CET Entrance Cell.",
      blocks: [
        { kind: "highlight", title: "Your new examination slot", rows: [["Date", dateLabel(target.date)], ["Slot", slotLabel(target)], ["Reporting Time", reporting], ["Login ID", reg.loginId ?? ""]], note: "Your password is unchanged (from your registration email)." },
        { kind: "button", label: "Open Your New Examination Link", href: entryLink(entryToken), note: "Earlier links no longer work." },
        { kind: "rows", title: "Details", rows: [["Examination", e?.title ?? ""], ["Application Number", reg.applicationNumber], ["Earlier slot", from ? `${dateLabel(from.date)} · ${slotLabel(from)}` : "—"]] },
        { kind: "list", title: "Important", items: ["Log in at least 10 minutes before your slot and keep your camera and microphone ready."] },
      ],
    }),
    sensitive: true,
    registrationId: reg._id,
    studentId: reg.studentId,
    examId: reg.examId,
    slotId: reg.slotId,
  });
  await audit(adminId, "cet.registration.reschedule", "CetRegistration", registrationId, { fromSlotId: String(fromSlotId), toSlotId: String(target._id), reason: input.reason ?? "", emailStatus: mail.status });
  return { slot: `${dateLabel(target.date)} · ${slotLabel(target)}`, emailStatus: mail.status, failureReason: mail.failureReason ?? null };
}

/* ------------------------------------------------------------------ */
/*  Admin: discount, payment reminder, complete student details         */
/* ------------------------------------------------------------------ */

/** Admin-assigned discount on the examination fee (before payment only). */
export async function assignDiscount(registrationId: string, input: { percent: number; reason: string }, adminId: string) {
  if (!Types.ObjectId.isValid(registrationId)) throw notFound("Registration");
  const reg = await CetRegistration.findById(registrationId);
  if (!reg) throw notFound("Registration");
  if (reg.paymentStatus === "successful") throw conflict("This student has already paid. A discount can be given only before payment.");
  reg.discountPercent = Math.round(input.percent * 100) / 100;
  reg.discountReason = input.reason;
  reg.discountBy = new Types.ObjectId(adminId);
  await reg.save();
  await audit(adminId, "cet.registration.discount", "CetRegistration", registrationId, { percent: reg.discountPercent, reason: input.reason });
  return { discountPercent: reg.discountPercent };
}

/** Reminds a registered student to book a slot and pay. */
export async function sendPaymentReminder(registrationId: string, adminId: string) {
  if (!Types.ObjectId.isValid(registrationId)) throw notFound("Registration");
  const reg = await CetRegistration.findById(registrationId).lean();
  if (!reg) throw notFound("Registration");
  if (reg.paymentStatus === "successful") throw conflict("This student has already paid.");
  const loginUrl = `${env.appUrl}/login`;
  const mail = await sendLoggedEmail({
    to: reg.email,
    type: "payment_reminder",
    subject: "SGSU CET – Complete Your Examination Booking",
    text: `Dear ${reg.fullName},\n\nYour SGSU CET registration (${reg.applicationNumber}) is complete, but your examination slot is not booked yet.\nLog in with your Login ID ${reg.loginId ?? ""}, select an examination date and slot, and complete the fee payment to confirm your booking.\n\nStudent Login: ${loginUrl}\n\nRegards,\nGeeks of Gurukul × Scope Global Skills University`,
    html: emailHtml({
      appUrl: env.appUrl,
      heading: "Complete Your Examination Booking",
      greeting: `Dear ${reg.fullName},`,
      intro: `Your SGSU CET registration (${reg.applicationNumber}) is complete, but your examination slot is not booked yet.`,
      blocks: [
        { kind: "highlight", title: "Your Login ID", rows: [["Login ID", reg.loginId ?? ""]], note: "Use the password from your registration email." },
        { kind: "button", label: "Log in and book your slot", href: loginUrl },
      ],
    }),
    registrationId: reg._id,
    studentId: reg.studentId,
  });
  await audit(adminId, "cet.registration.payment_reminder", "CetRegistration", registrationId, { emailStatus: mail.status });
  return { emailStatus: mail.status, failureReason: mail.failureReason };
}

/** Admin: every section of one student's CET record (all from MongoDB, never a password). */
export async function registrationDetails(registrationId: string) {
  if (!Types.ObjectId.isValid(registrationId)) throw notFound("Registration");
  const r = await CetRegistration.findById(registrationId).lean();
  if (!r) throw notFound("Registration");
  const [e, slot, user, payments, mails, docs] = await Promise.all([
    r.entranceExamId ? EntranceExam.findById(r.entranceExamId).select("title fee category").lean() : null,
    r.slotId ? ExaminationSlot.findById(r.slotId).lean() : null,
    r.studentId ? User.findById(r.studentId).select("loginId status credentialsIssuedAt lastLoginAt").lean() : null,
    CetPayment.find({ registrationId: r._id }).sort({ createdAt: -1 }).lean(),
    EmailNotification.find({ registrationId: r._id }).sort({ createdAt: 1 }).lean(),
    r.studentId ? StudentDocument.find({ studentId: r.studentId, replaced: false }).sort({ createdAt: -1 }).lean() : [],
  ]);
  const attempt = r.examId && r.studentId ? await Attempt.findOne({ examId: r.examId, studentId: r.studentId, isCurrent: true }).select("status startedAt submittedAt warningCount finalizationReason").lean() : null;
  const result = attempt && (FINAL_ATTEMPT_STATUSES as string[]).includes(attempt.status) ? await Result.findOne({ attemptId: attempt._id }).select("totalScore maxScore percentage").lean() : null;
  const paid = payments.find((p) => p.status === "success");
  const fee = paid ? { originalAmount: paid.originalAmount ?? paid.amount, discountPercent: paid.discountPercent ?? 0, discountAmount: paid.discountAmount ?? 0, finalAmount: paid.amount, couponCode: paid.couponCode ?? null } : e ? regFee(e.fee, r, e._id) : null;
  const cred = [...mails].reverse().find((m) => m.type === "credentials");
  return {
    id: String(r._id),
    applicationNumber: r.applicationNumber,
    status: r.status,
    personal: { fullName: r.fullName, fatherName: r.fatherName, motherName: r.motherName, dateOfBirth: r.dateOfBirth, gender: r.gender, email: r.email, mobile: r.mobile, guardianMobile: r.guardianMobile, address: [r.address?.line, r.address?.city, r.address?.district, r.address?.state, r.address?.pin].filter(Boolean).join(", ") },
    academic: { qualification: QUAL_LABEL[r.qualification] ?? r.qualification, ...(r.academic as Record<string, string>), course: r.preferredCourseName, branch: r.preferredBranch, category: CATEGORY_LABEL[r.examinationType] },
    courseChanges: (r.courseChanges ?? []).map((c: { fromCourse: string; fromBranch: string; fromCategory: string; toCourse: string; toBranch: string; toCategory: string; by: string; at: Date }) => ({ from: `${c.fromCourse}${c.fromBranch ? ` – ${c.fromBranch}` : ""}`, fromCategory: CATEGORY_LABEL[c.fromCategory] ?? c.fromCategory, to: `${c.toCourse}${c.toBranch ? ` – ${c.toBranch}` : ""}`, toCategory: CATEGORY_LABEL[c.toCategory] ?? c.toCategory, by: c.by, at: c.at })),
    payment: {
      status: r.paymentStatus,
      discountPercent: r.discountPercent ?? 0,
      discountReason: r.discountReason ?? "",
      couponCode: r.couponCode ?? null,
      couponPercent: r.couponPercent ?? 0,
      fee,
      reference: paid?.reference ?? null,
      provider: paid?.provider ?? null,
      test: paid?.isTest ?? null,
      paidAt: paid?.verifiedAt ?? null,
      history: payments.map((p) => ({ status: p.status, amount: p.amount, provider: p.provider, reference: p.reference, at: p.verifiedAt ?? p.createdAt })),
    },
    examination: {
      examination: e?.title ?? "",
      category: CATEGORY_LABEL[r.examinationType],
      date: slot ? dateLabel(slot.date) : "",
      slot: slot ? slotLabel(slot) : "",
      bookingStatus: r.status === "confirmed" ? "Slot confirmed" : r.status === "paid_slot_pending" ? "Payment successful – slot confirmation pending" : r.status === "payment_pending" && r.seatHeld ? "Slot reserved (awaiting payment)" : "Not booked",
      linkStatus: r.entryTokenHash ? `Issued ${r.entryLinkCreatedAt ? new Date(r.entryLinkCreatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : ""}` : "Not issued",
      admitCard: !!r.admitCardGeneratedAt,
      reschedules: (r.reschedules ?? []).length,
    },
    login: { loginId: r.loginId ?? user?.loginId ?? null, account: user ? (user.status === "active" ? "Active" : "Disabled") : "Not created", credentialsIssuedAt: user?.credentialsIssuedAt ?? r.credentialsIssuedAt ?? null, credentialsEmail: cred?.status ?? "not_sent", lastLoginAt: user?.lastLoginAt ?? null },
    documents: docs.map((d) => ({ id: String(d._id), kind: d.kind, documentType: d.documentType, status: d.status, remarks: d.remarks, uploadedAt: d.createdAt, reviewedAt: d.reviewedAt, mimeType: d.mimeType, size: d.size })),
    activity: attempt ? { status: attempt.status, startedAt: attempt.startedAt, submittedAt: attempt.submittedAt ?? null, warnings: attempt.warningCount ?? 0, reason: attempt.finalizationReason ?? null, result: result ? { score: result.totalScore, max: result.maxScore, percentage: result.percentage } : null } : null,
    emails: mails.map((m) => ({ type: m.type, status: m.status, subject: m.subject, at: m.sentAt ?? m.createdAt })),
  };
}

/* ------------------------------------------------------------------ */
/*  Photograph & identity document (private, encrypted)                 */
/* ------------------------------------------------------------------ */

/** Only the Aadhaar card is accepted (masked copy: last 4 digits visible). */
export const ID_DOCUMENT_TYPES: Record<string, string> = {
  masked_aadhaar: "Aadhaar Card (masked – only last 4 digits visible)",
};
const MAX_PHOTO = 2 * 1024 * 1024;
const MAX_ID = 4 * 1024 * 1024;

function docKey() {
  return crypto.createHash("sha256").update(`${env.authSecret}:student-documents:v1`).digest();
}
function bucket() {
  const db = mongoose.connection.db;
  if (!db) throw new AppError("INTERNAL_ERROR", "Database is not connected.");
  return new mongoose.mongo.GridFSBucket(db, { bucketName: "studentdocs" });
}
/** Detects the real file type from its first bytes (the browser's claim is not trusted). */
function sniff(buf: Buffer): "image/jpeg" | "image/png" | "application/pdf" | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

/** The signed-in student's current photograph / identity document status. */
export async function myDocuments(studentId: string) {
  const docs = await StudentDocument.find({ studentId, replaced: false }).sort({ createdAt: -1 }).lean();
  const pick = (kind: string) => {
    const d = docs.find((x) => x.kind === kind);
    return d ? { id: String(d._id), documentType: d.documentType, status: d.status, remarks: d.remarks, uploadedAt: d.createdAt } : null;
  };
  return { photo: pick("photo"), identity: pick("identity"), types: ID_DOCUMENT_TYPES };
}

/** Upload (or replace) the photograph / identity document. Encrypted with AES-256-GCM before storage. */
export async function uploadDocument(studentId: string, input: { kind: "photo" | "identity"; documentType: string; consent: boolean; file: Buffer; live?: boolean }) {
  if (!input.consent) throw badRequest("Please accept the privacy notice to upload your document.");
  const type = sniff(input.file);
  // The photograph is taken live with the camera on the readiness panel (a JPEG from the browser), never a saved file.
  if (input.kind === "photo" && !input.live) throw badRequest("Capture your photograph live with the camera. Uploading a saved photo is not allowed.");
  if (input.kind === "photo" && type !== "image/jpeg" && type !== "image/png") throw badRequest("Capture the photograph again with your camera.");
  if (input.kind === "identity" && !type) throw badRequest("Upload your Aadhaar card as a JPG, PNG or PDF file.");
  const max = input.kind === "photo" ? MAX_PHOTO : MAX_ID;
  if (input.file.length > max) throw badRequest(`The file is too large. Maximum ${max / 1024 / 1024} MB.`);
  if (input.file.length < 1024) throw badRequest("The file looks empty or damaged. Please choose another file.");
  if (input.kind === "identity" && !ID_DOCUMENT_TYPES[input.documentType]) throw badRequest("Only the Aadhaar card is accepted as the identity document.");
  const current = await StudentDocument.findOne({ studentId, kind: input.kind, replaced: false }).sort({ createdAt: -1 });
  if (current?.status === "verified") throw conflict("This document is already verified. Contact the CET Entrance Cell to change it.");
  const reg = await currentRegistration(studentId);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", docKey(), iv);
  const enc = Buffer.concat([cipher.update(input.file), cipher.final()]);
  const stored = Buffer.concat([iv, cipher.getAuthTag(), enc]);
  const fileId = new Types.ObjectId();
  await new Promise<void>((resolve, reject) => {
    const up = bucket().openUploadStreamWithId(fileId, `${input.kind}-${studentId}`, { metadata: { studentId, kind: input.kind, encrypted: "aes-256-gcm" } });
    up.on("error", reject).on("finish", () => resolve());
    up.end(stored);
  });
  const doc = await StudentDocument.create({
    studentId,
    registrationId: reg?._id ?? null,
    kind: input.kind,
    documentType: input.kind === "photo" ? "live_photograph" : input.documentType,
    fileId,
    mimeType: type!,
    size: input.file.length,
    sha256: crypto.createHash("sha256").update(input.file).digest("hex"),
    consentAt: new Date(),
  });
  if (current) {
    current.replaced = true;
    await current.save();
    await bucket().delete(current.fileId).catch(() => undefined);
  }
  await audit(studentId, "cet.document.upload", "StudentDocument", String(doc._id), { kind: input.kind, documentType: doc.documentType, size: doc.size });
  return myDocuments(studentId);
}

/** Decrypted file for the owner or an admin only (never a public URL). */
export async function readDocument(id: string, viewer: { id: string; role: string }) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Document");
  const d = await StudentDocument.findById(id).lean();
  if (!d || d.replaced || (viewer.role !== "ADMIN" && String(d.studentId) !== viewer.id)) throw notFound("Document");
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    bucket().openDownloadStream(d.fileId).on("data", (c: Buffer) => chunks.push(c)).on("error", reject).on("end", () => resolve());
  });
  const all = Buffer.concat(chunks);
  const decipher = crypto.createDecipheriv("aes-256-gcm", docKey(), all.subarray(0, 12));
  decipher.setAuthTag(all.subarray(12, 28));
  const body = Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]);
  if (viewer.role === "ADMIN") await audit(viewer.id, "cet.document.view", "StudentDocument", id, { kind: d.kind });
  return { body, mimeType: d.mimeType, kind: d.kind };
}

/** Admin: verify / reject / ask for a new upload (logged; the student is emailed when action is needed). */
export async function reviewDocument(id: string, input: { action: "verify" | "reject" | "reupload"; remarks: string }, adminId: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Document");
  const d = await StudentDocument.findById(id);
  if (!d || d.replaced) throw notFound("Document");
  if (input.action !== "verify" && !input.remarks) throw badRequest("Write a short reason for the student.");
  d.status = input.action === "verify" ? "verified" : input.action === "reject" ? "rejected" : "reupload_requested";
  d.remarks = input.remarks;
  d.reviewedBy = new Types.ObjectId(adminId);
  d.reviewedAt = new Date();
  await d.save();
  await audit(adminId, `cet.document.${input.action}`, "StudentDocument", id, { kind: d.kind });
  if (input.action !== "verify") {
    const u = await User.findById(d.studentId).select("fullName email").lean();
    if (u) {
      const what = d.kind === "photo" ? "photograph" : "Aadhaar card";
      await sendLoggedEmail({
        to: u.email,
        type: "document",
        subject: `SGSU CET – Please upload your ${what} again`,
        text: `Dear ${u.fullName},\n\nYour ${what} could not be accepted: ${input.remarks}\nPlease log in and upload a new one before your examination.\n\n${env.appUrl}/login\n\nRegards,\nSGSU CET Entrance Cell`,
        studentId: d.studentId,
        registrationId: d.registrationId,
      });
    }
  }
  return { status: d.status };
}

/** Before starting an entrance examination that requires documents: photograph and identity document uploaded (and not rejected). */
export async function documentsReady(studentId: string) {
  const docs = await StudentDocument.find({ studentId, replaced: false }).select("kind status").lean();
  const ok = (kind: string) => docs.some((d) => d.kind === kind && (d.status === "uploaded" || d.status === "verified"));
  return { photo: ok("photo"), identity: ok("identity"), ready: ok("photo") && ok("identity") };
}

/* ------------------------------------------------------------------ */
/*  Discount codes (coupons)                                           */
/* ------------------------------------------------------------------ */

const COUPON_HOLDING = ["registered", "payment_pending", "payment_failed", "paid_slot_pending", "confirmed"];
const COUPON_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

/** Why a code cannot be used right now (null = usable). */
async function couponProblem(c: InstanceType<typeof DiscountCode> | null, reg: { _id: unknown; entranceExamId?: unknown }, now: Date): Promise<string | null> {
  if (!c || !c.isActive) return "This discount code is not valid.";
  if (c.expiresAt && c.expiresAt <= now) return "This discount code has expired.";
  if (c.entranceExamId && reg.entranceExamId && String(c.entranceExamId) !== String(reg.entranceExamId)) return "This discount code is not valid for your examination.";
  if (c.maxUses != null && c.usedCount >= c.maxUses) return c.kind === "single" ? "This discount code has already been used." : "This discount code has reached its usage limit.";
  // A one-time code belongs to the first student who applies it.
  if (c.kind === "single" && (await CetRegistration.exists({ couponId: c._id, _id: { $ne: reg._id }, status: { $in: COUPON_HOLDING } }))) return "This discount code has already been used.";
  return null;
}

/** Student applies a discount code before paying (works with test payments and Razorpay alike – the server sets the amount). */
export async function applyCoupon(studentId: string, raw: string, now = new Date()) {
  const reg = await currentRegistration(studentId);
  if (!reg) throw notFound("Registration");
  if (!EDITABLE.includes(reg.status)) throw conflict("Your payment is already complete. A discount code can no longer be applied.");
  if (reg.couponLockedUntil && reg.couponLockedUntil > now) throw new AppError("RATE_LIMITED", "Too many wrong codes. Try again in a few minutes.");
  const code = raw.trim().toUpperCase();
  const c = await DiscountCode.findOne({ code });
  const problem = await couponProblem(c, reg, now);
  if (problem) {
    const failures = (reg.couponFailures ?? 0) + 1;
    await CetRegistration.updateOne({ _id: reg._id }, { $set: failures >= 5 ? { couponFailures: 0, couponLockedUntil: new Date(now.getTime() + 15 * 60_000) } : { couponFailures: failures } });
    await audit(studentId, "cet.coupon.rejected", "CetRegistration", String(reg._id), { code: code.slice(0, 40), reason: problem });
    throw badRequest(problem);
  }
  await CetRegistration.updateOne({ _id: reg._id }, { $set: { couponId: c!._id, couponCode: c!.code, couponPercent: c!.percent, couponEntranceId: c!.entranceExamId ?? null, couponFailures: 0, couponLockedUntil: null } });
  await audit(studentId, "cet.coupon.applied", "CetRegistration", String(reg._id), { code: c!.code, percent: c!.percent });
  return studentBooking(studentId, now);
}

export async function removeCoupon(studentId: string, now = new Date()) {
  const reg = await currentRegistration(studentId);
  if (!reg) throw notFound("Registration");
  if (!EDITABLE.includes(reg.status)) throw conflict("Your payment is already complete.");
  if (reg.couponId && (await DiscountCode.exists({ _id: reg.couponId, batchId: AUTO_BATCH }))) throw badRequest("Your automatic discount cannot be removed.");
  await CetRegistration.updateOne({ _id: reg._id }, { $set: { couponId: null, couponCode: null, couponPercent: 0, couponEntranceId: null } });
  return studentBooking(studentId, now);
}

/** Just before payment: a code switched off, expired or used up meanwhile is removed and the student sees the new fee. */
async function recheckCoupon(reg: InstanceType<typeof CetRegistration>, now: Date) {
  if (!reg.couponId) return;
  const problem = await couponProblem(await DiscountCode.findById(reg.couponId), reg, now);
  if (!problem) return;
  const code = reg.couponCode;
  await CetRegistration.updateOne({ _id: reg._id }, { $set: { couponId: null, couponCode: null, couponPercent: 0, couponEntranceId: null } });
  reg.couponId = null;
  reg.couponCode = null;
  reg.couponPercent = 0;
  throw conflict(`Discount code ${code} can no longer be used (${problem.replace(/^This discount code /, "").replace(/\.$/, "")}). Your fee has been updated – please review it and pay again.`);
}

function couponState(c: { isActive: boolean; expiresAt?: Date | null; maxUses?: number | null; usedCount: number }, now: Date) {
  if (!c.isActive) return "inactive";
  if (c.expiresAt && c.expiresAt <= now) return "expired";
  if (c.maxUses != null && c.usedCount >= c.maxUses) return "used_up";
  return "active";
}

export async function listCoupons(now = new Date()) {
  const codes = await DiscountCode.find().sort({ createdAt: -1 }).limit(3000).lean();
  const exams = await EntranceExam.find({ _id: { $in: codes.map((c) => c.entranceExamId).filter(Boolean) } }).select("title").lean();
  const title = new Map(exams.map((e) => [String(e._id), e.title]));
  const holders = await CetRegistration.aggregate([{ $match: { couponId: { $in: codes.map((c) => c._id) }, status: { $in: COUPON_HOLDING } } }, { $group: { _id: "$couponId", n: { $sum: 1 }, names: { $push: "$fullName" } } }]);
  const held = new Map(holders.map((h) => [String(h._id), h as { n: number; names: string[] }]));
  return codes.map((c) => ({
    id: String(c._id),
    code: c.code,
    kind: c.kind,
    percent: c.percent,
    examination: c.entranceExamId ? (title.get(String(c.entranceExamId)) ?? "—") : "All entrance examinations",
    entranceExamId: c.entranceExamId ? String(c.entranceExamId) : null,
    maxUses: c.maxUses ?? null,
    usedCount: c.usedCount,
    appliedBy: held.get(String(c._id))?.n ?? 0,
    student: c.kind === "single" ? (held.get(String(c._id))?.names[0] ?? null) : null,
    expiresAt: c.expiresAt ?? null,
    isActive: c.isActive,
    state: couponState(c, now),
    note: c.note,
    batchId: c.batchId,
    createdAt: c.createdAt,
  }));
}

export async function createCoupons(
  input: { kind: "common" | "single"; code: string; count: number; prefix: string; percent: number; maxUses: number | null; expiresAt: Date | null; entranceExamId: string | null; note: string },
  adminId: string,
  now = new Date(),
) {
  if (input.expiresAt && input.expiresAt <= now) throw badRequest("The expiry must be in the future.");
  const entranceExamId = input.entranceExamId ? new Types.ObjectId(input.entranceExamId) : null;
  if (entranceExamId && !(await EntranceExam.exists({ _id: entranceExamId }))) throw badRequest("Select a valid entrance examination.");
  const percent = Math.round(input.percent * 100) / 100;
  const common = { kind: input.kind, percent, entranceExamId, expiresAt: input.expiresAt, note: input.note, createdBy: new Types.ObjectId(adminId) };
  if (input.kind === "common") {
    try {
      const c = await DiscountCode.create({ ...common, code: input.code.toUpperCase(), maxUses: input.maxUses });
      await audit(adminId, "cet.coupon.create", "DiscountCode", String(c._id), { code: c.code, percent });
      return { created: [c.code], batchId: null };
    } catch (err) {
      if ((err as { code?: number }).code === 11000) throw conflict("A discount code with this name already exists.");
      throw err;
    }
  }
  const batchId = `B${Date.now().toString(36).toUpperCase()}`;
  const prefix = input.prefix || "SGSU";
  const created: string[] = [];
  while (created.length < input.count) {
    const rand = Array.from(crypto.randomBytes(6), (b) => COUPON_ALPHABET[b % COUPON_ALPHABET.length]).join("");
    const code = `${prefix}-${Math.round(percent)}-${rand}`;
    try {
      await DiscountCode.create({ ...common, code, maxUses: 1, batchId });
      created.push(code);
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // collision: draw again
    }
  }
  await audit(adminId, "cet.coupon.generate", "DiscountCode", batchId, { count: created.length, percent });
  return { created, batchId };
}

export async function setCouponActive(id: string, isActive: boolean, adminId: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Discount code");
  const c = await DiscountCode.findByIdAndUpdate(id, { $set: { isActive } }, { returnDocument: "after" }).lean();
  if (!c) throw notFound("Discount code");
  await audit(adminId, isActive ? "cet.coupon.enable" : "cet.coupon.disable", "DiscountCode", id, { code: c.code });
  return { id, isActive: c.isActive };
}

/* ------------------------------------------------------------------ */
/*  CET Results: one page, every booked student, filters + export       */
/* ------------------------------------------------------------------ */

export interface CetResultFilters {
  entranceExamId?: string;
  date?: string;
  slotId?: string;
  qualification?: string;
  courseId?: string;
  category?: string;
  status?: string;
  search?: string;
}

const RESULT_STATUS_LABEL: Record<string, string> = {
  upcoming: "Upcoming",
  absent: "Absent",
  in_progress: "In progress",
  submitted: "Submitted",
  auto_submitted: "Auto-submitted",
  terminated: "Terminated",
};

/**
 * Every confirmed booking with its slot, attendance and result. Ranks are always computed across the whole entrance
 * examination (overall) and within the slot, so they do not change when a filter is applied.
 */
export async function cetResults(f: CetResultFilters, now = new Date()) {
  const { Result } = await import("@/models");
  const entrances = await EntranceExam.find().sort({ createdAt: -1 }).select("title").lean();
  const q: Record<string, unknown> = { status: "confirmed", slotId: { $ne: null } };
  if (f.entranceExamId && Types.ObjectId.isValid(f.entranceExamId)) q.entranceExamId = new Types.ObjectId(f.entranceExamId);
  if (f.qualification === "12th_appearing" || f.qualification === "12th_passed") q.qualification = f.qualification;
  if (f.courseId && Types.ObjectId.isValid(f.courseId)) q.preferredCourseId = new Types.ObjectId(f.courseId);
  if (f.category === "technical" || f.category === "non_technical") q.examinationType = f.category;
  const allSlots = await ExaminationSlot.find(q.entranceExamId ? { entranceExamId: q.entranceExamId } : {}).sort({ startAt: 1 }).lean();
  // Date and slot narrow the slots (a slot from another date gives no rows).
  if (f.date || f.slotId) q.slotId = { $in: allSlots.filter((s) => (!f.date || s.date === f.date) && (!f.slotId || String(s._id) === f.slotId)).map((s) => s._id) };
  let regs = await CetRegistration.find(q).sort({ createdAt: 1 }).limit(20000).lean();
  if (f.search) {
    const s = f.search.trim().toLowerCase();
    regs = regs.filter((r) => [r.fullName, r.email, r.applicationNumber, r.loginId ?? "", r.mobile].some((v) => String(v).toLowerCase().includes(s)));
  }
  const slotById = new Map(allSlots.map((s) => [String(s._id), s]));
  const missing = regs.map((r) => String(r.slotId)).filter((id) => !slotById.has(id));
  if (missing.length) for (const s of await ExaminationSlot.find({ _id: { $in: missing } }).lean()) slotById.set(String(s._id), s);
  const attempts = regs.length ? await Attempt.find({ isCurrent: true, $or: regs.map((r) => ({ examId: r.examId, studentId: r.studentId })) }).select("examId studentId status startedAt submittedAt warningCount").lean() : [];
  const attemptOf = new Map(attempts.map((a) => [`${a.examId}:${a.studentId}`, a]));
  const results = attempts.length ? await Result.find({ attemptId: { $in: attempts.map((a) => a._id) }, superseded: false }).select("attemptId totalScore maxScore percentage passed").lean() : [];
  const resultOf = new Map(results.map((r) => [String(r.attemptId), r]));
  // Ranks per entrance examination (unaffected by the filters).
  const rankOf = new Map<string, { overall: number; slot: number }>();
  for (const eid of [...new Set(regs.map((r) => String(r.entranceExamId)))]) {
    const rk = await entranceRanking(eid).catch(() => null);
    for (const row of rk?.rows ?? []) rankOf.set(row.attemptId, { overall: row.overallRank, slot: row.slotRank });
  }
  const titleOf = new Map(entrances.map((e) => [String(e._id), e.title]));
  const pays = await CetPayment.find({ registrationId: { $in: regs.map((r) => r._id) }, status: "success" }).select("registrationId amount couponCode").lean();
  const payOf = new Map(pays.map((p) => [String(p.registrationId), p]));
  const docs = await StudentDocument.find({ studentId: { $in: regs.map((r) => r.studentId).filter(Boolean) }, replaced: false }).select("studentId kind status").sort({ createdAt: -1 }).lean();
  const docOf = new Map<string, { id: string; status: string }>();
  for (const d of docs) if (!docOf.has(`${d.studentId}:${d.kind}`)) docOf.set(`${d.studentId}:${d.kind}`, { id: String(d._id), status: d.status });

  let rows = regs.map((r) => {
    const s = slotById.get(String(r.slotId));
    const a = attemptOf.get(`${r.examId}:${r.studentId}`);
    const res = a ? resultOf.get(String(a._id)) : undefined;
    const status = a ? (a.status as string) : s && new Date(s.endAt) <= now ? "absent" : "upcoming";
    const rk = a ? rankOf.get(String(a._id)) : undefined;
    const ac = (r.academic ?? {}) as Record<string, string>;
    const pay = payOf.get(String(r._id));
    return {
      id: String(r._id),
      applicationNumber: r.applicationNumber,
      loginId: r.loginId ?? "",
      fullName: r.fullName,
      fatherName: r.fatherName,
      dateOfBirth: r.dateOfBirth,
      gender: r.gender ?? "",
      mobile: r.mobile,
      email: r.email,
      city: r.address?.city ?? "",
      state: r.address?.state ?? "",
      qualification: r.qualification,
      qualificationLabel: QUAL_LABEL[r.qualification] ?? r.qualification,
      school: ac.schoolName ?? "",
      board: ac.board ?? "",
      stream: ac.stream ?? "",
      passingYear: ac.passingYear ?? "",
      percentage12: ac.percentage ?? "",
      course: r.preferredCourseName ?? "",
      branch: r.preferredBranch ?? "",
      category: CATEGORY_LABEL[r.examinationType as keyof typeof CATEGORY_LABEL] ?? r.examinationType,
      examination: titleOf.get(String(r.entranceExamId)) ?? "",
      entranceExamId: String(r.entranceExamId),
      slotId: String(r.slotId),
      date: s?.date ?? "",
      slot: s ? slotLabel(s) : "",
      status,
      statusLabel: RESULT_STATUS_LABEL[status] ?? status,
      startedAt: a?.startedAt ?? null,
      submittedAt: a?.submittedAt ?? null,
      warnings: a?.warningCount ?? 0,
      score: res ? res.totalScore : null,
      maxScore: res ? res.maxScore : null,
      percentage: res ? Math.round(res.percentage * 10) / 10 : null,
      passed: res ? !!res.passed : null,
      overallRank: rk?.overall ?? null,
      slotRank: rk?.slot ?? null,
      paidAmount: pay?.amount ?? null,
      couponCode: pay?.couponCode ?? null,
      livePhoto: r.studentId ? (docOf.get(`${r.studentId}:photo`) ?? null) : null,
      aadhaar: r.studentId ? (docOf.get(`${r.studentId}:identity`) ?? null) : null,
    };
  });
  const st = f.status;
  if (st === "appeared") rows = rows.filter((r) => ["submitted", "auto_submitted", "terminated", "in_progress"].includes(r.status));
  else if (st === "pass") rows = rows.filter((r) => r.passed === true);
  else if (st === "fail") rows = rows.filter((r) => r.passed === false);
  else if (st && RESULT_STATUS_LABEL[st]) rows = rows.filter((r) => r.status === st);
  // Order: results first by overall rank, then the rest by slot time and name.
  rows.sort((a, b) => (a.overallRank ?? 1e9) - (b.overallRank ?? 1e9) || a.date.localeCompare(b.date) || a.slot.localeCompare(b.slot) || a.fullName.localeCompare(b.fullName));

  const scored = rows.filter((r) => r.score !== null);
  const top = scored.reduce<(typeof rows)[number] | null>((m, r) => (!m || (r.score ?? 0) > (m.score ?? 0) ? r : m), null);
  const summary = {
    booked: rows.length,
    appeared: rows.filter((r) => ["submitted", "auto_submitted", "terminated", "in_progress"].includes(r.status)).length,
    absent: rows.filter((r) => r.status === "absent").length,
    upcoming: rows.filter((r) => r.status === "upcoming").length,
    inProgress: rows.filter((r) => r.status === "in_progress").length,
    terminated: rows.filter((r) => r.status === "terminated").length,
    passed: scored.filter((r) => r.passed).length,
    failed: scored.filter((r) => r.passed === false).length,
    averagePercent: scored.length ? Math.round((scored.reduce((t, r) => t + (r.percentage ?? 0), 0) / scored.length) * 10) / 10 : null,
    highest: top ? { name: top.fullName, score: top.score, maxScore: top.maxScore, percentage: top.percentage } : null,
  };
  const scopeSlots = allSlots.filter((s) => !q.entranceExamId || String(s.entranceExamId) === String(q.entranceExamId));
  return {
    rows,
    summary,
    options: {
      entrances: entrances.map((e) => ({ id: String(e._id), title: e.title })),
      dates: [...new Set(scopeSlots.map((s) => s.date))].sort(),
      slots: scopeSlots.filter((s) => !f.date || s.date === f.date).map((s) => ({ id: String(s._id), label: `${dateLabel(s.date)} · ${slotLabel(s)}`, date: s.date })),
      courses: (await Course.find().sort({ name: 1 }).select("name").lean()).map((c) => ({ id: String(c._id), name: c.name })),
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Automatic offer: a personal one-time code for every student        */
/* ------------------------------------------------------------------ */

const AUTO_BATCH = "AUTO";

export async function getAutoOffer(now = new Date()) {
  const s = await SystemSettings.findOne({ key: "system" }).select("cetAutoOffer").lean<{ cetAutoOffer?: { enabled?: boolean; percent?: number; expiresAt?: Date | null } }>();
  const o = s?.cetAutoOffer ?? {};
  const enabled = !!o.enabled;
  const expiresAt = o.expiresAt ?? null;
  const [issued, used] = await Promise.all([DiscountCode.countDocuments({ batchId: AUTO_BATCH }), DiscountCode.countDocuments({ batchId: AUTO_BATCH, usedCount: { $gt: 0 } })]);
  return { enabled, percent: o.percent ?? 40, expiresAt, active: enabled && (!expiresAt || expiresAt > now), issued, used };
}

/** Admin switches the automatic offer on/off or changes its % / last date; unpaid students follow at once. */
export async function saveAutoOffer(input: { enabled: boolean; percent: number; expiresAt: Date | null }, adminId: string, now = new Date()) {
  if (input.enabled && input.expiresAt && input.expiresAt <= now) throw badRequest("The last date must be in the future.");
  const percent = Math.round(input.percent * 100) / 100;
  await SystemSettings.updateOne({ key: "system" }, { $set: { cetAutoOffer: { enabled: input.enabled, percent, expiresAt: input.expiresAt }, updatedBy: new Types.ObjectId(adminId) }, $setOnInsert: { key: "system" } }, { upsert: true });
  const unused = await DiscountCode.find({ batchId: AUTO_BATCH, usedCount: 0 }).select("_id").lean();
  const ids = unused.map((c) => c._id);
  if (input.enabled) {
    await DiscountCode.updateMany({ _id: { $in: ids } }, { $set: { percent, expiresAt: input.expiresAt, isActive: true } });
    await CetRegistration.updateMany({ couponId: { $in: ids }, status: { $in: EDITABLE } }, { $set: { couponPercent: percent } });
  } else {
    // Switched off: unpaid students lose the automatic discount (paid bookings keep what they paid).
    await DiscountCode.updateMany({ _id: { $in: ids } }, { $set: { isActive: false } });
    await CetRegistration.updateMany({ couponId: { $in: ids }, status: { $in: EDITABLE } }, { $set: { couponId: null, couponCode: null, couponPercent: 0, couponEntranceId: null } });
  }
  await audit(adminId, "cet.auto_offer.save", "SystemSettings", "system", { enabled: input.enabled, percent });
  return getAutoOffer(now);
}

/** While the offer runs, a student without a code gets a personal one-time code, applied automatically. */
async function ensureAutoCoupon(reg: InstanceType<typeof CetRegistration>, now: Date) {
  if (!EDITABLE.includes(reg.status) || reg.couponCode) return false;
  const offer = await getAutoOffer(now);
  if (!offer.active) return false;
  for (let i = 0; i < 5; i++) {
    const rand = Array.from(crypto.randomBytes(6), (b) => COUPON_ALPHABET[b % COUPON_ALPHABET.length]).join("");
    try {
      const c = await DiscountCode.create({ code: `SGSU-${Math.round(offer.percent)}-${rand}`, kind: "single", percent: offer.percent, maxUses: 1, expiresAt: offer.expiresAt, batchId: AUTO_BATCH, note: `Automatic offer · ${reg.fullName}` });
      const set = await CetRegistration.updateOne({ _id: reg._id, couponCode: null }, { $set: { couponId: c._id, couponCode: c.code, couponPercent: c.percent, couponEntranceId: null } });
      if (!set.modifiedCount) await DiscountCode.deleteOne({ _id: c._id }); // another request was faster
      return true;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ */
/*  Payments: totals for the dashboard and a filterable list           */
/* ------------------------------------------------------------------ */

export interface PaymentFilters { from?: string; to?: string; entranceExamId?: string; provider?: string; mode?: "live" | "test" | "all"; search?: string }

const PROVIDER_LABEL: Record<string, string> = { cashfree: "Cashfree", razorpay: "Razorpay", mock: "Demo (test)", waived: "Waived (100% discount)" };

function istDayStart(d: Date) {
  const ymd = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new Date(`${ymd}T00:00:00+05:30`);
}

/**
 * Successful payments. "Live" money = real Razorpay payments (test keys and demo payments are shown separately so
 * they never inflate the collection).
 */
export async function paymentsReport(f: PaymentFilters, now = new Date()) {
  const q: Record<string, unknown> = { status: "success" };
  if (f.entranceExamId && Types.ObjectId.isValid(f.entranceExamId)) q.entranceExamId = new Types.ObjectId(f.entranceExamId);
  if (f.provider && PROVIDER_LABEL[f.provider]) q.provider = f.provider;
  const mode = f.mode ?? "all";
  if (mode === "live") q.isTest = false;
  if (mode === "test") q.isTest = true;
  const range: Record<string, Date> = {};
  if (f.from) range.$gte = new Date(`${f.from}T00:00:00+05:30`);
  if (f.to) range.$lte = new Date(`${f.to}T23:59:59.999+05:30`);
  if (Object.keys(range).length) q.verifiedAt = range;
  const pays = await CetPayment.find(q).sort({ verifiedAt: -1, createdAt: -1 }).limit(20000).lean();
  const regs = await CetRegistration.find({ _id: { $in: pays.map((p) => p.registrationId) } }).select("fullName applicationNumber email mobile preferredCourseName preferredBranch qualification").lean();
  const regOf = new Map(regs.map((r) => [String(r._id), r]));
  const exams = await EntranceExam.find().select("title").sort({ createdAt: -1 }).lean();
  const titleOf = new Map(exams.map((e) => [String(e._id), e.title]));
  const slots = await ExaminationSlot.find({ _id: { $in: pays.map((p) => p.slotId).filter(Boolean) } }).lean();
  const slotOf = new Map(slots.map((s) => [String(s._id), s]));
  let rows = pays.map((p) => {
    const r = regOf.get(String(p.registrationId));
    const s = p.slotId ? slotOf.get(String(p.slotId)) : undefined;
    return {
      id: String(p._id),
      paidAt: p.verifiedAt ?? p.createdAt,
      fullName: r?.fullName ?? "—",
      applicationNumber: r?.applicationNumber ?? "",
      email: r?.email ?? "",
      mobile: r?.mobile ?? "",
      course: r?.preferredCourseName ?? "",
      branch: r?.preferredBranch ?? "",
      qualificationLabel: r ? (QUAL_LABEL[r.qualification] ?? r.qualification) : "",
      examination: titleOf.get(String(p.entranceExamId)) ?? "",
      slot: s ? `${dateLabel(s.date)} · ${slotLabel(s)}` : "",
      originalAmount: p.originalAmount ?? p.amount,
      discountPercent: p.discountPercent ?? 0,
      discountAmount: p.discountAmount ?? 0,
      couponCode: p.couponCode ?? null,
      amount: p.amount,
      provider: p.provider,
      providerLabel: PROVIDER_LABEL[p.provider] ?? p.provider,
      reference: p.paymentId ?? p.reference,
      orderId: p.orderId ?? null,
      isTest: !!p.isTest,
    };
  });
  if (f.search) {
    const s = f.search.trim().toLowerCase();
    rows = rows.filter((r) => [r.fullName, r.applicationNumber, r.email, r.mobile, r.reference, r.couponCode ?? ""].some((v) => v.toLowerCase().includes(s)));
  }
  const sum = (list: typeof rows) => list.reduce((t, r) => t + r.amount, 0);
  const today = istDayStart(now);
  const week = new Date(today.getTime() - 6 * 86_400_000);
  const live = rows.filter((r) => !r.isTest);
  const totals = {
    count: rows.length,
    amount: sum(rows),
    liveAmount: sum(live),
    testAmount: sum(rows.filter((r) => r.isTest)),
    liveCount: live.length,
    todayAmount: sum(rows.filter((r) => new Date(r.paidAt) >= today)),
    weekAmount: sum(rows.filter((r) => new Date(r.paidAt) >= week)),
    discountGiven: rows.reduce((t, r) => t + r.discountAmount, 0),
    originalAmount: rows.reduce((t, r) => t + r.originalAmount, 0),
    byProvider: Object.entries(
      rows.reduce<Record<string, { count: number; amount: number }>>((m, r) => {
        (m[r.provider] ??= { count: 0, amount: 0 }).count++;
        m[r.provider].amount += r.amount;
        return m;
      }, {}),
    ).map(([provider, v]) => ({ provider, label: PROVIDER_LABEL[provider] ?? provider, ...v })),
  };
  return { rows, totals, options: { entrances: exams.map((e) => ({ id: String(e._id), title: e.title })) } };
}