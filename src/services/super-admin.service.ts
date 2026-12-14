import "server-only";
import { Types } from "mongoose";
import { AuditLog, Session, User, audit } from "@/models";
import { generateAdminPassword, openPassword, sealPassword } from "@/lib/admin-vault";
import { hashPassword } from "@/lib/auth";
import { badRequest, conflict, notFound } from "@/lib/errors";

/** Every administrator with the password the super admin can read, and how each account is being used. */
export async function listAdmins() {
  const admins = await User.find({ role: "ADMIN" }).select("+passwordVault fullName email status isSuperAdmin createdAt lastLoginAt lastActivityAt passwordChangedAt passwordChangedBy").sort({ createdAt: 1 }).lean();
  const ids = admins.map((a) => a._id);
  const nameOf = new Map(admins.map((a) => [String(a._id), a.fullName]));
  const [counts, logins] = await Promise.all([
    AuditLog.aggregate<{ _id: Types.ObjectId; n: number; last: Date }>([{ $match: { actorId: { $in: ids } } }, { $group: { _id: "$actorId", n: { $sum: 1 }, last: { $max: "$createdAt" } } }]),
    AuditLog.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { actorId: { $in: ids }, action: "auth.login" } }, { $group: { _id: "$actorId", n: { $sum: 1 } } }]),
  ]);
  const act = new Map(counts.map((c) => [String(c._id), c]));
  const lg = new Map(logins.map((c) => [String(c._id), c.n]));
  return admins.map((a) => ({
    id: String(a._id),
    fullName: a.fullName,
    email: a.email,
    status: a.status,
    isSuperAdmin: !!a.isSuperAdmin,
    password: openPassword(a.passwordVault as string | null | undefined),
    passwordChangedAt: a.passwordChangedAt ?? null,
    passwordChangedBy: a.passwordChangedBy ? (String(a.passwordChangedBy) === String(a._id) ? "Self" : (nameOf.get(String(a.passwordChangedBy)) ?? "Super admin")) : null,
    createdAt: a.createdAt,
    lastLoginAt: a.lastLoginAt ?? null,
    lastActivityAt: act.get(String(a._id))?.last ?? a.lastActivityAt ?? null,
    actions: act.get(String(a._id))?.n ?? 0,
    logins: lg.get(String(a._id)) ?? 0,
  }));
}

export async function superCreateAdmin(input: { fullName: string; email: string; password?: string | null }, superId: string) {
  const email = input.email.trim().toLowerCase();
  if (await User.exists({ email })) throw conflict("An account with this email already exists.");
  const password = input.password || generateAdminPassword();
  const u = await User.create({ fullName: input.fullName.trim(), email, role: "ADMIN", passwordHash: await hashPassword(password), passwordVault: sealPassword(password), passwordChangedAt: new Date(), passwordChangedBy: new Types.ObjectId(superId) });
  await audit(superId, "admin.create", "User", String(u._id), { email });
  return { id: String(u._id), email, password };
}

/** Super admin sets (or generates) an administrator's password; the admin is signed out everywhere. */
export async function superSetAdminPassword(adminId: string, password: string | null, superId: string) {
  if (!Types.ObjectId.isValid(adminId)) throw notFound("Administrator");
  const u = await User.findOne({ _id: adminId, role: "ADMIN" });
  if (!u) throw notFound("Administrator");
  const pw = password || generateAdminPassword();
  u.passwordHash = await hashPassword(pw);
  u.set("passwordVault", sealPassword(pw));
  u.set("passwordChangedBy", new Types.ObjectId(superId));
  u.passwordChangedAt = new Date();
  u.passwordResetRequired = false;
  await u.save();
  if (adminId !== superId) await Session.deleteMany({ userId: u._id });
  await audit(superId, "admin.password_set", "User", adminId, { admin: u.email });
  return { id: adminId, password: pw };
}

export async function superUpdateAdmin(adminId: string, patch: { status?: "active" | "disabled"; isSuperAdmin?: boolean }, superId: string) {
  if (!Types.ObjectId.isValid(adminId)) throw notFound("Administrator");
  if (adminId === superId) throw badRequest("You cannot change your own access.");
  const u = await User.findOne({ _id: adminId, role: "ADMIN" });
  if (!u) throw notFound("Administrator");
  if (patch.status) {
    u.status = patch.status;
    if (patch.status === "disabled") await Session.deleteMany({ userId: u._id });
  }
  if (patch.isSuperAdmin !== undefined) u.set("isSuperAdmin", patch.isSuperAdmin);
  await u.save();
  await audit(superId, "admin.update", "User", adminId, { admin: u.email, ...patch });
  return { id: adminId, status: u.status, isSuperAdmin: !!u.get("isSuperAdmin") };
}

