import "server-only";
import { Types } from "mongoose";
import { z } from "zod";
import { Question, User, audit } from "@/models";
import { hashPassword } from "@/lib/auth";
import { AppError, notFound } from "@/lib/errors";
import { emailSchema, passwordSchema } from "@/lib/validation/auth";
import { QUESTION_ISSUES, type QuestionIssue } from "@/lib/constants";

export const contributorCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the contributor's name.").max(120),
  email: emailSchema,
  password: passwordSchema,
});

/** Question Contributor accounts are created by administrators only (there is no public sign-up for them). */
export async function createContributor(input: z.infer<typeof contributorCreateSchema>, adminId: string) {
  if (await User.exists({ email: input.email })) throw new AppError("CONFLICT", "An account with this email already exists.");
  const u = await User.create({ fullName: input.fullName, email: input.email, role: "CONTRIBUTOR", passwordHash: await hashPassword(input.password) });
  await audit(adminId, "contributor.create", "User", String(u._id), { email: input.email });
  return { id: String(u._id), fullName: u.fullName, email: u.email, status: u.status };
}

export async function listContributors() {
  const users = await User.find({ role: "CONTRIBUTOR" }).sort({ createdAt: -1 }).select("fullName email status createdAt").lean();
  const counts = await Question.aggregate<{ _id: { by: Types.ObjectId; status: string }; n: number }>([
    { $match: { createdBy: { $in: users.map((u) => u._id) } } },
    { $group: { _id: { by: "$createdBy", status: "$verificationStatus" }, n: { $sum: 1 } } },
  ]);
  return users.map((u) => {
    const mine = counts.filter((c) => String(c._id.by) === String(u._id));
    const by = (s: string) => mine.find((c) => c._id.status === s)?.n ?? 0;
    return { id: String(u._id), fullName: u.fullName, email: u.email, status: u.status, createdAt: u.createdAt, drafts: by("draft"), pending: by("pending"), verified: by("verified"), rejected: by("rejected") };
  });
}

export async function setContributorStatus(id: string, status: "active" | "disabled", adminId: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Contributor");
  const u = await User.findOneAndUpdate({ _id: id, role: "CONTRIBUTOR" }, { $set: { status } }, { returnDocument: "after" }).lean();
  if (!u) throw notFound("Contributor");
  await audit(adminId, status === "active" ? "contributor.enable" : "contributor.disable", "User", id);
  return { id, status };
}

/** Submissions awaiting an administrator's decision (contributor questions that are not verified yet). */
export async function pendingSubmissions(limit = 100) {
  const qs = await Question.find({ reviewRequired: true, verificationStatus: "pending", archived: false })
    .sort({ submittedAt: -1, createdAt: -1 })
    .limit(limit)
    .select("subject topic difficulty questionType questionText createdBy submittedAt issues sourceType")
    .lean();
  const authors = new Map((await User.find({ _id: { $in: qs.map((q) => q.createdBy).filter(Boolean) } }).select("fullName").lean()).map((u) => [String(u._id), u.fullName]));
  return qs.map((q) => ({
    id: String(q._id),
    subject: q.subject,
    topic: q.topic,
    difficulty: q.difficulty,
    questionType: q.questionType,
    questionText: q.questionText,
    contributor: authors.get(String(q.createdBy)) ?? "",
    submittedAt: q.submittedAt,
    sourceType: q.sourceType,
    issues: (q.issues as string[]).map((i) => QUESTION_ISSUES[i as QuestionIssue] ?? i),
  }));
}

/** A contributor's own questions. */
export async function myQuestions(userId: string, status?: string) {
  const filter: Record<string, unknown> = { createdBy: new Types.ObjectId(userId), archived: false };
  if (status) filter.verificationStatus = status;
  const qs = await Question.find(filter).sort({ updatedAt: -1 }).limit(500).select("subject topic difficulty questionType questionText verificationStatus rejectionReason issues updatedAt").lean();
  return qs.map((q) => ({ ...q, id: String(q._id), issues: (q.issues as string[]).map((i) => QUESTION_ISSUES[i as QuestionIssue] ?? i) }));
}

export async function myQuestion(userId: string, id: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Question");
  const q = await Question.findOne({ _id: id, createdBy: new Types.ObjectId(userId) }).lean();
  if (!q) throw notFound("Question");
  return { ...q, id: String(q._id) };
}
