import { Schema, type InferSchemaType, type Types } from "mongoose";
import { EVENT_ACTIONS, INTEGRITY_EVENT_CATEGORIES, INTEGRITY_EVENT_TYPES } from "@/lib/constants";
import { getModel } from "./_util";

const IntegrityEventSchema = new Schema(
  {
    attemptId: { type: Schema.Types.ObjectId, ref: "Attempt", required: true },
    examId: { type: Schema.Types.ObjectId, ref: "Exam", required: true },
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    eventType: { type: String, enum: INTEGRITY_EVENT_TYPES, required: true },
    /** Client-generated id; a unique index makes event delivery idempotent. */
    clientEventId: { type: String, required: true },
    timestamp: { type: Date, required: true },
    receivedAt: { type: Date, default: Date.now },
    category: { type: String, enum: INTEGRITY_EVENT_CATEGORIES, default: null },
    /** How long the condition lasted (e.g. face not visible), when known. */
    durationMs: { type: Number, default: null },
    /** Detector state at the time ("no_face", "unclear", "visible", "unavailable"...). */
    detectionStatus: { type: String, default: null, maxlength: 40 },
    actionTaken: { type: String, enum: EVENT_ACTIONS, default: "none" },
    /** Which counter a warning was added to, so a dismissed warning can be taken back. */
    countedIn: { type: String, enum: ["shared", "camera", null], default: null },
    /** Retention: removed automatically after this date (INTEGRITY_EVENT_RETENTION_DAYS). */
    expiresAt: { type: Date, default: null },
    countedAsWarning: { type: Boolean, default: false },
    warningNumber: { type: Number, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    reviewStatus: { type: String, enum: ["pending", "informational", "reviewed", "dismissed", "flagged"], default: "pending" },
    reviewNote: { type: String, default: "" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);

IntegrityEventSchema.index({ attemptId: 1, clientEventId: 1 }, { unique: true });
IntegrityEventSchema.index({ examId: 1, timestamp: -1 });
IntegrityEventSchema.index({ attemptId: 1, timestamp: 1 });
IntegrityEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { expiresAt: { $type: "date" } } });

export type IntegrityEventDoc = InferSchemaType<typeof IntegrityEventSchema> & { _id: Types.ObjectId };
export const IntegrityEvent = getModel("IntegrityEvent", IntegrityEventSchema);
