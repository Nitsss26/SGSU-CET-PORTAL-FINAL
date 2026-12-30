import "server-only";
import { Types } from "mongoose";
import { env } from "@/lib/env";
import { AppError, badRequest, notFound } from "@/lib/errors";
import { sendMail } from "@/lib/mailer";
import { emailHtml } from "@/lib/email-template";
import { dateLabel, slotLabel, REPORTING_MINUTES } from "@/lib/cet";
import {
  Attempt,
  CetPayment,
  CetRegistration,
  EntranceExam,
  ExaminationSlot,
  IntegrityEvent,
  SupportMessage,
  SupportSettings,
  SupportTicket,
  User,
  audit,
  nextSequence,
} from "@/models";
import { REVIEW_DECISIONS, SUPPORT_ISSUE_TYPES, SUPPORT_STATUSES } from "@/models/Support";

export type IssueType = (typeof SUPPORT_ISSUE_TYPES)[number];
export type TicketStatus = (typeof SUPPORT_STATUSES)[number];
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const ISSUE_LABEL: Record<IssueType, string> = {
  login: "Unable to login",
  credentials: "Credentials not received / new credentials",
  registration: "Registration issue",
  payment: "Payment issue",
  exam_link: "Examination link not working",
  slot: "Examination slot",
  camera_microphone: "Camera or microphone issue",
  auto_submitted: "Examination automatically submitted",
  incorrect_warning: "Incorrect cheating warning",
  camera_detection: "Camera detection error",
  microphone_detection: "Microphone detection error",
  internet: "Internet connection issue",
  timer: "Examination timer issue",
  terminated: "Examination terminated unexpectedly",
  reattempt: "Reattempt request",
  other: "Other issue",
};
export const STATUS_LABEL: Record<TicketStatus, string> = { open: "Open", in_progress: "In progress", waiting_for_student: "Waiting for student", resolved: "Resolved", rejected: "Rejected" };
export const DECISION_LABEL: Record<ReviewDecision, string> = {
  warning_removed: "Warning removed",
  technical_issue_confirmed: "Technical issue confirmed",
  examination_reinstated: "Examination reinstated",
  reattempt_approved: "Reattempt approved",
  reattempt_rejected: "Reattempt rejected",
  more_information_required: "More information required",
};

const REVIEW_TYPES: IssueType[] = ["auto_submitted", "incorrect_warning", "camera_detection", "microphone_detection", "internet", "timer", "terminated"];
const HIGH: IssueType[] = ["auto_submitted", "terminated", "reattempt", "exam_link", "payment"];

/* ------------------------------------------------------------------ */
/*  Support contact settings                                           */
/* ------------------------------------------------------------------ */

export const DEFAULT_SUPPORT_PHONE = "7880100790";

export async function getSupportSettings() {
  const s = (await SupportSettings.findOne({ key: "default" }).lean()) ?? (await SupportSettings.create({ key: "default" })).toObject();
  return {
    supportContactName: s.supportContactName === "SGSU Examination Cell" ? "SGSU CET Entrance Cell" : s.supportContactName,
    officialPhoneNumber: s.officialPhoneNumber || DEFAULT_SUPPORT_PHONE,
    officialEmail: s.officialEmail,
    workingHours: s.workingHours,
    phoneSupportEnabled: s.officialPhoneNumber ? s.phoneSupportEnabled : true,
    emailSupportEnabled: s.emailSupportEnabled,
  };
}

/** What students see: only contact channels the institution switched on. */
export async function publicSupportContact() {
  const s = await getSupportSettings();
  const phone = s.phoneSupportEnabled ? (s.officialPhoneNumber || DEFAULT_SUPPORT_PHONE) : DEFAULT_SUPPORT_PHONE;
  const email = s.emailSupportEnabled && s.officialEmail ? s.officialEmail : null;
  return { name: s.supportContactName, phone, email, workingHours: s.workingHours, available: !!(phone || email) };
}

