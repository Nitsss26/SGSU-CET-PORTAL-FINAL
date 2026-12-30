import { z } from "zod";
import { ageInYears, MIN_REGISTRATION_AGE } from "@/lib/cet";
import { emailSchema, mobileSchema } from "./auth";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Select a valid option.");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour).");
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");

export const courseSchema = z.object({
  name: z.string().trim().min(2, "Enter the course name.").max(80),
  code: z.string().trim().min(2, "Enter a course code.").max(20).regex(/^[A-Za-z0-9.&-]+$/, "Letters, numbers, . & - only."),
  category: z.enum(["technical", "non_technical"]),
  degreeLevel: z.enum(["UG", "PG"]).default("UG"),
  branches: z.array(z.string().trim().min(1).max(100)).max(60).default([]),
  eligibleQualifications: z.array(z.enum(["12th_appearing", "12th_passed"])).min(1, "Choose at least one qualification.").default(["12th_appearing", "12th_passed"]),
  isActive: z.boolean().default(true),
});
export type CourseInput = z.infer<typeof courseSchema>;

export const entranceSetupSchema = z
  .object({
    category: z.enum(["technical", "non_technical"]),
    courseIds: z.array(objectId).min(1, "Select at least one eligible course."),
    targetCategories: z.array(z.enum(["12th_appearing", "12th_passed", "college", "graduate"])).min(1, "Choose at least one academic category."),
    startDate: ymd,
    endDate: ymd,
    /** "range": every day from start to end · "specific": only the picked dates (e.g. 3, 7 and 10). */
    dateMode: z.enum(["range", "specific"]).default("range"),
    examDates: z.array(ymd).max(60).default([]),
    registrationStart: z.coerce.date(),
    registrationEnd: z.coerce.date(),
    slots: z
      .array(z.object({ start: hhmm, end: hhmm, capacity: z.union([z.null(), z.coerce.number().int().min(1, "Capacity must be at least 1.").max(100000)]).default(null) }))
      .min(1, "Add at least one slot.")
      .max(12),
    fee: z.coerce.number().min(0).max(100000).default(500),
    reminderHour: z.coerce.number().int().min(0).max(23).default(8),
    /** Warnings before termination (no screen freeze). */
    warningsAllowed: z.coerce.number().int().min(1).max(50).default(10),
    requireDocuments: z.boolean().default(true),
    resultNotice: z.string().trim().max(300).default("Your personal interview will commence soon."),
  })
  .superRefine((v, ctx) => {
    if (v.dateMode === "specific" && !v.examDates.length) ctx.addIssue({ code: "custom", path: ["examDates"], message: "Pick at least one examination date." });
    if (v.dateMode === "range" && v.endDate < v.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after the start date." });
    if (v.registrationEnd <= v.registrationStart) ctx.addIssue({ code: "custom", path: ["registrationEnd"], message: "Registration must close after it opens." });
    // Times as minutes from midnight; an end before the start means the next day (e.g. 23:30 – 01:00).
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const sorted = [...v.slots].map((s) => ({ ...s, a: mins(s.start), b: mins(s.end) <= mins(s.start) ? mins(s.end) + 1440 : mins(s.end) })).sort((x, y) => x.a - y.a);
    sorted.forEach((s, i) => {
      if (s.end === s.start) ctx.addIssue({ code: "custom", path: ["slots"], message: `Slot ${s.start}: start and end time cannot be the same.` });
      if (i > 0 && s.a < sorted[i - 1].b) ctx.addIssue({ code: "custom", path: ["slots"], message: `Slots ${sorted[i - 1].start} and ${s.start} overlap.` });
    });
    // A slot running past midnight must not overlap the first slot of the next day.
    if (sorted.length > 1 && sorted[sorted.length - 1].b > 1440 + sorted[0].a) ctx.addIssue({ code: "custom", path: ["slots"], message: `Slot ${sorted[sorted.length - 1].start} runs into the next day's ${sorted[0].start} slot.` });
  })
  .transform((v) => {
    if (v.dateMode !== "specific") return { ...v, examDates: [] as string[] };
    const examDates = [...new Set(v.examDates)].sort();
    return { ...v, examDates, startDate: examDates[0], endDate: examDates[examDates.length - 1] };
  });

export type EntranceSetupInput = z.infer<typeof entranceSetupSchema>;

const text = (max: number, msg: string) => z.string().trim().min(1, msg).max(max);
export const registrationSchema = z
  .object({
    fullName: text(120, "Enter your full name."),
    fatherName: text(120, "Enter your father's name."),
    motherName: z.string().trim().max(120).default(""),
    dateOfBirth: ymd,
    gender: z.enum(["", "female", "male", "other"]).default(""),
    email: emailSchema,
    confirmEmail: emailSchema,
    mobile: mobileSchema,
    guardianMobile: z.union([z.literal(""), mobileSchema]).default(""),
    address: z.object({
      line: text(300, "Enter your address."),
      city: text(80, "Enter your city."),
      district: z.string().trim().max(80).default(""),
      state: text(80, "Enter your state."),
      pin: z.union([z.literal(""), z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit PIN code.")]).default(""),
    }),
    qualification: z.enum(["12th_appearing", "12th_passed"], { message: "Select 12th Appearing / Appeared or 12th Passed." }),
    academic: z
      .object({
        schoolName: z.string().trim().max(200).default(""),
        board: z.string().trim().max(80).default(""),
        stream: z.string().trim().max(80).default(""),
        passingYear: z.string().trim().max(4).default(""),
        percentage: z.string().trim().max(10).default(""),
        collegeName: z.string().trim().max(200).default(""),
        currentCourse: z.string().trim().max(80).default(""),
        currentBranch: z.string().trim().max(100).default(""),
        academicYear: z.string().trim().max(2).default(""),
        enrollmentNumber: z.string().trim().max(40).default(""),
        admissionYear: z.string().trim().max(4).default(""),
      })
      .default({ schoolName: "", board: "", stream: "", passingYear: "", percentage: "", collegeName: "", currentCourse: "", currentBranch: "", academicYear: "", enrollmentNumber: "", admissionYear: "" }),
    courseId: objectId,
    branch: z.string().trim().max(100).default(""),
  })
  .superRefine((v, ctx) => {
    if (v.email !== v.confirmEmail) ctx.addIssue({ code: "custom", path: ["confirmEmail"], message: "Email addresses do not match." });
    const age = ageInYears(v.dateOfBirth);
    if (age === null || age < 0) ctx.addIssue({ code: "custom", path: ["dateOfBirth"], message: "Enter a valid date of birth." });
    else if (age < MIN_REGISTRATION_AGE) ctx.addIssue({ code: "custom", path: ["dateOfBirth"], message: `You must be at least ${MIN_REGISTRATION_AGE} years old to register. Your age is ${age} year${age === 1 ? "" : "s"}.` });
    const a = v.academic;
    if (v.qualification === "12th_passed" || v.qualification === "12th_appearing") {
      if (!a.schoolName) ctx.addIssue({ code: "custom", path: ["academic", "schoolName"], message: "Enter your school name." });
      if (!a.board) ctx.addIssue({ code: "custom", path: ["academic", "board"], message: "Enter your board." });
      if (!a.stream) ctx.addIssue({ code: "custom", path: ["academic", "stream"], message: "Enter your stream." });
      // Appearing students give the expected examination year; no percentage is needed before results.
      if (!/^\d{4}$/.test(a.passingYear)) ctx.addIssue({ code: "custom", path: ["academic", "passingYear"], message: v.qualification === "12th_appearing" ? "Enter the expected / appearing year." : "Enter the passing year." });
    } else {
      if (!a.collegeName) ctx.addIssue({ code: "custom", path: ["academic", "collegeName"], message: "Enter your college name." });
      if (!a.currentCourse) ctx.addIssue({ code: "custom", path: ["academic", "currentCourse"], message: "Enter your current / completed course." });
      if (v.qualification === "college" && !/^[1-4]$/.test(a.academicYear)) ctx.addIssue({ code: "custom", path: ["academic", "academicYear"], message: "Select your academic year." });
    }
  });
export type RegistrationInput = z.infer<typeof registrationSchema>;

export const examLoginSchema = z.object({
  token: z.string().min(20).max(200),
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  /** CET Login ID or the registered email address. */
  loginId: z.string().trim().min(3, "Enter your Login ID or email.").max(200),
  password: z.string().min(1, "Enter your password.").max(128),
});

export const courseChangeSchema = z.object({ courseId: objectId, branch: z.string().trim().max(100).default("") });
export const bookSlotSchema = z.object({ entranceExamId: objectId, slotId: objectId });
export const discountSchema = z.object({ percent: z.coerce.number().min(0).max(100), reason: z.string().trim().max(200).default("") });
export const documentReviewSchema = z.object({ action: z.enum(["verify", "reject", "reupload"]), remarks: z.string().trim().max(300).default("") });

const couponCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{2,29}$/, "Use 3–30 letters, digits or hyphens.");
export const applyCouponSchema = z.object({ code: z.string().trim().min(1, "Enter a discount code.").max(40) });
export const couponCreateSchema = z
  .object({
    kind: z.enum(["common", "single"]),
    code: z.union([couponCode, z.literal("")]).default(""),
    /** single: how many one-time codes to generate. */
    count: z.coerce.number().int().min(1).max(500).default(1),
    prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{0,10}$/, "Prefix: up to 10 letters or digits.").default(""),
    percent: z.coerce.number().min(1, "Discount must be at least 1%.").max(100, "Discount cannot exceed 100%."),
    maxUses: z.union([z.null(), z.coerce.number().int().min(1).max(100000)]).default(null),
    expiresAt: z.union([z.null(), z.coerce.date()]).default(null),
    entranceExamId: z.union([z.null(), z.literal(""), z.string().regex(/^[a-f0-9]{24}$/i)]).default(null),
    note: z.string().trim().max(200).default(""),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "common" && !v.code) ctx.addIssue({ code: "custom", path: ["code"], message: "Enter the code, e.g. MERIT50." });
  });
export const couponUpdateSchema = z.object({ isActive: z.boolean() });
export const autoOfferSchema = z.object({
  enabled: z.boolean(),
  percent: z.coerce.number().min(1, "Discount must be at least 1%.").max(100, "Discount cannot exceed 100%."),
  expiresAt: z.union([z.null(), z.coerce.date()]).default(null),
});