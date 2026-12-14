import "server-only";
import { sealPassword } from "@/lib/admin-vault";
import { withInstitution } from "@/lib/branding";
import { Types } from "mongoose";
import { Branch, User, Session, PasswordResetToken, nextSequence, audit } from "@/models";
import { generateToken, hashPassword, hashToken, verifyPassword } from "@/lib/auth";
import { AppError, conflict } from "@/lib/errors";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import type { SignupInput } from "@/lib/validation/auth";
import { getBranding } from "./system-settings.service";

const RESET_TTL_MINUTES = 60;
let dummyHash: Promise<string> | null = null;
/** Hash used to keep response timing similar for unknown emails and wrong passwords. */
const getDummyHash = () => (dummyHash ??= hashPassword(generateToken(12)));

export async function generateStudentId(): Promise<string> {
  const year = new Date().getFullYear();
  const seq = await nextSequence(`studentId-${year}`);
  return `SGSU${year}${String(seq).padStart(5, "0")}`;
}

/** College students: branch and current year chosen at sign-up (checked against active branches). */
async function signupProfile(input: SignupInput) {
  if (input.academicCategory !== "college") return { category: "12th_passed" as const, program: "", branchId: null, academicYear: null, semester: null, section: "", admissionYear: null, verified: false };
  const b = await Branch.findOne({ _id: input.branchId, status: "active" }).lean();
  if (!b) throw new AppError("VALIDATION_ERROR", "Select a valid branch.", { fields: { branchId: "Select a valid branch." } });
  const year = Number(input.academicYear) || null;
  if (!year || year > Math.min(4, b.durationYears ?? 4)) throw new AppError("VALIDATION_ERROR", `${b.name} runs for ${b.durationYears} year(s).`, { fields: { academicYear: "Select your current year." } });
  return { category: "college" as const, program: b.program ?? "", branchId: b._id, academicYear: year, semester: null, section: "", admissionYear: Number(input.admissionYear) || null, verified: false };
}

export async function registerStudent(input: SignupInput) {
  const exists = await User.exists({ email: input.email });
  if (exists) throw conflict("An account with this email already exists. Please sign in instead.");
  if (input.enrollmentNumber && (await User.exists({ enrollmentNumber: input.enrollmentNumber }))) throw conflict("This enrollment / roll number is already registered. Sign in, or contact the CET Entrance Cell if it is yours.");
  const academicProfile = await signupProfile(input);
  const passwordHash = await hashPassword(input.password);
  const studentId = await generateStudentId();
  try {
    const user = await User.create({
      fullName: input.fullName,
      email: input.email,
      mobile: input.mobile,
      passwordHash,
      role: "STUDENT",
      studentId,
      ...(input.enrollmentNumber ? { enrollmentNumber: input.enrollmentNumber } : {}),
      academicCategory: input.academicCategory,
      passingYear12: input.academicCategory === "12th_passed" ? Number(input.passingYear12) || null : null,
      academicLevel: input.academicCategory === "12th_passed" ? "Class 12 Passed" : "Undergraduate",
      institutionName: input.institutionName ?? "",
      academicProfile,
      lastLoginAt: new Date(),
      lastActivityAt: new Date(),
    });
    return user;
  } catch (err) {
    if ((err as { code?: number; keyPattern?: Record<string, unknown> }).code === 11000)
      throw conflict((err as { keyPattern?: Record<string, unknown> }).keyPattern?.enrollmentNumber ? "This enrollment / roll number is already registered." : "An account with this email already exists. Please sign in instead.");
    throw err;
  }
}

/** Verifies credentials (email, or a CET Login ID). The same generic error is used for unknown accounts and wrong passwords. */
export async function authenticate(identifier: string, password: string) {
  const id = identifier.trim();
  const user = await User.findOne(id.includes("@") ? { email: id.toLowerCase() } : { loginId: id.toUpperCase() }).select("+passwordHash");
  const invalid = new AppError("UNAUTHENTICATED", "Incorrect email or password.");
  if (!user) {
    await verifyPassword(password, await getDummyHash());
    throw invalid;
  }
  if (!(await verifyPassword(password, user.passwordHash))) throw invalid;
  if (user.status !== "active") throw new AppError("FORBIDDEN", "This account has been disabled. Please contact the CET Entrance Cell.");
  // Temporary CET passwords expire; the student then uses "Forgot password".
  if (user.passwordResetRequired && user.temporaryCredentialExpiresAt && user.temporaryCredentialExpiresAt < new Date())
    throw new AppError("UNAUTHENTICATED", "Your temporary password has expired. Use 'Forgot password' to set a new one.");
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date(), lastActivityAt: new Date() } });
  if (user.role === "ADMIN") await audit(user._id, "auth.login", "User", String(user._id));
  return user;
}