export async function saveSupportSettings(input: Awaited<ReturnType<typeof getSupportSettings>>, adminId: string) {
  await SupportSettings.updateOne({ key: "default" }, { $set: { ...input, updatedBy: new Types.ObjectId(adminId) } }, { upsert: true });
  await audit(adminId, "support.settings.update", "SupportSettings", "default", {});
  return getSupportSettings();
}

/* ------------------------------------------------------------------ */
/*  Student context (only the signed-in student's own records)          */
/* ------------------------------------------------------------------ */

/** The signed-in student's latest CET application with slot and attempt (used by the chatbot and ticket linking). */
export async function studentExamContext(studentId: string) {
  const reg = await CetRegistration.findOne({ studentId, status: "confirmed" }).sort({ createdAt: -1 }).lean();
  if (!reg) return null;
  const [slot, e, attempt] = await Promise.all([
    ExaminationSlot.findById(reg.slotId).lean(),
    EntranceExam.findById(reg.entranceExamId).select("title").lean(),
    Attempt.findOne({ examId: reg.examId, studentId, isCurrent: true }).select("status warningCount").lean(),
  ]);
  const reporting = slot ? new Date(new Date(slot.startAt).getTime() - REPORTING_MINUTES * 60_000) : null;
  return {
    registrationId: reg._id,
    examId: reg.examId,
    slotId: reg.slotId,
    attemptId: attempt?._id ?? null,
    applicationNumber: reg.applicationNumber,
    examination: e?.title ?? "",
    date: slot ? dateLabel(slot.date) : "",
    slot: slot ? slotLabel(slot) : "",
    startAt: slot?.startAt ?? null,
    reportingTime: reporting ? reporting.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "",
    examStatus: attempt?.status ?? "scheduled",
  };
}

/* ------------------------------------------------------------------ */
/*  Tickets                                                            */
/* ------------------------------------------------------------------ */

async function newTicketId() {
  const year = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 4);
  return `CET-SUP-${year}-${String(await nextSequence(`support-${year}`)).padStart(5, "0")}`;
}

function kindOf(issueType: IssueType, requested?: "support" | "review" | "reattempt") {
  if (requested === "reattempt" || issueType === "reattempt") return "reattempt" as const;
  if (requested === "review" || REVIEW_TYPES.includes(issueType)) return "review" as const;
  return "support" as const;
}

export interface TicketInput {
  issueType: IssueType;
  kind?: "support" | "review" | "reattempt";
  description: string;
  supportingInfo?: string;
  contact?: { name: string; email: string; mobile?: string; applicationNumber?: string };
}

/**
 * Creates a ticket. A signed-in student's ticket is linked to their own registration, slot and attempt on the server;
 * a ticket from someone not signed in keeps only the contact details they typed (nothing is revealed back to them).
 */
