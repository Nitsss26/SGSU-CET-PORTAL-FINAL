import { Schema, type InferSchemaType, type Types } from "mongoose";
import { getModel } from "./_util";

/** Student help desk: issue categories shown in the chatbot and the review form. */
export const SUPPORT_ISSUE_TYPES = [
  "login",
  "credentials",
  "registration",
  "payment",
  "exam_link",
  "slot",
  "camera_microphone",
  "auto_submitted",
  "incorrect_warning",
  "camera_detection",
  "microphone_detection",
  "internet",
  "timer",
  "terminated",
  "reattempt",
  "other",
] as const;
export const SUPPORT_STATUSES = ["open", "in_progress", "waiting_for_student", "resolved", "rejected"] as const;
export const REVIEW_DECISIONS = ["warning_removed", "technical_issue_confirmed", "examination_reinstated", "reattempt_approved", "reattempt_rejected", "more_information_required"] as const;

const SupportTicketSchema = new Schema(
  {
    /** e.g. CET-SUP-2026-00125 */
    ticketId: { type: String, required: true },
    /** null when raised from the login page by someone not signed in. */
    studentId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    registrationId: { type: Schema.Types.ObjectId, ref: "CetRegistration", default: null },
    examinationId: { type: Schema.Types.ObjectId, ref: "Exam", default: null },
    slotId: { type: Schema.Types.ObjectId, ref: "ExaminationSlot", default: null },
    attemptId: { type: Schema.Types.ObjectId, ref: "Attempt", default: null },
    issueType: { type: String, enum: SUPPORT_ISSUE_TYPES, required: true },
    /** support = general help; review = warning / auto-submission review; reattempt = reattempt request. */
    kind: { type: String, enum: ["support", "review", "reattempt"], default: "support" },
    subject: { type: String, default: "", maxlength: 160 },
    issueDescription: { type: String, required: true, maxlength: 4000 },
    /** Details typed by a student who is not signed in (never trusted to identify an account). */
    contact: {
      name: { type: String, default: "" },
      email: { type: String, default: "", lowercase: true, trim: true },
      mobile: { type: String, default: "" },
      applicationNumber: { type: String, default: "" },
    },
    priority: { type: String, enum: ["low", "normal", "high"], default: "normal" },
    status: { type: String, enum: SUPPORT_STATUSES, default: "open" },
    /** Admin decision for review / reattempt requests. Never set automatically. */
    decision: { type: String, enum: [...REVIEW_DECISIONS, null], default: null },
    decisionRemarks: { type: String, default: "" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    assignedAdminId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    resolvedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
SupportTicketSchema.index({ ticketId: 1 }, { unique: true });
SupportTicketSchema.index({ studentId: 1, createdAt: -1 });
SupportTicketSchema.index({ status: 1, createdAt: -1 });
export type SupportTicketDoc = InferSchemaType<typeof SupportTicketSchema> & { _id: Types.ObjectId };
export const SupportTicket = getModel("SupportTicket", SupportTicketSchema);

const SupportMessageSchema = new Schema(
  {
    ticketId: { type: Schema.Types.ObjectId, ref: "SupportTicket", required: true },
    /** internal = admin note, never shown to the student. */
    senderType: { type: String, enum: ["student", "admin", "internal", "system"], required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    message: { type: String, required: true, maxlength: 4000 },
  },
  { timestamps: true },
);
SupportMessageSchema.index({ ticketId: 1, createdAt: 1 });
export const SupportMessage = getModel("SupportMessage", SupportMessageSchema);

/** Official support contact shown to students (one document). */
const SupportSettingsSchema = new Schema(
  {
    key: { type: String, default: "default" },
    supportContactName: { type: String, default: "SGSU CET Entrance Cell", maxlength: 120 },
    officialPhoneNumber: { type: String, default: "7880100790", maxlength: 30 },
    officialEmail: { type: String, default: "", maxlength: 200 },
    workingHours: { type: String, default: "Monday–Saturday, 9:00 AM – 6:00 PM", maxlength: 120 },
    phoneSupportEnabled: { type: Boolean, default: true },
    emailSupportEnabled: { type: Boolean, default: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);
SupportSettingsSchema.index({ key: 1 }, { unique: true });
export const SupportSettings = getModel("SupportSettings", SupportSettingsSchema);
