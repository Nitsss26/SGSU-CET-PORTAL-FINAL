import { Schema, type InferSchemaType, type Types } from "mongoose";
import { getModel } from "./_util";

/* ----------------------------- Course management ---------------------------- */
const CourseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    /** Examination track used for every registration for this course (Admin-configured, never inferred). */
    category: { type: String, enum: ["technical", "non_technical"], required: true },
    degreeLevel: { type: String, enum: ["UG", "PG"], default: "UG" },
    branches: { type: [{ name: { type: String, required: true, trim: true, maxlength: 100 }, _id: false }], default: [] },
    /** Current qualifications that may apply: "12th_passed", "graduate", "college". */
    eligibleQualifications: { type: [String], default: ["12th_passed"] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
CourseSchema.index({ code: 1 }, { unique: true });
export type CourseDoc = InferSchemaType<typeof CourseSchema> & { _id: Types.ObjectId };
export const Course = getModel("Course", CourseSchema);

/* --------------------------- Entrance examination --------------------------- */
const SlotTemplateSchema = new Schema({ start: { type: String, required: true }, end: { type: String, required: true }, capacity: { type: Number, default: null, min: 1, max: 100000 } }, { _id: false }); // null = no seat limit

const EntranceExamSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, enum: ["technical", "non_technical"], required: true },
    courseIds: { type: [Schema.Types.ObjectId], ref: "Course", default: [] },
    targetCategories: { type: [String], default: ["12th_passed", "college", "graduate"] },
    /** Calendar dates in Asia/Kolkata (YYYY-MM-DD). */
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    /** "specific": only these dates (YYYY-MM-DD); "range": every day from startDate to endDate. */
    dateMode: { type: String, enum: ["range", "specific"], default: "range" },
    examDates: { type: [String], default: [] },
    registrationStart: { type: Date, required: true },
    registrationEnd: { type: Date, required: true },
    slots: { type: [SlotTemplateSchema], default: [] },
    fee: { type: Number, default: 500, min: 0 },
    reminderHour: { type: Number, default: 8, min: 0, max: 23 },
    /** Warnings shown before termination: the next confirmed violation after the last warning ends the attempt. No screen freeze. */
    warningsAllowed: { type: Number, default: 10, min: 1, max: 50 },
    /** Students upload a photograph and an approved identity document before starting. */
    requireDocuments: { type: Boolean, default: true },
    /** Notice shown above the score on the result page. */
    resultNotice: { type: String, default: "Your personal interview will commence soon.", maxlength: 300 },
    /** Retired (screen freezes were removed); kept only so older records still load. */
    freezePolicy: {
      secondFreezeMinutes: { type: Number, default: 15, min: 1, max: 120 },
      thirdFreezeMinutes: { type: Number, default: 20, min: 1, max: 120 },
      terminateAfter: { type: Number, default: 5 },
    },
    /** The draft exam made with Create Examination: subjects, difficulty, marking, security… */
    baseExamId: { type: Schema.Types.ObjectId, ref: "Exam", required: true },
    allowReuse: { type: Boolean, default: false },
    generationReport: { type: Schema.Types.Mixed, default: null },
    status: { type: String, enum: ["draft", "published", "closed"], default: "draft" },
    publishedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
EntranceExamSchema.index({ baseExamId: 1 }, { unique: true });
export type EntranceExamDoc = InferSchemaType<typeof EntranceExamSchema> & { _id: Types.ObjectId };
export const EntranceExam = getModel("EntranceExam", EntranceExamSchema);