export async function createTicket(input: TicketInput, studentId: string | null) {
  const desc = [input.description.trim(), input.supportingInfo?.trim() ? `\n\nAdditional information:\n${input.supportingInfo.trim()}` : ""].join("");
  if (desc.length < 10) throw badRequest("Please describe the issue (at least 10 characters).");
  const doc: Record<string, unknown> = {
    ticketId: await newTicketId(),
    issueType: input.issueType,
    kind: kindOf(input.issueType, input.kind),
    subject: ISSUE_LABEL[input.issueType],
    issueDescription: desc.slice(0, 4000),
    priority: HIGH.includes(input.issueType) ? "high" : "normal",
  };
  let toEmail = "";
  let toName = "";
  if (studentId) {
    const u = await User.findById(studentId).select("fullName email").lean();
    if (!u) throw notFound("Student");
    const ctx = await studentExamContext(studentId);
    Object.assign(doc, {
      studentId: u._id,
      registrationId: ctx?.registrationId ?? null,
      examinationId: ctx?.examId ?? null,
      slotId: ctx?.slotId ?? null,
      attemptId: ctx?.attemptId ?? null,
      contact: { name: u.fullName, email: u.email, mobile: "", applicationNumber: ctx?.applicationNumber ?? "" },
    });
    toEmail = u.email;
    toName = u.fullName;
  } else {
    const c = input.contact;
    if (!c?.name?.trim() || !c.email?.trim()) throw badRequest("Enter your name and registered email so the CET Entrance Cell can reach you.");
    doc.contact = { name: c.name.trim(), email: c.email.trim().toLowerCase(), mobile: c.mobile?.trim() ?? "", applicationNumber: c.applicationNumber?.trim().toUpperCase() ?? "" };
    // Link silently when the email and application number belong together (never shown to the requester).
    if (c.applicationNumber?.trim()) {
      const reg = await CetRegistration.findOne({ applicationNumber: c.applicationNumber.trim().toUpperCase(), email: c.email.trim().toLowerCase() }).lean();
      if (reg) Object.assign(doc, { registrationId: reg._id, studentId: reg.studentId ?? null, examinationId: reg.examId, slotId: reg.slotId });
    }
    toEmail = c.email.trim().toLowerCase();
    toName = c.name.trim();
  }
  const t = await SupportTicket.create(doc);
  await SupportMessage.create({ ticketId: t._id, senderType: "student", senderId: studentId ? new Types.ObjectId(studentId) : null, message: doc.issueDescription as string });
  await audit(studentId ?? null, "support.ticket.create", "SupportTicket", String(t._id), { ticketId: t.ticketId, issueType: t.issueType });
  void notifyStudent(toEmail, toName, t.ticketId, "Your request has been received", `We received your request "${ISSUE_LABEL[input.issueType]}". Our examination support team will review it. Ticket ID: ${t.ticketId}.`).catch(() => null);
  return { ticketId: t.ticketId, id: String(t._id) };
}

async function notifyStudent(to: string, name: string, ticketId: string, heading: string, text: string, decision?: string) {
  if (!to) return false;
  const html = emailHtml({
    appUrl: env.appUrl,
    heading,
    greeting: `Dear ${name || "Student"},`,
    intro: text,
    blocks: [
      { kind: "highlight", title: "Support request", rows: [["Ticket ID", ticketId], ...(decision ? ([["Decision", decision]] as [string, string][]) : [])] },
      { kind: "button", label: "View my support requests", href: `${env.appUrl}/student/support` },
      { kind: "text", text: "Never share your password with anyone, including the CET Entrance Cell." },
    ],
  });
  return sendMail(to, `SGSU CET Support – ${heading} (${ticketId})`, `Dear ${name || "Student"},\n\n${text}\n\nTicket ID: ${ticketId}${decision ? `\nDecision: ${decision}` : ""}\nView your requests: ${env.appUrl}/student/support\n\nRegards,\nSGSU CET Entrance Cell`, { html });
}

function ticketRow(t: Record<string, unknown> & { _id: Types.ObjectId }) {
  const c = (t.contact ?? {}) as { name?: string; email?: string; applicationNumber?: string };
  return {
    id: String(t._id),
    ticketId: t.ticketId as string,
    issueType: t.issueType as IssueType,
    issueLabel: ISSUE_LABEL[t.issueType as IssueType],
    kind: t.kind as string,
    priority: t.priority as string,
    status: t.status as TicketStatus,
    statusLabel: STATUS_LABEL[t.status as TicketStatus],
    decision: (t.decision as ReviewDecision | null) ?? null,
    decisionLabel: t.decision ? DECISION_LABEL[t.decision as ReviewDecision] : null,
    studentName: c.name ?? "",
    email: c.email ?? "",
    applicationNumber: c.applicationNumber ?? "",
    linked: !!t.registrationId,
    createdAt: t.createdAt as Date,
    updatedAt: t.lastActivityAt as Date,
  };
}

/* ----------------------------- Student side ----------------------------- */

