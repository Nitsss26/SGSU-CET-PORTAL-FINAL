import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser } from "../helpers/fixtures";

const mails: { to: string; subject: string; text: string }[] = [];
vi.mock("@/lib/mailer", () => ({
  sendMail: async (to: string, subject: string, text: string) => {
    mails.push({ to, subject, text });
    return true;
  },
}));

let adminId: string;
let s1: { id: string; email: string };
let s2: { id: string; email: string };

beforeAll(async () => {
  await setupTestDb("support");
  adminId = String((await createAdminUser())._id);
  const a = await createStudentUser();
  const b = await createStudentUser();
  s1 = { id: String(a._id), email: a.email };
  s2 = { id: String(b._id), email: b.email };
});
afterAll(teardownTestDb);

describe("Student Help Desk", () => {
  let ticketId: string;
  let id: string;

  it("support contact: only channels switched on by the admin are shown to students", async () => {
    const { publicSupportContact, saveSupportSettings } = await import("@/services/support.service");
    expect((await publicSupportContact()).available).toBe(false);
    await saveSupportSettings({ supportContactName: "SGSU Examination Cell", officialPhoneNumber: "+91 755 000 0000", officialEmail: "exam@sgsu.test", workingHours: "9–6", phoneSupportEnabled: true, emailSupportEnabled: false }, adminId);
    const c = await publicSupportContact();
    expect(c).toMatchObject({ phone: "+91 755 000 0000", email: null, available: true });
  });

  it("a signed-in student raises a review request with an id like CET-SUP-2026-00001; email confirms it", async () => {
    const { createTicket } = await import("@/services/support.service");
    mails.length = 0;
    const r = await createTicket({ issueType: "auto_submitted", description: "My camera stopped working and the exam was submitted.", supportingInfo: "Laptop webcam crashed" }, s1.id);
    expect(r.ticketId).toMatch(/^CET-SUP-\d{4}-\d{5}$/);
    ticketId = r.ticketId;
    id = r.id;
    const { SupportTicket } = await import("@/models");
    const t = await SupportTicket.findById(r.id).lean();
    expect(t).toMatchObject({ kind: "review", priority: "high", status: "open" });
    expect(String(t!.studentId)).toBe(s1.id);
    expect(mails[0].to).toBe(s1.email);
    expect(mails[0].text).toContain(ticketId);
  });

  it("students see only their own requests", async () => {
    const { myTickets, myTicket, studentAddMessage } = await import("@/services/support.service");
    expect(await myTickets(s1.id)).toHaveLength(1);
    expect(await myTickets(s2.id)).toHaveLength(0);
    await expect(myTicket(id, s2.id)).rejects.toThrow(/not found/);
    await expect(studentAddMessage(id, s2.id, "hack")).rejects.toThrow(/not found/);
    const t = await studentAddMessage(id, s1.id, "It happened at 11:05 AM.");
    expect(t.messages).toHaveLength(2);
  });

  it("admin replies (emailed), adds an internal note (hidden from the student) and records a decision", async () => {
    const { adminReply, adminDecide, adminTicket, myTicket, listTickets } = await import("@/services/support.service");
    mails.length = 0;
    const r = await adminReply(id, adminId, { message: "We are checking the logs." });
    expect(r).toMatchObject({ status: "in_progress", emailed: true });
    await adminReply(id, adminId, { message: "Camera events show disconnects.", internal: true });
    const forStudent = await myTicket(id, s1.id);
    expect(forStudent.messages.map((m) => m.message)).not.toContain("Camera events show disconnects.");
    const forAdmin = await adminTicket(id);
    expect(forAdmin.messages.some((m) => m.type === "internal")).toBe(true);
    // Decisions only by an admin; recorded and emailed.
    const d = await adminDecide(id, adminId, { decision: "reattempt_approved", remarks: "Rescheduled to tomorrow 10 AM." });
    expect(d.status).toBe("resolved");
    expect(mails.at(-1)!.text).toContain("Reattempt approved");
    const list = await listTickets({});
    expect(list.summary).toMatchObject({ total: 1, resolved: 1, reviews: 1 });
  });

  it("someone not signed in can raise a request with contact details; nothing about any account is revealed", async () => {
    const { createTicket } = await import("@/services/support.service");
    await expect(createTicket({ issueType: "login", description: "I cannot log in at all." }, null)).rejects.toThrow(/name and registered email/);
    const r = await createTicket({ issueType: "credentials", description: "I did not receive my credentials.", contact: { name: "Riya", email: "riya@x.test", applicationNumber: "CET2026999999" } }, null);
    expect(r).toEqual({ ticketId: expect.stringMatching(/^CET-SUP-/), id: expect.any(String) });
    const { SupportTicket } = await import("@/models");
    const t = await SupportTicket.findById(r.id).lean();
    expect(t!.registrationId).toBeNull();
    expect(t!.studentId).toBeNull();
  });

  it("no password ever appears in tickets or support emails", async () => {
    const { SupportTicket, SupportMessage } = await import("@/models");
    const all = JSON.stringify([await SupportTicket.find().lean(), await SupportMessage.find().lean(), mails]);
    expect(all).not.toMatch(/passwordHash|Password: /);
  });
});
