import { Schema, type InferSchemaType, type Types } from "mongoose";
import { ROLES } from "@/lib/constants";
import { getModel } from "./_util";

const UserSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    mobile: { type: String, trim: true, maxlength: 20, default: "" },
    /** "12th_passed" or "college" (null for accounts created before categories existed). */
    academicCategory: { type: String, enum: ["12th_passed", "college", null], default: null },
    /** 12th-passed students: year of passing class 12. */
    passingYear12: { type: Number, min: 1990, max: 2100, default: null },
    /** Enrollment / roll number entered at sign-up (unique among students). */
    enrollmentNumber: { type: String, trim: true, maxlength: 40 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, default: "STUDENT" },
    studentId: { type: String },
    academicLevel: { type: String, trim: true, maxlength: 60, default: "" },
    institutionName: { type: String, trim: true, maxlength: 200, default: "" },
    /** University academic profile used for restricted examinations. Only confirmed (verified) profiles count. */
    academicProfile: {
      type: new Schema(
        {
          /** Mirrors User.academicCategory so eligibility reads one object. */
          category: { type: String, enum: ["12th_passed", "college", null], default: null },
          program: { type: String, trim: true, maxlength: 80, default: "" },
          branchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null },
          academicYear: { type: Number, min: 1, max: 6, default: null },
          semester: { type: Number, min: 1, max: 18, default: null },
          admissionYear: { type: Number, min: 1990, max: 2100, default: null },
          section: { type: String, trim: true, uppercase: true, maxlength: 10, default: "" },
          verified: { type: Boolean, default: false },
          verifiedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
          verifiedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    status: { type: String, enum: ["active", "disabled"], default: "active" },
    /** CET students: Login ID (e.g. SGSUCET202600001) issued after a verified payment. */
    loginId: { type: String, trim: true, uppercase: true },
    passwordResetRequired: { type: Boolean, default: false },
    temporaryCredentialExpiresAt: { type: Date, default: null },
    credentialsIssuedAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    /** Super admin: full access, sees administrators' passwords and their activity. */
    isSuperAdmin: { type: Boolean, default: false },
    /** Administrators only: password kept encrypted (AES-256-GCM) so the super admin can read it. Never for students. */
    passwordVault: { type: String, default: null, select: false },
    passwordChangedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lastLoginAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: null },
  },
  { timestamps: true },
);

UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ studentId: 1 }, { unique: true, partialFilterExpression: { studentId: { $type: "string" } } });
UserSchema.index({ enrollmentNumber: 1 }, { unique: true, partialFilterExpression: { enrollmentNumber: { $type: "string" } } });
UserSchema.index({ loginId: 1 }, { unique: true, partialFilterExpression: { loginId: { $type: "string" } } });
UserSchema.index({ role: 1, createdAt: -1 });
UserSchema.index({ "academicProfile.branchId": 1, "academicProfile.semester": 1 });

export type UserDoc = InferSchemaType<typeof UserSchema> & { _id: Types.ObjectId };
export const User = getModel("User", UserSchema);