export async function myTickets(studentId: string) {
  const list = await SupportTicket.find({ studentId }).sort({ createdAt: -1 }).limit(100).lean();
  const regs = await CetRegistration.find({ _id: { $in: list.map((t) => t.registrationId).filter(Boolean) } }).select("entranceExamId").lean();
  const exams = await EntranceExam.find({ _id: { $in: regs.map((r) => r.entranceExamId) } }).select("title").lean();
  const titleByReg = new Map(regs.map((r) => [String(r._id), exams.find((e) => String(e._id) === String(r.entranceExamId))?.title ?? ""]));
  return list.map((t) => ({ ...ticketRow(t as never), examination: t.registrationId ? (titleByReg.get(String(t.registrationId)) ?? "") : "" }));
}

async function ownTicket(id: string, studentId: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Support request");
  const t = await SupportTicket.findOne({ _id: id, studentId }).lean();
  // Another student's ticket looks exactly like a missing one.
  if (!t) throw notFound("Support request");
  return t;
}

export async function myTicket(id: string, studentId: string) {
  const t = await ownTicket(id, studentId);
  const msgs = await SupportMessage.find({ ticketId: t._id, senderType: { $ne: "internal" } }).sort({ createdAt: 1 }).lean();
  return {
    ...ticketRow(t as never),
    description: t.issueDescription,
    decisionRemarks: t.decision ? t.decisionRemarks : "",
    messages: msgs.map((m) => ({ from: m.senderType === "student" ? "You" : m.senderType === "system" ? "System" : "CET Entrance Cell", mine: m.senderType === "student", message: m.message, at: m.createdAt })),
  };
}

export async function studentAddMessage(id: string, studentId: string, message: string) {
  const t = await ownTicket(id, studentId);
  if (t.status === "resolved" || t.status === "rejected") throw badRequest("This request is closed. Please raise a new request if you still need help.");
  await SupportMessage.create({ ticketId: t._id, senderType: "student", senderId: new Types.ObjectId(studentId), message: message.trim().slice(0, 4000) });
  await SupportTicket.updateOne({ _id: t._id }, { $set: { lastActivityAt: new Date(), ...(t.status === "waiting_for_student" ? { status: "in_progress" } : {}) } });
  return myTicket(id, studentId);
}

/* ------------------------------ Admin side ------------------------------ */

