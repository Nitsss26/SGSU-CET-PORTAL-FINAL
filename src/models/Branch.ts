import { Schema, type InferSchemaType, type Types } from "mongoose";
import { getModel } from "./_util";

/**
 * A university branch (e.g. a B.Tech specialisation). Only branches created or imported by the
 * CET Entrance Cell exist; inactive branches stay on old records but cannot be newly assigned.
 */
const BranchSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    department: { type: String, trim: true, maxlength: 120, default: "" },
    program: { type: String, trim: true, maxlength: 80, default: "" },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    /** Programme structure: standard is 4 years × 2 semesters. */
    durationYears: { type: Number, default: 4, min: 1, max: 6 },
    semestersPerYear: { type: Number, default: 2, min: 1, max: 3 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);

BranchSchema.index({ code: 1 }, { unique: true });
BranchSchema.index({ status: 1, name: 1 });

export type BranchDoc = InferSchemaType<typeof BranchSchema> & { _id: Types.ObjectId };
export const Branch = getModel("Branch", BranchSchema);
