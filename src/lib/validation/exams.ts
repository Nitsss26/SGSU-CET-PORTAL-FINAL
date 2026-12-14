import { z } from "zod";
import { RESULT_RELEASE_MODES, SOURCE_TYPES, SUBJECTS } from "@/lib/constants";
import { isValidTimezone } from "@/lib/timezone";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id.");
/** Examination audience. "open" admits every student; "restricted" needs at least one criterion. */
export const audienceSchema = z
  .object({
    /** "12th_passed" or "college" for new exams; "any" keeps the older open/restricted rule. */
    category: z.enum(["any", "12th_passed", "college"]).default("any"),
    mode: z.enum(["open", "restricted"]).default("open"),
    branchIds: z.array(objectId).max(100).default([]),
    years: z.array(z.number().int().min(1).max(6)).max(6).default([]),
    semesters: z.array(z.number().int().min(1).max(18)).max(18).default([]),
    sections: z.array(z.string().trim().toUpperCase().min(1).max(10)).max(20).default([]),
  })
  .superRefine((a, ctx) => {
    if (a.category === "college") {
      if (!a.branchIds.length) ctx.addIssue({ code: "custom", path: ["branchIds"], message: "Choose the branch for this college examination." });
      if (!a.years.length) ctx.addIssue({ code: "custom", path: ["years"], message: "Choose the academic year for this college examination." });
      return;
    }
    if (a.category === "12th_passed") return;
    if (a.mode === "restricted" && !a.branchIds.length && !a.years.length && !a.semesters.length && !a.sections.length)
      ctx.addIssue({ code: "custom", path: ["branchIds"], message: "Choose at least one branch, year, semester or section, or make the examination open to all students." });
  });
export type AudienceInput = z.infer<typeof audienceSchema>;
/** 12th-passed exams carry no branch / year / semester; college exams are "restricted" by branch and year. */
export function normalizeAudience(a: AudienceInput): AudienceInput {
  if (a.category === "12th_passed") return { ...a, mode: "open", branchIds: [], years: [], semesters: [], sections: [] };
  if (a.category === "college") return { ...a, mode: "restricted" };
  return a;
}

const count = z.coerce.number().int().min(0).max(500);
export const difficultyCountsSchema = z.object({ Easy: count, Medium: count, Hard: count });

export const securitySettingsSchema = z.object({
  fullscreen: z.boolean().default(true),
  tabSwitchWarnings: z.boolean().default(true),
  fullscreenExitWarnings: z.boolean().default(true),
  camera: z.boolean().default(false),
  microphone: z.boolean().default(false),
  soundMonitoring: z.boolean().default(false),
  soundThreshold: z.coerce.number().int().min(1).max(100).default(60),
  soundMinDurationMs: z.coerce.number().int().min(500).max(60000).default(3000),
  maxWarnings: z.coerce.number().int().min(1).max(20).default(3),
  terminateOnMaxWarnings: z.boolean().default(true),
  oneAttempt: z.boolean().default(true),
  autoFinalizeOnTimeout: z.boolean().default(true),
  focusLossWarnings: z.boolean().default(false),
  networkPolicy: z.enum(["resume", "auto_submit"]).default("resume"),
  networkGraceSeconds: z.coerce.number().int().min(30).max(3600).default(90),
  /** Camera / microphone turned off or disconnected: "warn" only, or submit after the grace period. */
  cameraDisconnectPolicy: z.enum(["warn", "auto_submit"]).default("warn"),
  cameraGraceSeconds: z.coerce.number().int().min(5).max(600).default(10),
  microphoneDisconnectPolicy: z.enum(["warn", "auto_submit"]).default("warn"),
  microphoneGraceSeconds: z.coerce.number().int().min(5).max(600).default(10),
  /** Background audio: first notice after this many seconds of elevated sound, stronger reminder after the second value. */
  audioAlertSeconds: z.coerce.number().int().min(1).max(30).default(2),
  audioSustainSeconds: z.coerce.number().int().min(2).max(60).default(3),
  /** Student-specific watermark over the question area. */
  watermark: z.boolean().default(true),
  /** Only students whose academic profile an administrator confirmed may take the exam. */
  requireVerifiedStudent: z.boolean().default(false),
  /** Fullscreen exams: seconds to return to fullscreen before the exam is submitted. */
  fullscreenGraceSeconds: z.coerce.number().int().min(5).max(120).default(10),
});