/* ------------------------------ Activity log ------------------------------ */

const ACTION_LABEL: Record<string, string> = {
  "auth.login": "Signed in",
  "admin.create": "Created an administrator",
  "admin.update": "Changed an administrator's access",
  "admin.password_set": "Set an administrator's password",
  "admin.password_changed": "Changed own password",
  "user.reset_link_created": "Created a password reset link",
  "cet.registration.discount": "Gave a fee discount",
  "cet.registration.payment_reminder": "Sent a payment reminder",
  "cet.registration.reschedule": "Rescheduled a student's slot",
  "cet.registration.slot_confirmed": "Confirmed a student's slot",
  "cet.papers.generate": "Generated slot papers",
  "entrance.delete": "Deleted an entrance examination",
  "exam.close": "Closed an examination",
  "exam.archive": "Archived an examination",
  "exam.export_results": "Downloaded examination results",
  "exam.export_ranking": "Downloaded a ranking",
  "students.export": "Downloaded the students list",
  "students.delete": "Deleted students",
  "settings.system.update": "Changed system settings",
  "support.ticket.decision": "Answered a help-desk request",
  "integrity_event.review": "Reviewed a monitoring event",
  "attempt.finalize": "Finalised a student's attempt",
  "cet.credentials.resend": "Re-issued login credentials",
  "cet.registrations.export": "Downloaded the registrations Excel",
  "cet.results.export": "Downloaded the CET results Excel",
  "cet.payments.export": "Downloaded the payments Excel",
  "cet.document.view": "Opened a student document",
  "cet.document.verify": "Verified a student document",
  "cet.document.reject": "Rejected a student document",
  "cet.document.reupload": "Asked a student to re-upload a document",
  "cet.course.create": "Added a course",
  "cet.course.update": "Edited a course",
  "cet.coupon.create": "Created a discount code",
  "cet.coupon.generate": "Generated one-time discount codes",
  "cet.coupon.enable": "Switched a discount code on",
  "cet.coupon.disable": "Switched a discount code off",
  "cet.auto_offer.save": "Changed the automatic offer",
  "cet.entrance.save": "Saved an entrance examination setup",
  "cet.entrance.publish": "Published an entrance examination",
  "exam.create": "Created an examination",
  "exam.update": "Edited an examination",
  "exam.publish": "Published an examination",
  "exam.delete": "Deleted an examination",
  "attempt.restore": "Restored a student's attempt",
  "attempt.reset": "Reset a student's attempt",
  "question.create": "Added a question",
  "question.update": "Edited a question",
  "question.delete": "Deleted a question",
};
export function actionLabel(action: string) {
  return ACTION_LABEL[action] ?? action.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export interface ActivityFilters { adminId?: string; action?: string; from?: string; to?: string; search?: string; limit?: number }

/** What administrators did, newest first (students' own actions are not included). */
export async function adminActivity(f: ActivityFilters) {
  const admins = await User.find({ role: "ADMIN" }).select("fullName email").lean();
  const nameOf = new Map(admins.map((a) => [String(a._id), a]));
  const q: Record<string, unknown> = { actorId: { $in: admins.map((a) => a._id) } };
  if (f.adminId && Types.ObjectId.isValid(f.adminId)) q.actorId = new Types.ObjectId(f.adminId);
  if (f.action) q.action = f.action === "login" ? "auth.login" : { $regex: `^${f.action.replace(/[^\w.]/g, "")}` };
  const range: Record<string, Date> = {};
  if (f.from) range.$gte = new Date(`${f.from}T00:00:00+05:30`);
  if (f.to) range.$lte = new Date(`${f.to}T23:59:59.999+05:30`);
  if (Object.keys(range).length) q.createdAt = range;
  const rows = await AuditLog.find(q).sort({ createdAt: -1 }).limit(Math.min(f.limit ?? 1000, 5000)).lean();
  let out = rows.map((r) => {
    const who = nameOf.get(String(r.actorId));
    const d = (r.details ?? {}) as Record<string, unknown>;
    const detail = Object.entries(d)
      .filter(([, v]) => v !== null && v !== undefined && v !== "" && typeof v !== "object")
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(" · ");
    return { id: String(r._id), at: r.createdAt, adminId: String(r.actorId), admin: who?.fullName ?? "—", email: who?.email ?? "", action: r.action, label: actionLabel(r.action), target: r.targetType ? `${r.targetType}${r.targetId ? ` ${r.targetId}` : ""}` : "", detail };
  });
  if (f.search) {
    const s = f.search.toLowerCase();
    out = out.filter((r) => [r.admin, r.email, r.label, r.detail, r.target].some((v) => v.toLowerCase().includes(s)));
  }
  return { rows: out, admins: admins.map((a) => ({ id: String(a._id), name: a.fullName })) };
}
