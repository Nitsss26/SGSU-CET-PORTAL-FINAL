import { z } from "zod";
import { ACADEMIC_LEVELS } from "@/lib/constants";

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be at most 128 characters.")
  .regex(/[A-Za-z]/, "Password must contain a letter.")
  .regex(/\d/, "Password must contain a number.");

export const mobileSchema = z
  .string()
  .trim()
  .regex(/^\+?\d[\d\s-]{8,14}\d$/, "Enter a valid mobile number.");

export const profileFields = {
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  mobile: mobileSchema,
  academicLevel: z.enum(ACADEMIC_LEVELS, { message: "Select your academic level." }),
  institutionName: z.string().trim().max(200),
};

const thisYear = new Date().getFullYear();
const optionalText = (max: number) => z.string().trim().max(max).optional().default("");
export const signupSchema = z
  .object({
    fullName: profileFields.fullName,
    mobile: profileFields.mobile,
    email: emailSchema,
    /** "12th_passed" or "college" – decides which exams the student can see. */
    academicCategory: z.enum(["12th_passed", "college"], { message: "Select your academic category." }),
    /** Enrollment or roll number (required for college students; optional for 12th-passed students). */
    enrollmentNumber: z
      .string()
      .trim()
      .max(40, "Keep it under 40 characters.")
      .refine((v) => v === "" || /^[A-Za-z0-9][A-Za-z0-9/._-]*$/.test(v), "Use letters, numbers, / . _ or - only.")
      .transform((v) => v.toUpperCase())
      .optional()
      .default(""),
    password: passwordSchema,
    confirmPassword: z.string(),
    /** 12th passed: year of passing class 12. */
    passingYear12: z.union([z.literal(""), z.coerce.number().int().min(1990, "Enter a valid year.").max(thisYear + 1, "Enter a valid year.")]).optional(),
    /** School (12th passed) or college name – optional. */
    institutionName: optionalText(200),
    /** College: branch and current year (1–4) are required; admission year is optional. */
    branchId: z.union([z.string().regex(/^[a-f\d]{24}$/i, "Select your branch."), z.literal("")]).optional(),
    academicYear: z.union([z.literal(""), z.coerce.number().int().min(1, "Select your current year.").max(4, "Select your current year.")]).optional(),
    admissionYear: z.union([z.literal(""), z.coerce.number().int().min(1990).max(thisYear + 1)]).optional(),
    /** Older clients still send these; they are ignored for eligibility. */
    academicLevel: z.string().trim().max(60).optional(),
    semester: z.unknown().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match." });
    if (v.academicCategory === "12th_passed") {
      if (!v.passingYear12) ctx.addIssue({ code: "custom", path: ["passingYear12"], message: "Enter the year you passed class 12." });
    } else if (v.academicCategory === "college") {
      if (!v.enrollmentNumber || v.enrollmentNumber.length < 3) ctx.addIssue({ code: "custom", path: ["enrollmentNumber"], message: "Enter your enrollment or roll number." });
      if (!v.branchId) ctx.addIssue({ code: "custom", path: ["branchId"], message: "Select your branch." });
      if (!v.academicYear) ctx.addIssue({ code: "custom", path: ["academicYear"], message: "Select your current year." });
    }
  });
export type SignupInput = z.infer<typeof signupSchema>;
export type SignupFormValues = z.input<typeof signupSchema>;

export const loginSchema = z.object({
  /** Email address, or a CET Login ID (e.g. SGSUCET202600001). */
  email: z.string().trim().min(3, "Enter your email or Login ID.").max(200).refine((v) => (v.includes("@") ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) : /^[A-Za-z0-9]{6,40}$/.test(v)), "Enter a valid email address or Login ID."),
  password: z.string().min(1, "Enter your password.").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ token: z.string().min(20).max(200), password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

export const profileUpdateSchema = z.object(profileFields);

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password."), password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

/** Only same-origin relative paths are accepted as post-login destinations (prevents open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/^\/(api|_next)\//.test(next)) return fallback;
  return next;
}