export const cameraMonitoringSchema = z
  .object({
    enabled: z.boolean().default(false),
    requireCamera: z.boolean().default(true),
    facePresenceDetection: z.boolean().default(false),
    faceAbsenceGraceSeconds: z.coerce.number().int().min(5).max(300).default(15),
    recoveryConfirmationSeconds: z.coerce.number().int().min(1).max(60).default(5),
    minWarningIntervalSeconds: z.coerce.number().int().min(5).max(600).default(20),
    visibilityWarnings: z.boolean().default(true),
    maxWarnings: z.coerce.number().int().min(1).max(20).default(3),
    autoSubmitOnWarningLimit: z.boolean().default(false),
    countTowardSharedLimit: z.boolean().default(false),
    eventLoggingEnabled: z.boolean().default(true),
    inactivityReminderMinutes: z.coerce.number().int().min(0).max(120).default(10),
    initialReminderSeconds: z.coerce.number().int().min(1).max(30).default(2),
    headOrientationMonitoring: z.boolean().default(false),
    headTurnSeconds: z.coerce.number().int().min(2).max(60).default(5),
    /** After this many seconds of a continuing face/head issue an informational event is recorded. */
    sustainedAlertSeconds: z.coerce.number().int().min(2).max(60).default(3),
  })
  .transform((c) => (c.enabled ? c : { ...c, facePresenceDetection: false, autoSubmitOnWarningLimit: false }));
export type CameraMonitoringSettings = z.infer<typeof cameraMonitoringSchema>;
export const DEFAULT_CAMERA_MONITORING: CameraMonitoringSettings = cameraMonitoringSchema.parse({});

export const examSettingsSchema = z.object({
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(false),
  showTopic: z.boolean().default(false),
  resultRelease: z.enum(RESULT_RELEASE_MODES).default("after_end"),
  resultsReleased: z.boolean().default(false),
  allowAnswerReview: z.boolean().default(false),
  showRanking: z.boolean().default(false),
  /** Students can submit only this many minutes after starting (0 = any time). Automatic submission is unaffected. */
  minSubmitMinutes: z.coerce.number().int().min(0).max(600).default(0),
  security: securitySettingsSchema.default(securitySettingsSchema.parse({})),
  cameraMonitoring: cameraMonitoringSchema.default(DEFAULT_CAMERA_MONITORING),
});

const isoDate = z.coerce.date({ message: "Enter a valid date and time." });

export const examDetailsSchema = z.object({
  title: z.string().trim().min(3, "Enter the examination name (at least 3 characters).").max(200),
  description: z.string().trim().max(4000).default(""),
  category: z.string().trim().max(100).default("Entrance Assessment"),
  academicLevel: z.string().trim().max(60).default(""),
  audience: audienceSchema.default({ category: "any", mode: "open", branchIds: [], years: [], semesters: [], sections: [] }),
  durationMinutes: z.coerce.number().int().min(1, "Duration must be at least 1 minute.").max(600),
  totalQuestions: z.coerce.number().int().min(1, "At least one question is required.").max(500),
  startDate: isoDate,
  endDate: isoDate,
  passingMarks: z.coerce.number().min(0).default(0),
  instructions: z.string().trim().max(8000).default(""),
  /** Scheduling: start right after publishing (for `accessValidityMinutes`) or at a scheduled time. */
  scheduleMode: z.enum(["immediate", "scheduled"]).default("scheduled"),
  accessValidityMinutes: z.coerce.number().int().min(0).max(60 * 24 * 90).default(0),
  timezone: z.string().trim().max(60).refine(isValidTimezone, "Choose a valid time zone.").default("Asia/Kolkata"),
  /** When true, running attempts also end at the exam's end time. */
  hardEnd: z.boolean().default(false),
  templateId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  /** Saved security profile; when set, the server copies that profile's values into settings. */
  securityProfile: z.enum(["proctored", "standard", "practice"]).optional(),
  /** "entrance": made in the Entrance Examination tab. */
  examinationType: z.enum(["normal", "entrance"]).default("normal"),
});

