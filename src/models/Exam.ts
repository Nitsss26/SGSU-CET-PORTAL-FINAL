import { Schema, type InferSchemaType, type Types } from "mongoose";
import { EXAM_STATUSES, RESULT_RELEASE_MODES, SOURCE_TYPES } from "@/lib/constants";
import { getModel } from "./_util";

const DifficultyCountSchema = new Schema({ Easy: { type: Number, default: 0 }, Medium: { type: Number, default: 0 }, Hard: { type: Number, default: 0 } }, { _id: false });

const SubjectDistributionSchema = new Schema(
  {
    subject: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
    /** Optional subject-specific difficulty split. When set, it must sum to `count`. */
    difficulty: { type: DifficultyCountSchema, default: null },
    topics: { type: [String], default: [] },
  },
  { _id: false },
);

const SecuritySchema = new Schema(
  {
    fullscreen: { type: Boolean, default: true },
    tabSwitchWarnings: { type: Boolean, default: true },
    fullscreenExitWarnings: { type: Boolean, default: true },
    camera: { type: Boolean, default: false },
    microphone: { type: Boolean, default: false },
    soundMonitoring: { type: Boolean, default: false },
    /** Relative level 0–100 computed from browser audio amplitude (not calibrated decibels). */
    soundThreshold: { type: Number, default: 60, min: 1, max: 100 },
    soundMinDurationMs: { type: Number, default: 3000, min: 500, max: 60000 },
    maxWarnings: { type: Number, default: 3, min: 1, max: 20 },
    terminateOnMaxWarnings: { type: Boolean, default: true },
    oneAttempt: { type: Boolean, default: true },
    autoFinalizeOnTimeout: { type: Boolean, default: true },
    /** Count the exam window losing focus (another application in front) as a warning. */
    focusLossWarnings: { type: Boolean, default: false },
    /** Network: "resume" keeps the attempt open while time remains; "auto_submit" finalises it after the grace period without heartbeats. */
    networkPolicy: { type: String, enum: ["resume", "auto_submit"], default: "resume" },
    networkGraceSeconds: { type: Number, default: 90, min: 30, max: 3600 },
    cameraDisconnectPolicy: { type: String, enum: ["warn", "auto_submit"], default: "warn" },
    cameraGraceSeconds: { type: Number, default: 10, min: 5, max: 600 },
    microphoneDisconnectPolicy: { type: String, enum: ["warn", "auto_submit"], default: "warn" },
    microphoneGraceSeconds: { type: Number, default: 10, min: 5, max: 600 },
    audioAlertSeconds: { type: Number, default: 2, min: 1, max: 30 },
    audioSustainSeconds: { type: Number, default: 3, min: 2, max: 60 },
    watermark: { type: Boolean, default: true },
    requireVerifiedStudent: { type: Boolean, default: false },
    fullscreenGraceSeconds: { type: Number, default: 10, min: 5, max: 120 },
  },
  { _id: false },
);

/**
 * AI camera monitoring: on-device face *presence* detection only. No recognition, identity
 * matching, emotion or demographic inference; no images or video are stored or uploaded.
 */
const CameraMonitoringSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    requireCamera: { type: Boolean, default: true },
    facePresenceDetection: { type: Boolean, default: false },
    faceAbsenceGraceSeconds: { type: Number, default: 15, min: 5, max: 300 },
    recoveryConfirmationSeconds: { type: Number, default: 5, min: 1, max: 60 },
    minWarningIntervalSeconds: { type: Number, default: 20, min: 5, max: 600 },
    visibilityWarnings: { type: Boolean, default: true },
    maxWarnings: { type: Number, default: 3, min: 1, max: 20 },
    autoSubmitOnWarningLimit: { type: Boolean, default: false },
    /** When true, camera warnings count towards the shared fullscreen/tab limit instead of their own. */
    countTowardSharedLimit: { type: Boolean, default: false },
    eventLoggingEnabled: { type: Boolean, default: true },
    /** Non-punitive reminder after this many minutes without interaction (0 = off). */
    inactivityReminderMinutes: { type: Number, default: 10, min: 0, max: 120 },
    /** Repositioning reminder ("No Face Detected") after this many seconds of stable absence. */
    initialReminderSeconds: { type: Number, default: 2, min: 1, max: 30 },
    /** Informational head-orientation events (never warnings). */
    headOrientationMonitoring: { type: Boolean, default: false },
    headTurnSeconds: { type: Number, default: 5, min: 2, max: 60 },
    sustainedAlertSeconds: { type: Number, default: 3, min: 2, max: 60 },
  },
  { _id: false },
);