/** One record per date × slot. Its question paper is the slot's own Exam (examId). */
const ExaminationSlotSchema = new Schema(
  {
    entranceExamId: { type: Schema.Types.ObjectId, ref: "EntranceExam", required: true },
    examId: { type: Schema.Types.ObjectId, ref: "Exam", default: null },
    date: { type: String, required: true },
    start: { type: String, required: true },
    end: { type: String, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    /** null = no seat limit. */
    capacity: { type: Number, default: null, min: 1 },
    reservedSeats: { type: Number, default: 0, min: 0 },
    confirmedBookings: { type: Number, default: 0, min: 0 },
    overlap: { type: Schema.Types.Mixed, default: null },
    status: { type: String, enum: ["draft", "open", "closed"], default: "draft" },
  },
  { timestamps: true },
);
ExaminationSlotSchema.index({ entranceExamId: 1, startAt: 1 }, { unique: true });
export type ExaminationSlotDoc = InferSchemaType<typeof ExaminationSlotSchema> & { _id: Types.ObjectId };
export const ExaminationSlot = getModel("ExaminationSlot", ExaminationSlotSchema);

/* ------------------------------- Registration ------------------------------- */
const CetRegistrationSchema = new Schema(
  {
    applicationNumber: { type: String, required: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    fatherName: { type: String, required: true, trim: true, maxlength: 120 },
    motherName: { type: String, trim: true, maxlength: 120, default: "" },
    dateOfBirth: { type: String, required: true },
    gender: { type: String, default: "" },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    mobile: { type: String, required: true, trim: true, maxlength: 15 },
    guardianMobile: { type: String, default: "" },
    address: { line: { type: String, default: "" }, city: { type: String, default: "" }, district: { type: String, default: "" }, state: { type: String, default: "" }, pin: { type: String, default: "" } },
    /** "12th_appearing" | "12th_passed" (older records: "college" | "graduate"). */
    qualification: { type: String, required: true },
    academic: { type: Schema.Types.Mixed, default: {} },
    preferredCourseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    preferredCourseName: { type: String, default: "" },
    preferredBranch: { type: String, default: "" },
    examinationType: { type: String, enum: ["technical", "non_technical"], required: true },
    /** Chosen by the student after login (null until a slot is booked). */
    entranceExamId: { type: Schema.Types.ObjectId, ref: "EntranceExam", default: null },
    slotId: { type: Schema.Types.ObjectId, ref: "ExaminationSlot", default: null },
    examId: { type: Schema.Types.ObjectId, ref: "Exam", default: null },
    /**
     * registered → (slot held) payment_pending → confirmed. paid_slot_pending = paid but the slot could not be confirmed
     * (admin resolves it). payment_failed / cancelled: older records only.
     */
    status: { type: String, enum: ["registered", "payment_pending", "confirmed", "paid_slot_pending", "payment_failed", "cancelled"], default: "registered" },
    paymentStatus: { type: String, enum: ["pending", "successful", "failed", "cancelled"], default: "pending" },
    reservationExpiresAt: { type: Date, default: null },
    seatHeld: { type: Boolean, default: false },
    /** Hash of a per-application secret (older payment-page links). Always set, unique. */
    accessTokenHash: { type: String, required: true },
    /** Admin-assigned discount on the examination fee (0–100 %). */
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    discountReason: { type: String, default: "" },
    discountBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    /** Discount code applied by the student at checkout (the higher of this and the admin discount is used). */
    couponId: { type: Schema.Types.ObjectId, ref: "DiscountCode", default: null },
    couponCode: { type: String, default: null },
    couponPercent: { type: Number, default: 0, min: 0, max: 100 },
    couponEntranceId: { type: Schema.Types.ObjectId, ref: "EntranceExam", default: null },
    /** Wrong codes in a row; after 5 the student waits 15 minutes. */
    couponFailures: { type: Number, default: 0 },
    couponLockedUntil: { type: Date, default: null },
    /** Login credentials emailed at registration (before payment). */
    credentialsIssuedAt: { type: Date, default: null },
    /** Every preferred-course change (never overwritten). */
    courseChanges: {
      type: [
        new Schema(
          {
            fromCourseId: { type: Schema.Types.ObjectId, ref: "Course" },
            fromCourse: { type: String, default: "" },
            fromBranch: { type: String, default: "" },
            fromCategory: { type: String, default: "" },
            toCourseId: { type: Schema.Types.ObjectId, ref: "Course" },
            toCourse: { type: String, default: "" },
            toBranch: { type: String, default: "" },
            toCategory: { type: String, default: "" },
            by: { type: String, enum: ["student", "admin"], default: "student" },
            byUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
            at: { type: Date, default: Date.now },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    studentId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    loginId: { type: String, default: null },
    entryTokenHash: { type: String, default: null },
    entryLinkCreatedAt: { type: Date, default: null },
    admitCardGeneratedAt: { type: Date, default: null },
    confirmedAt: { type: Date, default: null },
    /** Admin moved the student to another slot (e.g. after a technical problem). Newest last. */
    reschedules: {
      type: [
        new Schema(
          {
            fromSlotId: { type: Schema.Types.ObjectId, ref: "ExaminationSlot" },
            toSlotId: { type: Schema.Types.ObjectId, ref: "ExaminationSlot" },
            fromExamId: { type: Schema.Types.ObjectId, ref: "Exam" },
            reason: { type: String, default: "" },
            by: { type: Schema.Types.ObjectId, ref: "User" },
            at: { type: Date, default: Date.now },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);
CetRegistrationSchema.index({ applicationNumber: 1 }, { unique: true });
CetRegistrationSchema.index({ accessTokenHash: 1 }, { unique: true });
CetRegistrationSchema.index({ entryTokenHash: 1 }, { unique: true, partialFilterExpression: { entryTokenHash: { $type: "string" } } });
CetRegistrationSchema.index({ email: 1, entranceExamId: 1 });
CetRegistrationSchema.index({ studentId: 1 });
CetRegistrationSchema.index({ slotId: 1, status: 1 });
export type CetRegistrationDoc = InferSchemaType<typeof CetRegistrationSchema> & { _id: Types.ObjectId };
export const CetRegistration = getModel("CetRegistration", CetRegistrationSchema);

const CetPaymentSchema = new Schema(
  {
    registrationId: { type: Schema.Types.ObjectId, ref: "CetRegistration", required: true },
    studentId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    entranceExamId: { type: Schema.Types.ObjectId, ref: "EntranceExam", required: true },
    /** Final amount charged (after discount). */
    amount: { type: Number, required: true },
    originalAmount: { type: Number, default: null },
    discountPercent: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    couponCode: { type: String, default: null },
    slotId: { type: Schema.Types.ObjectId, ref: "ExaminationSlot", default: null },
    provider: { type: String, enum: ["mock", "razorpay", "cashfree", "waived"], default: "mock" },
    reference: { type: String, required: true },
    /** Razorpay order / payment ids (null for mock payments). */
    orderId: { type: String, default: null },
    paymentId: { type: String, default: null },
    status: { type: String, enum: ["created", "success", "failed", "cancelled"], required: true },
    isTest: { type: Boolean, default: true },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
CetPaymentSchema.index({ reference: 1 }, { unique: true });
CetPaymentSchema.index({ registrationId: 1, createdAt: -1 });
export const CetPayment = getModel("CetPayment", CetPaymentSchema);

/** Email log. Never stores passwords or links containing secrets. */
const EmailNotificationSchema = new Schema(
  {
    registrationId: { type: Schema.Types.ObjectId, ref: "CetRegistration", default: null },
    studentId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    to: { type: String, required: true },
    type: { type: String, enum: ["registration", "payment_success", "credentials", "slot_confirmation", "admit_card", "reminder", "password_reset", "result", "reschedule", "payment_reminder", "document"], required: true },
    subject: { type: String, required: true },
    examId: { type: Schema.Types.ObjectId, ref: "Exam", default: null },
    slotId: { type: Schema.Types.ObjectId, ref: "ExaminationSlot", default: null },
    status: { type: String, enum: ["pending", "processing", "sent", "failed", "retrying"], default: "pending" },
    providerMessageId: { type: String, default: null },
    sentAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
    retryCount: { type: Number, default: 0 },
    /** Prevents duplicates (e.g. one reminder per registration). */
    dedupeKey: { type: String, default: null },
  },
  { timestamps: true },
);
EmailNotificationSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } });
EmailNotificationSchema.index({ registrationId: 1, createdAt: -1 });
export const EmailNotification = getModel("EmailNotification", EmailNotificationSchema);

/**
 * Photograph / identity document uploaded before the examination. The file itself is encrypted (AES-256-GCM) and
 * kept in a private GridFS bucket; only this reference and its review status are stored here. No Aadhaar numbers.
 */
const StudentDocumentSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    registrationId: { type: Schema.Types.ObjectId, ref: "CetRegistration", default: null },
    kind: { type: String, enum: ["photo", "identity"], required: true },
    /** identity: masked_aadhaar (only the Aadhaar card is accepted) */
    documentType: { type: String, default: "" },
    fileId: { type: Schema.Types.ObjectId, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    sha256: { type: String, required: true },
    consentAt: { type: Date, required: true },
    status: { type: String, enum: ["uploaded", "verified", "rejected", "reupload_requested"], default: "uploaded" },
    remarks: { type: String, default: "" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    /** Replaced by a newer upload (kept for audit, file deleted). */
    replaced: { type: Boolean, default: false },
  },
  { timestamps: true },
);
StudentDocumentSchema.index({ studentId: 1, kind: 1, replaced: 1, createdAt: -1 });
export type StudentDocumentDoc = InferSchemaType<typeof StudentDocumentSchema> & { _id: Types.ObjectId };
export const StudentDocument = getModel("StudentDocument", StudentDocumentSchema);

/* ------------------------------ Discount codes ------------------------------ */
/**
 * "common": one code many students use (e.g. MERIT50), limited by maxUses / expiry.
 * "single": one-time code for exactly one student (generated in batches).
 */
const DiscountCodeSchema = new Schema(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    kind: { type: String, enum: ["common", "single"], required: true },
    percent: { type: Number, required: true, min: 1, max: 100 },
    /** null = every entrance examination. */
    entranceExamId: { type: Schema.Types.ObjectId, ref: "EntranceExam", default: null },
    /** null = unlimited (common codes only); 1 for single-use codes. */
    maxUses: { type: Number, default: null, min: 1 },
    usedCount: { type: Number, default: 0 },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    note: { type: String, default: "" },
    batchId: { type: String, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);
DiscountCodeSchema.index({ code: 1 }, { unique: true });
DiscountCodeSchema.index({ batchId: 1 });
export const DiscountCode = getModel("DiscountCode", DiscountCodeSchema);