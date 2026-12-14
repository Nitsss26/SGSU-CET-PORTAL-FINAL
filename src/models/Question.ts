import { Schema, type InferSchemaType, type Types } from "mongoose";
import { ASSET_STATUSES, CODE_LANGUAGES, CODE_VERIFICATION_METHODS, DIFFICULTY_VALUES, QUESTION_TYPES, SOURCE_TYPES, VERIFICATION_STATUSES } from "@/lib/constants";
import { getModel } from "./_util";

const QuestionSchema = new Schema(
  {
    originalQuestionId: { type: String, default: "" },
    subject: { type: String, required: true },
    chapter: { type: String, default: "" },
    topic: { type: String, default: "" },
    subtopic: { type: String, default: "" },
    academicLevel: { type: String, default: "" },
    difficulty: { type: String, enum: DIFFICULTY_VALUES, default: "Unclassified" },
    originalDifficulty: { type: String, default: "" },
    questionType: { type: String, enum: QUESTION_TYPES, required: true },
    questionText: { type: String, required: true },
    options: { type: [String], default: [] },
    /** 1-based index of the correct option for single-correct MCQs. */
    correctOption: { type: Number, default: null },
    /** 1-based indexes of every correct option (multiple-correct MCQs). */
    correctOptions: { type: [Number], default: [] },
    /** Optional short title shown in the bank (not to students). */
    title: { type: String, default: "", maxlength: 200 },
    /** Suggested marks for this question (the examination's marking scheme is what scores attempts). */
    marks: { type: Number, default: null },
    negativeMarks: { type: Number, default: null },
    /** Paragraph-based questions: the shared passage this question belongs to. */
    passageId: { type: Schema.Types.ObjectId, ref: "Passage", default: null },
    /** Contributor uploads and AI drafts stay out of examinations until an administrator verifies them. */
    reviewRequired: { type: Boolean, default: false },
    submittedAt: { type: Date, default: null },
    numericalAnswer: { type: String, default: null },
    numericalTolerance: { type: Number, default: 0 },
    explanation: { type: String, default: "" },
    questionImages: { type: [String], default: [] },
    solutionImages: { type: [String], default: [] },
    sourceType: { type: String, enum: SOURCE_TYPES, required: true },
    sourceFile: { type: String, default: "" },
    sourceKey: { type: String, default: "" },
    originalSource: { type: String, default: "" },
    sourceExam: { type: String, default: "" },
    sourceLicense: { type: String, default: "" },
    /** Programming language of the code shown in a Coding question ("" for other subjects). */
    language: { type: String, enum: ["", ...CODE_LANGUAGES], default: "" },
    /** How the answer key was machine-verified (Coding bank). */
    codeVerification: {
      type: new Schema(
        {
          method: { type: String, enum: CODE_VERIFICATION_METHODS, required: true },
          language: { type: String, default: "" },
          toolchain: { type: String, default: "" },
          verifiedAt: { type: String, default: "" },
          expectedOutput: { type: String, default: "" },
        },
        { _id: false },
      ),
      default: null,
    },
    /** Which bank the question belongs to. Older documents without the field are in the database bank. */
    bank: { type: String, enum: ["database", "training_placement"], default: "database" },
    /** Training & Placement bank only. */
    placementCategory: { type: String, enum: ["", "technical", "non_technical"], default: "" },
    /** "complete": a trusted answer key exists; "incomplete": excluded from scored exams until an answer is found. */
    answerStatus: { type: String, enum: ["complete", "incomplete"], default: "complete" },
    answerSource: { type: String, enum: ["uploaded", "ai_generated", "manual", ""], default: "" },
    /** 0–1 confidence of the automatic topic assignment (Training & Placement uploads). */
    topicConfidence: { type: Number, default: null },
    contentHash: { type: String, required: true },
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: "pending" },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: "" },
    assetStatus: { type: String, enum: ASSET_STATUSES, default: "none" },
    missingAssets: { type: [String], default: [] },
    issues: { type: [String], default: [] },
    /** Provenance of reviewer changes, e.g. "Answer key solved by AI reviewer (Claude)". */
    curationNotes: { type: [String], default: [] },
    importBatchId: { type: Schema.Types.ObjectId, ref: "ImportBatch", default: null },
    archived: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);

QuestionSchema.index({ contentHash: 1 }, { unique: true });
QuestionSchema.index({ sourceKey: 1 }, { partialFilterExpression: { sourceKey: { $gt: "" } } });
// Exam generator: eligible questions per subject/difficulty.
QuestionSchema.index({ archived: 1, verificationStatus: 1, subject: 1, difficulty: 1, questionType: 1, assetStatus: 1 });
QuestionSchema.index({ archived: 1, subject: 1, topic: 1 });
QuestionSchema.index({ bank: 1, placementCategory: 1, subject: 1, topic: 1, difficulty: 1 });
QuestionSchema.index({ subject: 1, language: 1 });
QuestionSchema.index({ archived: 1, sourceType: 1 });
QuestionSchema.index({ archived: 1, createdAt: -1 });
QuestionSchema.index({ originalQuestionId: 1 });
QuestionSchema.index({ passageId: 1 });
QuestionSchema.index({ createdBy: 1, createdAt: -1 });

export type QuestionDoc = InferSchemaType<typeof QuestionSchema> & { _id: Types.ObjectId };
export const Question = getModel("Question", QuestionSchema);