/** Who may take the examination: "open" (e.g. entrance assessments) or restricted to academic groups. Empty list = any. */
export const AudienceSchema = new Schema(
  {
    category: { type: String, enum: ["any", "12th_passed", "college"], default: "any" },
    mode: { type: String, enum: ["open", "restricted"], default: "open" },
    branchIds: { type: [Schema.Types.ObjectId], ref: "Branch", default: [] },
    years: { type: [Number], default: [] },
    semesters: { type: [Number], default: [] },
    sections: { type: [String], default: [] },
  },
  { _id: false },
);

const ExamSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 4000 },
    category: { type: String, default: "Entrance Assessment", maxlength: 100 },
    academicLevel: { type: String, default: "", maxlength: 60 },
    audience: { type: AudienceSchema, default: () => ({ mode: "open" }) },
    durationMinutes: { type: Number, required: true, min: 1, max: 600 },
    totalQuestions: { type: Number, required: true, min: 1, max: 500 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    instructions: { type: String, default: "", maxlength: 8000 },
    subjectDistribution: { type: [SubjectDistributionSchema], default: [] },
    difficultyDistribution: { type: DifficultyCountSchema, default: null },
    selection: {
      mode: { type: String, enum: ["random", "manual"], default: "random" },
      sources: { type: [String], enum: SOURCE_TYPES, default: [] },
      includeNumerical: { type: Boolean, default: false },
      includeMultipleCorrect: { type: Boolean, default: false },
      manualQuestionIds: { type: [Schema.Types.ObjectId], default: [] },
      /** Repeat control: skip questions that appeared in another exam paper generated in the last N days (0 = off). */
      avoidRecentDays: { type: Number, default: 0, min: 0, max: 365 },
      /** "all": any other paper counts; "same_audience": only papers for an overlapping branch/year/semester group. */
      reuseScope: { type: String, enum: ["all", "same_audience"], default: "all" },
      /** Question banks: [] or ["database"] = database bank; "training_placement" adds the placement bank. */
      banks: { type: [String], enum: ["database", "training_placement"], default: [] },
      placementCategories: { type: [String], enum: ["technical", "non_technical"], default: [] },
    },
    marking: {
      correct: { type: Number, default: 4 },
      incorrect: { type: Number, default: 1 },
      unanswered: { type: Number, default: 0 },
      /** Multiple-correct MCQs: "exact" = full marks only for exactly the correct set; "partial" = proportional credit when no wrong option is chosen. */
      multipleCorrect: { type: String, enum: ["exact", "partial"], default: "exact" },
    },
    totalMarks: { type: Number, default: 0 },
    passingMarks: { type: Number, default: 0 },
    settings: {
      shuffleQuestions: { type: Boolean, default: true },
      shuffleOptions: { type: Boolean, default: false },
      showTopic: { type: Boolean, default: false },
      resultRelease: { type: String, enum: RESULT_RELEASE_MODES, default: "after_end" },
      resultsReleased: { type: Boolean, default: false },
      allowAnswerReview: { type: Boolean, default: false },
      minSubmitMinutes: { type: Number, default: 0, min: 0 },
      /** After the exam closes, students see their rank and the ranking list. Off by default. */
      showRanking: { type: Boolean, default: false },
      security: { type: SecuritySchema, default: () => ({}) },
      cameraMonitoring: { type: CameraMonitoringSchema, default: () => ({}) },
    },
    shareToken: { type: String },
    /** Human-readable access code (e.g. SGSU-7K92QF), created at publish and never changed afterwards. */
    accessCode: { type: String },
    /** How the exam was created: "quick" (from saved defaults) or "custom" (the full wizard). */
    generationMode: { type: String, enum: ["quick", "custom"], default: "custom" },
    selectedSubjects: { type: [String], default: [] },
    defaultConfigurationId: { type: Schema.Types.ObjectId, ref: "ExamDefaultConfiguration", default: null },
    /** Copy of the default settings applied by Quick Generate, kept for reference. */
    appliedConfigurationSnapshot: { type: Schema.Types.Mixed, default: null },
    /** Security profile chosen when the exam was created (its values are copied into settings). */
    securityProfile: { type: String, default: "" },
    settingsVersion: { type: Number, default: 0 },
    /** Scheduling. Times are stored in UTC; `timezone` is how they are entered and displayed. */
    timezone: { type: String, default: "Asia/Kolkata", maxlength: 60 },
    /** "immediate": the window opens at publication and lasts `accessValidityMinutes`. */
    scheduleMode: { type: String, enum: ["immediate", "scheduled"], default: "scheduled" },
    accessValidityMinutes: { type: Number, default: 0, min: 0, max: 60 * 24 * 90 },
    /** When set, running attempts end at this time even if their own duration has not elapsed. */
    hardEndAt: { type: Date, default: null },
    templateId: { type: Schema.Types.ObjectId, ref: "ExamTemplate", default: null },
    /** Copy of the template's settings as they were when this exam was created. Never updated afterwards. */
    appliedTemplateSnapshot: { type: Schema.Types.Mixed, default: null },
    /** Publication status (draft / published / closed / archived). Scheduled, Active and Expired are derived from the window. */
    status: { type: String, enum: EXAM_STATUSES, default: "draft" },
    /** Incremented each time a draft paper is regenerated. Frozen at publish. */
    version: { type: Number, default: 0 },
    generatedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    duplicatedFrom: { type: Schema.Types.ObjectId, ref: "Exam", default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    /** "entrance": made in the Entrance Examination tab ("normal" for every older exam). */
    examinationType: { type: String, enum: ["normal", "entrance"], default: "normal" },
    /** Entrance examinations: the blueprint (made with Create Examination) or one slot's paper. */
    entrance: {
      type: new Schema(
        {
          entranceExamId: { type: Schema.Types.ObjectId, ref: "EntranceExam", default: null },
          role: { type: String, enum: ["blueprint", "slot"], default: "blueprint" },
          slotId: { type: Schema.Types.ObjectId, ref: "ExaminationSlot", default: null },
          secondFreezeMinutes: { type: Number, default: 15 },
          thirdFreezeMinutes: { type: Number, default: 20 },
          terminateAfter: { type: Number, default: 5 },
          /** Warnings before termination (the next confirmed violation ends the attempt). No screen freeze. */
          warningsAllowed: { type: Number, default: 10 },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { timestamps: true },
);

ExamSchema.index({ shareToken: 1 }, { unique: true, partialFilterExpression: { shareToken: { $type: "string" } } });
ExamSchema.index({ accessCode: 1 }, { unique: true, partialFilterExpression: { accessCode: { $type: "string" } } });
ExamSchema.index({ status: 1, createdAt: -1 });
ExamSchema.index({ status: 1, startDate: 1, endDate: 1 });
ExamSchema.index({ templateId: 1 }, { partialFilterExpression: { templateId: { $type: "objectId" } } });

export type ExamDoc = InferSchemaType<typeof ExamSchema> & { _id: Types.ObjectId };
export const Exam = getModel("Exam", ExamSchema);