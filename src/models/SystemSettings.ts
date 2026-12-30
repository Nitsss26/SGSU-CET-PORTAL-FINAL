import { Schema, type InferSchemaType, type Types } from "mongoose";
import { getModel } from "./_util";

/** Single document (key "system") holding institution-wide display settings. */
const SystemSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "system" },
    /** Name of the examination module shown across the portal (sidebar, titles, reports, instructions). */
    moduleName: { type: String, default: "SGSU CET Entrance Cell", trim: true, maxlength: 60 },
    /** Official Geeks of Gurukul logo (uploaded file, never a recreated substitute). */
    gogLogoPath: { type: String, default: null },
    /** The standard B.Tech branches were added once (deleted ones are not re-created). */
    defaultBranchesSeeded: { type: Boolean, default: false },
    /** Normal examination creation is locked; only Entrance examinations can be created. */
    defaultCoursesSeeded: { type: Boolean, default: false },
    /** Courses / entrance exams opened to 12th Appearing students (registration-first workflow). */
    cetV2Migrated: { type: Boolean, default: false },
    /** Partner courses & specializations seeded/updated (B.Tech, BA, BBA, BCA, BSc). */
    cetCoursesV3Migrated: { type: Boolean, default: false },
    /** Automatic discount: every student gets a personal one-time code (e.g. 40 %) applied when booking a slot. */
    cetAutoOffer: {
      enabled: { type: Boolean, default: false },
      percent: { type: Number, default: 40, min: 1, max: 100 },
      expiresAt: { type: Date, default: null },
    },
    /** Self sign-up is closed: student accounts are created only by CET registration + verified payment. */
    publicSignupDisabled: { type: Boolean, default: true },
    normalExamCreationLocked: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);

export type SystemSettingsDoc = InferSchemaType<typeof SystemSettingsSchema> & { _id: Types.ObjectId };
export const SystemSettings = getModel("SystemSettings", SystemSettingsSchema);