export const examConfigSchema = examDetailsSchema
  .extend({
    subjectDistribution: z
      .array(
        z.object({
          subject: z.enum(SUBJECTS),
          count,
          difficulty: difficultyCountsSchema.nullable().default(null),
          topics: z.array(z.string().max(200)).max(200).default([]),
        }),
      )
      .default([]),
    difficultyDistribution: difficultyCountsSchema.nullable().default(null),
    selection: z
      .object({
        mode: z.enum(["random", "manual"]).default("random"),
        sources: z.array(z.enum(SOURCE_TYPES)).default([]),
        includeNumerical: z.boolean().default(false),
        includeMultipleCorrect: z.boolean().default(false),
        manualQuestionIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(500).default([]),
        avoidRecentDays: z.number().int().min(0).max(365).default(0),
        reuseScope: z.enum(["all", "same_audience"]).default("all"),
        banks: z.array(z.enum(["database", "training_placement"])).max(2).default([]),
        placementCategories: z.array(z.enum(["technical", "non_technical"])).max(2).default([]),
      })
      .default({ mode: "random", sources: [], includeNumerical: false, includeMultipleCorrect: false, manualQuestionIds: [], avoidRecentDays: 0, reuseScope: "all", banks: [], placementCategories: [] }),
    marking: z
      .object({
        correct: z.coerce.number().min(0.25).max(100).default(4),
        incorrect: z.coerce.number().min(0).max(100).default(1),
        unanswered: z.coerce.number().min(-100).max(100).default(0),
        multipleCorrect: z.enum(["exact", "partial"]).default("exact"),
      })
      .default({ correct: 4, incorrect: 1, unanswered: 0, multipleCorrect: "exact" }),
    settings: examSettingsSchema.default(examSettingsSchema.parse({})),
  })
  .superRefine((v, ctx) => {
    if (v.scheduleMode === "immediate" && v.accessValidityMinutes < 5)
      ctx.addIssue({ code: "custom", path: ["accessValidityMinutes"], message: "Access validity must be at least 5 minutes." });
    if (v.endDate <= v.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be after the start date." });
    if (v.selection.mode === "random") {
      const subjectTotal = v.subjectDistribution.reduce((a, s) => a + s.count, 0);
      if (subjectTotal !== v.totalQuestions)
        ctx.addIssue({ code: "custom", path: ["subjectDistribution"], message: `Subject counts add up to ${subjectTotal}, but the exam has ${v.totalQuestions} questions.` });
      v.subjectDistribution.forEach((s, i) => {
        if (s.difficulty) {
          const t = s.difficulty.Easy + s.difficulty.Medium + s.difficulty.Hard;
          if (t !== s.count)
            ctx.addIssue({ code: "custom", path: ["subjectDistribution", i, "difficulty"], message: `${s.subject} difficulty split adds up to ${t}, expected ${s.count}.` });
        }
      });
      if (v.difficultyDistribution) {
        const d = v.difficultyDistribution;
        const t = d.Easy + d.Medium + d.Hard;
        if (t !== v.totalQuestions)
          ctx.addIssue({ code: "custom", path: ["difficultyDistribution"], message: `Difficulty counts add up to ${t}, but the exam has ${v.totalQuestions} questions.` });
      }
    } else if (v.selection.manualQuestionIds.length !== v.totalQuestions) {
      ctx.addIssue({
        code: "custom",
        path: ["selection", "manualQuestionIds"],
        message: `Select exactly ${v.totalQuestions} questions (currently ${v.selection.manualQuestionIds.length}).`,
      });
    }
    const maxMarks = v.totalQuestions * v.marking.correct;
    if (v.passingMarks > maxMarks) ctx.addIssue({ code: "custom", path: ["passingMarks"], message: `Passing marks cannot exceed the total marks (${maxMarks}).` });
  });
export type ExamConfigInput = z.infer<typeof examConfigSchema>;

/** Fields that may still change after an exam is published. */
export const publishedExamPatchSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  description: z.string().trim().max(4000).optional(),
  instructions: z.string().trim().max(8000).optional(),
  category: z.string().trim().max(100).optional(),
  endDate: isoDate.optional(),
  settings: z
    .object({
      resultRelease: z.enum(RESULT_RELEASE_MODES).optional(),
      resultsReleased: z.boolean().optional(),
      allowAnswerReview: z.boolean().optional(),
      showRanking: z.boolean().optional(),
      showTopic: z.boolean().optional(),
    })
    .optional(),
});

/** Schedule edits. Allowed on drafts and on published exams (with restrictions enforced by the service). */
export const examScheduleSchema = z
  .object({
    scheduleMode: z.enum(["immediate", "scheduled"]),
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    accessValidityMinutes: z.coerce.number().int().min(5).max(60 * 24 * 90).optional(),
    timezone: z.string().trim().max(60).refine(isValidTimezone, "Choose a valid time zone."),
    hardEnd: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.scheduleMode === "scheduled") {
      if (!v.startDate || !v.endDate) ctx.addIssue({ code: "custom", path: ["startDate"], message: "Enter both a start and an end time." });
      else if (v.endDate <= v.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "End time must be after the start time." });
    } else if (!v.accessValidityMinutes) ctx.addIssue({ code: "custom", path: ["accessValidityMinutes"], message: "Enter how long the exam stays open." });
  });
export type ExamScheduleInput = z.infer<typeof examScheduleSchema>;

export const replaceQuestionSchema = z.object({
  examQuestionId: z.string().regex(/^[a-f\d]{24}$/i),
  replacementQuestionId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
});

export const examListQuerySchema = z.object({
  status: z.enum(["draft", "published", "scheduled", "active", "expired", "closed", "archived", "all"]).default("all"),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
});