async function createResetToken(userId: Types.ObjectId, createdBy: Types.ObjectId | null = null) {
  const token = generateToken();
  await PasswordResetToken.create({
    tokenHash: hashToken(token),
    userId,
    createdBy,
    expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000),
  });
  return `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
}

/** Always resolves without revealing whether the email exists. */
export async function requestPasswordReset(email: string): Promise<{ delivered: boolean }> {
  const user = await User.findOne({ email, status: "active" }).lean();
  // Student passwords are issued by the CET Entrance Cell and cannot be reset by the student.
  if (!user || user.role === "STUDENT") return { delivered: false };
  const link = await createResetToken(user._id);
  const delivered = await sendMail(
    user.email,
    `Reset your ${withInstitution((await getBranding()).moduleName)} password`,
    `Hello ${user.fullName},\n\nUse the link below to reset your password. It expires in ${RESET_TTL_MINUTES} minutes.\n\n${link}\n\nIf you did not request this, you can ignore this email.\n\nSGSU CET Entrance Cell`,
  );
  return { delivered };
}

/** Admin-issued reset link (used when SMTP is not configured or a student cannot receive email). */
export async function adminCreateResetLink(adminId: string, userId: string) {
  const user = await User.findById(userId).lean();
  if (!user) throw new AppError("NOT_FOUND", "User not found.");
  const link = await createResetToken(user._id, new Types.ObjectId(adminId));
  await audit(adminId, "user.reset_link_created", "User", userId);
  return { link, expiresInMinutes: RESET_TTL_MINUTES };
}

export async function resetPassword(token: string, password: string) {
  const record = await PasswordResetToken.findOneAndUpdate(
    { tokenHash: hashToken(token), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!record) throw new AppError("BAD_REQUEST", "This reset link is invalid or has expired. Please request a new one.");
  const target = await User.findById(record.userId).select("role").lean();
  await User.updateOne(
    { _id: record.userId },
    { $set: { passwordHash: await hashPassword(password), passwordResetRequired: false, temporaryCredentialExpiresAt: null, passwordChangedAt: new Date(), ...(target?.role === "ADMIN" ? { passwordVault: sealPassword(password), passwordChangedBy: record.userId } : {}) } },
  );
  if (target?.role === "ADMIN") await audit(record.userId, "admin.password_changed", "User", String(record.userId), { via: "reset link" });
  // Sign out everywhere after a password reset.
  await Session.deleteMany({ userId: record.userId });
  return { userId: String(record.userId) };
}

export async function changePassword(userId: string, currentPassword: string, password: string) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user) throw new AppError("NOT_FOUND", "User not found.");
  if (user.role === "STUDENT") throw new AppError("FORBIDDEN", "Students cannot change their password. Contact the CET Entrance Cell if you need new credentials.");
  if (!(await verifyPassword(currentPassword, user.passwordHash))) throw new AppError("BAD_REQUEST", "Current password is incorrect.");
  user.passwordHash = await hashPassword(password);
  user.passwordResetRequired = false;
  user.temporaryCredentialExpiresAt = null;
  user.passwordChangedAt = new Date();
  if (user.role === "ADMIN") {
    user.set("passwordVault", sealPassword(password));
    user.set("passwordChangedBy", user._id);
  }
  await user.save();
  if (user.role === "ADMIN") await audit(user._id, "admin.password_changed", "User", String(user._id), { via: "own account" });
}

export async function createAdmin(input: { fullName: string; email: string; password: string; mobile?: string }) {
  const email = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "ADMIN") throw conflict("A student account already uses this email.");
    return { user: existing, created: false };
  }
  const user = await User.create({
    fullName: input.fullName,
    email,
    mobile: input.mobile ?? "",
    passwordHash: await hashPassword(input.password),
    passwordVault: sealPassword(input.password),
    passwordChangedAt: new Date(),
    role: "ADMIN",
  });
  return { user, created: true };
}