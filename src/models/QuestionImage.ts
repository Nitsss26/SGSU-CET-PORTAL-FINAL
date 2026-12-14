import { Schema, type InferSchemaType, type Types } from "mongoose";
import { getModel } from "./_util";

/**
 * Diagram uploaded from the question editor (question or solution). Stored in MongoDB so it works
 * the same locally and on serverless hosting; served by /api/images/[id].
 */
const QuestionImageSchema = new Schema(
  {
    data: { type: Buffer, required: true },
    mime: { type: String, required: true, enum: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"] },
    size: { type: Number, required: true },
    filename: { type: String, default: "", maxlength: 200 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export type QuestionImageDoc = InferSchemaType<typeof QuestionImageSchema> & { _id: Types.ObjectId };
export const QuestionImage = getModel("QuestionImage", QuestionImageSchema);
