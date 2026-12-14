import { z } from "zod";
import { ASSET_STATUSES, CODE_LANGUAGES, DIFFICULTY_VALUES, QUESTION_TYPES, SOURCE_TYPES, SUBJECTS, TNP_SUBJECTS, VERIFICATION_STATUSES } from "@/lib/constants";

const csv = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values), z.array(z.enum(values))])
    .optional()
    .transform((v) => (v === undefined ? undefined : Array.isArray(v) ? v : [v]));

export const questionListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  subject: csv(SUBJECTS),
  difficulty: csv(DIFFICULTY_VALUES),
  questionType: csv(QUESTION_TYPES),
  sourceType: csv(SOURCE_TYPES),
  verificationStatus: csv(VERIFICATION_STATUSES),
  assetStatus: csv(ASSET_STATUSES),
  topic: z.string().trim().max(200).optional(),
  language: csv(CODE_LANGUAGES),
  hasIssues: z.enum(["true", "false"]).optional(),
  archived: z.enum(["true", "false"]).optional(),
  bank: z.enum(["database", "training_placement"]).default("database"),
  placementCategory: z.enum(["technical", "non_technical"]).optional(),
  answerStatus: z.enum(["complete", "incomplete"]).optional(),
  sort: z.enum(["createdAt", "-createdAt", "subject", "difficulty", "originalQuestionId"]).default("-createdAt"),
});
export type QuestionListQuery = z.infer<typeof questionListQuerySchema>;

export const questionEditableSchema = z
  .object({
    subject: z.enum(SUBJECTS),
    chapter: z.string().trim().max(200).default(""),
    topic: z.string().trim().max(200).default(""),
    subtopic: z.string().trim().max(200).default(""),
    academicLevel: z.string().trim().max(60).default(""),
    difficulty: z.enum(DIFFICULTY_VALUES),
    questionType: z.enum(QUESTION_TYPES),
    questionText: z.string().trim().min(1, "Question text is required.").max(20000),
    options: z.array(z.string().max(5000)).max(4).default([]),
    correctOption: z.number().int().min(1).max(4).nullable().default(null),
    correctOptions: z.array(z.number().int().min(1).max(4)).max(4).default([]),
    title: z.string().trim().max(200).default(""),
    marks: z.number().min(0).max(100).nullable().default(null),
    negativeMarks: z.number().min(0).max(100).nullable().default(null),
    passageId: z.string().regex(/^[a-f\d]{24}$/i).nullable().default(null),
    language: z.enum(["", ...CODE_LANGUAGES]).default(""),
    numericalAnswer: z.string().trim().max(50).nullable().default(null),
    numericalTolerance: z.number().min(0).max(1000).default(0),
    explanation: z.string().max(20000).default(""),
    questionImages: z.array(z.string().max(500)).max(10).default([]),
    solutionImages: z.array(z.string().max(500)).max(10).default([]),
    originalQuestionId: z.string().trim().max(100).default(""),
    originalSource: z.string().trim().max(300).default(""),
    sourceLicense: z.string().trim().max(300).default(""),
    /** Which bank a new question goes into: Core, or TNP Custom (Technical / Non-Technical). */
    bank: z.enum(["database", "training_placement"]).optional(),
    placementCategory: z.enum(["technical", "non_technical"]).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.bank === "training_placement") {
      if (!v.placementCategory) ctx.addIssue({ code: "custom", path: ["placementCategory"], message: "Choose Technical or Non-Technical." });
      else if (!TNP_SUBJECTS[v.placementCategory].includes(v.subject)) ctx.addIssue({ code: "custom", path: ["subject"], message: `Choose a ${v.placementCategory === "technical" ? "Technical" : "Non-Technical"} subject.` });
    }
    if ((v.questionType === "single_correct" || v.questionType === "multiple_correct") && v.options.length !== 4 && v.options.length !== 3)
      ctx.addIssue({ code: "custom", path: ["options"], message: "Multiple-choice questions need three or four options." });
    if (v.questionType === "single_correct" && v.correctOption && v.correctOption > v.options.length)
      ctx.addIssue({ code: "custom", path: ["correctOption"], message: "The correct answer must be one of the options." });
    if (v.questionType === "multiple_correct" && v.correctOptions.some((i) => i > v.options.length))
      ctx.addIssue({ code: "custom", path: ["correctOptions"], message: "Correct answers must be among the options." });
  });
export type QuestionEditable = z.infer<typeof questionEditableSchema>;
/** How a manually written question is saved. */
export const SAVE_INTENTS = ["draft", "save", "verify"] as const;
export type SaveIntent = (typeof SAVE_INTENTS)[number];

export const questionPatchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), data: questionEditableSchema, intent: z.enum(["draft", "save", "verify"]).optional() }),
  z.object({ action: z.literal("verify"), confirmImages: z.boolean().optional() }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(3, "Give a short reason.").max(500) }),
  z.object({ action: z.literal("reset_review") }),
  z.object({ action: z.literal("archive") }),
  z.object({ action: z.literal("restore") }),
]);

export const bulkActionSchema = z.object({
  ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(500),
  action: z.enum(["verify", "reject", "archive", "restore", "reset_review"]),
  reason: z.string().trim().max(500).optional(),
});