export async function listTickets(f: { status?: string; kind?: string; search?: string }) {
  const q: Record<string, unknown> = {};
  if (f.status && (SUPPORT_STATUSES as readonly string[]).includes(f.status)) q.status = f.status;
  if (f.kind && ["support", "review", "reattempt"].includes(f.kind)) q.kind = f.kind;
  if (f.search?.trim()) {
    const rx = new RegExp(f.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    q.$or = [{ ticketId: rx }, { "contact.name": rx }, { "contact.email": rx }, { "contact.applicationNumber": rx }];
  }
  const [list, counts] = await Promise.all([
    SupportTicket.find(q).sort({ status: 1, priority: 1, createdAt: -1 }).limit(500).lean(),
    SupportTicket.aggregate<{ _id: { status: string; kind: string }; n: number }>([{ $group: { _id: { status: "$status", kind: "$kind" }, n: { $sum: 1 } } }]),
  ]);
  const sum = (pred: (k: { status: string; kind: string }) => boolean) => counts.filter((c) => pred(c._id)).reduce((a, c) => a + c.n, 0);
  const slots = await ExaminationSlot.find({ _id: { $in: list.map((t) => t.slotId).filter(Boolean) } }).lean();
  const slotBy = new Map(slots.map((s) => [String(s._id), `${dateLabel(s.date)} · ${slotLabel(s)}`]));
  const regs = await CetRegistration.find({ _id: { $in: list.map((t) => t.registrationId).filter(Boolean) } }).select("entranceExamId").lean();
  const exams = await EntranceExam.find({ _id: { $in: regs.map((r) => r.entranceExamId) } }).select("title").lean();
  const titleByReg = new Map(regs.map((r) => [String(r._id), exams.find((e) => String(e._id) === String(r.entranceExamId))?.title ?? ""]));
  return {
    summary: {
      total: sum(() => true),
      open: sum((k) => k.status === "open"),
      inProgress: sum((k) => k.status === "in_progress" || k.status === "waiting_for_student"),
      resolved: sum((k) => k.status === "resolved"),
      reviews: sum((k) => k.kind === "review"),
      reattempts: sum((k) => k.kind === "reattempt"),
    },
    tickets: list.map((t) => ({ ...ticketRow(t as never), examination: t.registrationId ? (titleByReg.get(String(t.registrationId)) ?? "") : "", slot: t.slotId ? (slotBy.get(String(t.slotId)) ?? "") : "" })),
  };
}

export async function adminTicket(id: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound("Support request");
  const t = await SupportTicket.findById(id).lean();
  if (!t) throw notFound("Support request");
  const [msgs, reg, slot, attempt] = await Promise.all([
    SupportMessage.find({ ticketId: t._id }).sort({ createdAt: 1 }).lean(),
    t.registrationId ? CetRegistration.findById(t.registrationId).lean() : null,
    t.slotId ? ExaminationSlot.findById(t.slotId).lean() : null,
    t.attemptId ? Attempt.findById(t.attemptId).select("status warningCount startedAt submittedAt finalizationReason").lean() : null,
  ]);
  const [user, payment, e, events] = await Promise.all([
    t.studentId ? User.findById(t.studentId).select("fullName email loginId status lastLoginAt").lean() : null,
    reg ? CetPayment.findOne({ registrationId: reg._id, status: "success" }).select("provider reference amount isTest verifiedAt").lean() : null,
    reg ? EntranceExam.findById(reg.entranceExamId).select("title").lean() : null,
    t.attemptId ? IntegrityEvent.find({ attemptId: t.attemptId }).sort({ timestamp: 1 }).limit(200).select("eventType timestamp countedAsWarning warningNumber actionTaken detectionStatus").lean() : [],
  ]);
  const admins = await User.find({ _id: { $in: msgs.map((m) => m.senderId).filter(Boolean) } }).select("fullName").lean();
  const nameBy = new Map(admins.map((a) => [String(a._id), a.fullName]));
  return {
    ...ticketRow(t as never),
    description: t.issueDescription,
    decisionRemarks: t.decisionRemarks,
    mobile: (t.contact as { mobile?: string })?.mobile ?? "",
    registration: reg
      ? {
          id: String(reg._id),
          applicationNumber: reg.applicationNumber,
          examination: e?.title ?? "",
          course: `${reg.preferredCourseName}${reg.preferredBranch ? ` · ${reg.preferredBranch}` : ""}`,
          slot: slot ? `${dateLabel(slot.date)} · ${slotLabel(slot)}` : "",
          payment: reg.paymentStatus,
          paymentRef: payment ? `${payment.provider === "mock" ? "Demo" : "Razorpay"} · ${payment.reference}` : null,
          loginId: reg.loginId,
          status: reg.status,
          reschedules: (reg.reschedules ?? []).length,
        }
      : null,
    account: user ? { name: user.fullName, email: user.email, loginId: user.loginId ?? null, status: user.status, lastLoginAt: user.lastLoginAt ?? null } : null,
    attempt: attempt ? { status: attempt.status, warnings: attempt.warningCount ?? 0, startedAt: attempt.startedAt, submittedAt: attempt.submittedAt ?? null, reason: attempt.finalizationReason ?? null } : null,
    events: (events as { eventType: string; timestamp: Date; countedAsWarning?: boolean; warningNumber?: number | null; actionTaken?: string }[]).map((x) => ({ type: x.eventType, at: x.timestamp, warning: x.countedAsWarning ? (x.warningNumber ?? true) : null, action: x.actionTaken ?? "none" })),
    messages: msgs.map((m) => ({ type: m.senderType, from: m.senderType === "student" ? "Student" : m.senderType === "internal" ? `Internal note · ${nameBy.get(String(m.senderId)) ?? "Admin"}` : m.senderType === "system" ? "System" : `CET Entrance Cell · ${nameBy.get(String(m.senderId)) ?? "Admin"}`, message: m.message, at: m.createdAt })),
  };
}

export async function adminReply(id: string, adminId: string, input: { message: string; internal?: boolean; status?: TicketStatus }) {
  const t = await SupportTicket.findById(id);
  if (!t) throw notFound("Support request");
  const text = input.message.trim();
  if (!text && !input.status) throw badRequest("Write a reply or choose a status.");
  if (text) await SupportMessage.create({ ticketId: t._id, senderType: input.internal ? "internal" : "admin", senderId: new Types.ObjectId(adminId), message: text.slice(0, 4000) });
  const changed = !!input.status && input.status !== t.status;
  if (input.status) {
    t.status = input.status;
    if (input.status === "resolved" || input.status === "rejected") t.resolvedAt = new Date();
  } else if (!input.internal && t.status === "open") t.status = "in_progress";
  if (!t.assignedAdminId) t.assignedAdminId = new Types.ObjectId(adminId);
  t.lastActivityAt = new Date();
  await t.save();
  await audit(adminId, input.internal ? "support.ticket.note" : "support.ticket.reply", "SupportTicket", id, { status: t.status });
  let emailed = false;
  if (!input.internal && (text || changed)) {
    emailed = await notifyStudent(t.contact?.email ?? "", t.contact?.name ?? "", t.ticketId, changed ? `Status: ${STATUS_LABEL[t.status as TicketStatus]}` : "New reply from the CET Entrance Cell", text || `The status of your request is now "${STATUS_LABEL[t.status as TicketStatus]}".`).catch(() => false);
  }
  return { ok: true, status: t.status, emailed };
}

/**
 * Records an admin decision on a review / reattempt request. A reattempt is never granted automatically: the admin
 * reschedules the student to a later slot separately (Student Registrations → Reschedule), which this links to.
 */
export async function adminDecide(id: string, adminId: string, input: { decision: ReviewDecision; remarks?: string }) {
  if (!REVIEW_DECISIONS.includes(input.decision)) throw badRequest("Choose a decision.");
  const t = await SupportTicket.findById(id);
  if (!t) throw notFound("Support request");
  if (t.kind === "support") throw new AppError("CONFLICT", "Decisions are recorded only for examination review and reattempt requests.");
  t.decision = input.decision;
  t.decisionRemarks = (input.remarks ?? "").trim().slice(0, 2000);
  t.reviewedBy = new Types.ObjectId(adminId);
  t.reviewedAt = new Date();
  t.status = input.decision === "more_information_required" ? "waiting_for_student" : input.decision === "reattempt_rejected" ? "rejected" : "resolved";
  if (t.status !== "waiting_for_student") t.resolvedAt = new Date();
  t.lastActivityAt = new Date();
  await t.save();
  await SupportMessage.create({ ticketId: t._id, senderType: "admin", senderId: new Types.ObjectId(adminId), message: `Decision: ${DECISION_LABEL[input.decision]}${t.decisionRemarks ? `\n${t.decisionRemarks}` : ""}` });
  await audit(adminId, "support.ticket.decision", "SupportTicket", id, { decision: input.decision });
  const emailed = await notifyStudent(t.contact?.email ?? "", t.contact?.name ?? "", t.ticketId, "Decision on your request", t.decisionRemarks || "The CET Entrance Cell has reviewed your request.", DECISION_LABEL[input.decision]).catch(() => false);
  return { ok: true, status: t.status, emailed };
}

/** Badge count for the admin sidebar. */
export async function openTicketCount() {
  return SupportTicket.countDocuments({ status: { $in: ["open"] } });
}
