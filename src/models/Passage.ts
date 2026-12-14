import { Schema, type InferSchemaType, type Types } from "mongoose";
import { getModel } from "./_util";

/**
 * Reading passage / paragraph shared by several questions. Questions link to it through
 * Question.passageId; examination papers keep a copy of the text with each question.
 */
const PassageSchema = new Schema(
  {
    title: { type: String, trim: true, maxlength: 200, default: "" },
    text: { type: String, required: true, maxlength: 20000 },
    images: { type: [String], default: [] },
    subject: { type: String, required: true },
    topic: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true },
);
PassageSchema.index({ subject: 1, topic: 1, createdAt: -1 });

export type PassageDoc = InferSchemaType<typeof PassageSchema> & { _id: Types.ObjectId };
export const Passage = getModel("Passage", PassageSchema);
