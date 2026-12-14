import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { examConfigSchema } from "@/lib/validation/exams";
import { entranceSetupSchema, registrationSchema } from "@/lib/validation/cet";

// Capture outgoing emails (the credentials email is the only place the temporary password appears).
const mails: { to: string; subject: string; text: string }[] = [];
vi.mock("@/lib/mailer", () => ({
  sendMail: async (to: string, subject: string, text: string) => {
    mails.push({ to, subject, text });
    return true;
  },
}));

let adminId: string;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

beforeAll(async () => {
  await setupTestDb("cet");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 10, Medium: 10, Hard: 10 } });
});
afterAll(teardownTestDb);

async function blueprint(count: number, title = "SGSU CET 2026") {
  const { createExam } = await import("@/services/exam.service");
  return createExam(
    examConfigSchema.parse({
      title, durationMinutes: 60, totalQuestions: count, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 3_600_000).toISOString(),
      subjectDistribution: [{ subject: "Physics", count }],
      settings: { security: { fullscreen: false } },
      examinationType: "entrance",
    }),
    adminId,
  );
}

function regInput(over: Record<string, unknown> = {}) {
  return registrationSchema.parse({
    fullName: "Aarav Mehta", fatherName: "Raj Mehta", dateOfBirth: "2007-05-04", email: "aarav@test.sgsu", confirmEmail: "aarav@test.sgsu", mobile: "9876543210",
    address: { line: "12 MG Road", city: "Bhopal", state: "MP", pin: "462001" },
    qualification: "12th_passed", academic: { schoolName: "DPS", board: "CBSE", stream: "Science (PCM)", passingYear: "2025" },
    courseId: "a".repeat(24),
    ...over,
  });
}

describe("SGSU CET entrance examinations", () => {
  let courseBTech: string;
  let courseBBA: string;
  let entranceId: string;
  let sid: string;
  let regId: string;
  let password: string;
  let loginId: string;
  let entryToken: string;

  it("normal exam creation is locked by default; entrance creation is allowed", async () => {
    const { assertExamCreationAllowed } = await import("@/services/system-settings.service");
    await expect(assertExamCreationAllowed("normal")).rejects.toThrow("This has been locked by the company.");
    await expect(assertExamCreationAllowed(undefined)).rejects.toThrow(/locked/);
    await expect(assertExamCreationAllowed("entrance")).resolves.toBeUndefined();
  });

  it("entrance exams always have camera, fullscreen and microphone on and cannot be published directly", async () => {
    const e = await blueprint(5);
    expect(e.examinationType).toBe("entrance");
    expect(e.settings?.cameraMonitoring?.enabled).toBe(true);
    expect(e.settings?.cameraMonitoring?.requireCamera).toBe(true);
    expect(e.settings?.security?.camera).toBe(true);
    expect(e.settings?.security?.fullscreen).toBe(true);
    expect(e.settings?.security?.microphone).toBe(true);
    expect(e.settings?.security?.soundMonitoring).toBe(true);
    const { generateExamPaper, publishExam } = await import("@/services/exam.service");
    await generateExamPaper(String(e._id), adminId);
    await expect(publishExam(String(e._id), adminId)).rejects.toThrow(/Entrance setup/);
    // Coding & Computer Science are locked for entrance examinations.
    const { createExam } = await import("@/services/exam.service");
    await expect(
      createExam(examConfigSchema.parse({ title: "Coding CET", durationMinutes: 60, totalQuestions: 2, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Coding", count: 2 }], examinationType: "entrance" }), adminId),
    ).rejects.toThrow(/locked by the company/);
  });

  it("seeds 12th-passed courses with Technical / Non-Technical mapping", async () => {
    const { listCourses } = await import("@/services/cet.service");
    const courses = await listCourses();
    const map = Object.fromEntries(courses.map((c) => [c.name, c.category]));
    expect(map).toMatchObject({ "B.Tech": "technical", BCA: "technical", BBA: "non_technical", "B.Com": "non_technical", BA: "non_technical" });
    // Only courses for 12th-passed students.
    expect(Object.keys(map)).not.toContain("MBA");
    courseBTech = courses.find((c) => c.name === "B.Tech")!.id;
    courseBBA = courses.find((c) => c.name === "BBA")!.id;
    expect(courses.find((c) => c.name === "B.Tech")!.branches).toContain("Computer Science Engineering");
  });

  it("generates one different paper per date × slot, reports shortages and needs approval for reuse", async () => {
    const { saveEntranceSetup, generateSlotPapers, publishEntrance } = await import("@/services/cet.service");
    const base = await blueprint(5, "SGSU CET Technical");
    const setup = entranceSetupSchema.parse({
      category: "technical", courseIds: [courseBTech], targetCategories: ["12th_appearing", "12th_passed"], startDate: day(1), endDate: day(2),
      registrationStart: new Date(Date.now() - 3_600_000), registrationEnd: new Date(Date.now() + 86_400_000),
      slots: [{ start: "10:00", end: "12:00", capacity: 1 }, { start: "14:00", end: "16:00", capacity: 50 }],
    });
    // Mixing categories is rejected.
    await expect(saveEntranceSetup(String(base._id), { ...setup, courseIds: [courseBBA] }, adminId)).rejects.toThrow(/Technical/);
    // A slot shorter than the exam is rejected.
    await expect(saveEntranceSetup(String(base._id), { ...setup, slots: [{ start: "10:00", end: "10:30", capacity: 5 }] }, adminId)).rejects.toThrow(/at least 60 minutes/);
    const saved = await saveEntranceSetup(String(base._id), setup, adminId);
    entranceId = saved.id;
    const gen = await generateSlotPapers(entranceId, adminId);
    expect(gen.slotRecords).toHaveLength(4);
    expect(gen.slotRecords.every((s) => s.questions === 5 && s.overlap?.sharedWithEarlierSlots === 0)).toBe(true);
    const { ExamQuestion } = await import("@/models");
    const ids = (await ExamQuestion.find({ examId: { $in: gen.slotRecords.map((s) => s.examId) } }).select("questionId").lean()).map((q) => String(q.questionId));
    expect(new Set(ids).size).toBe(20);

    // 10 questions × 4 slots needs 40 > 30 available: shortage reported, then explicit approval.
    const big = await blueprint(10, "SGSU CET Big");
    const b = await saveEntranceSetup(String(big._id), setup, adminId);
    await expect(generateSlotPapers(b.id, adminId)).rejects.toMatchObject({ code: "INSUFFICIENT_QUESTIONS", details: { needsApproval: true } });
    const ok = await generateSlotPapers(b.id, adminId, { allowReuse: true });
    expect(ok.slotRecords.some((s) => (s.overlap?.sharedWithEarlierSlots ?? 0) > 0)).toBe(true);

    const pub = await publishEntrance(entranceId, adminId);
    expect(pub.status).toBe("published");
    expect(pub.slotRecords.every((s) => s.paperStatus === "Published" && s.status === "open")).toBe(true);
  });

  it("course decides the track; 12th Appearing / Appeared and 12th Passed are both accepted", async () => {
    const { registrationOptions } = await import("@/services/cet.service");
    const tech = await registrationOptions(courseBTech, "12th_passed");
    expect(tech.examinationType).toBe("technical");
    expect(tech.exams.map((e) => e.id)).toEqual([entranceId]);
    expect(tech.exams[0].slots).toHaveLength(4);
    expect((await registrationOptions(courseBTech, "12th_appearing")).exams).toHaveLength(1);
    expect((await registrationOptions(courseBBA, "12th_passed")).exams).toHaveLength(0);
    // Only the two 12th qualifications; appearing students give the expected year and no percentage.
    expect(registrationSchema.safeParse({ ...regInput(), qualification: "college" }).success).toBe(false);
    const appearing = registrationSchema.safeParse({ ...regInput(), qualification: "12th_appearing", academic: { schoolName: "KV", board: "CBSE", stream: "Science (PCM)", passingYear: "2026" } });
    expect(appearing.success).toBe(true);
    expect(registrationSchema.safeParse({ ...regInput(), academic: { schoolName: "KV", board: "CBSE", stream: "", passingYear: "2026" } }).success).toBe(false);
  });

  it("free registration: credentials emailed immediately – no slot, no payment; duplicates and staff emails refused", async () => {
    const { createRegistration } = await import("@/services/cet.service");
    const { User, CetRegistration, EmailNotification } = await import("@/models");
    await expect(createRegistration(regInput({ courseId: courseBTech, branch: "Fashion Design" }))).rejects.toThrow(/valid branch/);
    mails.length = 0;
    const r = await createRegistration(regInput({ courseId: courseBTech, branch: "Computer Science Engineering" }));
    expect(r.applicationNumber).toMatch(/^CET\d{4}\d{6}$/);
    expect(r.emailStatus).toBe("sent");
    const reg = await CetRegistration.findOne({ applicationNumber: r.applicationNumber }).lean();
    expect(reg).toMatchObject({ status: "registered", paymentStatus: "pending", slotId: null, entranceExamId: null, examinationType: "technical" });
    expect(reg!.studentId).toBeTruthy();
    sid = String(reg!.studentId);
    regId = String(reg!._id);
    const u = await User.findById(sid).select("+passwordHash").lean();
    expect(u).toMatchObject({ role: "STUDENT", status: "active", loginId: reg!.loginId });
    loginId = reg!.loginId!;
    const mail = mails.find((m) => m.subject === "SGSU CET – Registration Successful | Your Login Credentials")!;
    expect(mail.text).toContain(loginId);
    expect(mail.text).toContain("review your preferred course, select your examination slot");
    password = /Password: (\S+)/.exec(mail.text)![1];
    expect(password).toMatch(/^Aara@2007\d{3}$/);
    // The password never reaches the database or the email log.
    const dump = JSON.stringify(await mongoose.connection.db!.collection("emailnotifications").find().toArray()) + JSON.stringify(await CetRegistration.find().lean());
    expect(dump).not.toContain(password);
    expect(await EmailNotification.countDocuments({ type: "credentials", status: "sent", registrationId: reg!._id })).toBe(1);
    const { authenticate, changePassword, requestPasswordReset } = await import("@/services/auth.service");
    await expect(authenticate(loginId, password)).resolves.toBeTruthy();
    await expect(authenticate(loginId.toLowerCase(), password)).resolves.toBeTruthy();
    await expect(authenticate("aarav@test.sgsu", password)).resolves.toBeTruthy();
    await expect(authenticate(loginId, "wrong-pass1")).rejects.toThrow("Incorrect email or password.");
    await expect(changePassword(sid, password, "Other@20261")).rejects.toThrow(/cannot change their password/);
    expect(await requestPasswordReset("aarav@test.sgsu")).toEqual({ delivered: false });
    // One open registration per email.
    await expect(createRegistration(regInput({ courseId: courseBTech, branch: "Computer Science Engineering" }))).rejects.toThrow(/already registered/);
    // A 12th-appearing student registers too.
    const ap = await createRegistration(regInput({ courseId: courseBTech, branch: "Computer Science Engineering", email: "neha@test.sgsu", confirmEmail: "neha@test.sgsu", fullName: "Neha Rao", qualification: "12th_appearing", academic: { schoolName: "KV", board: "CBSE", stream: "Science (PCM)", passingYear: "2026" } }));
    expect((await CetRegistration.findOne({ applicationNumber: ap.applicationNumber }).lean())!.qualification).toBe("12th_appearing");
  });

  it("booking: course change is audited and switches the track; slot held → failed payment releases it → discount → paid once", async () => {
    const m = await import("@/services/cet.service");
    const { ExaminationSlot, CetRegistration, CetPayment } = await import("@/models");
    let b = (await m.studentBooking(sid))!;
    expect(b.registration).toMatchObject({ status: "registered", slotStatus: "not_booked", category: "Technical" });
    expect(b.canEditCourse).toBe(true);
    expect(b.exams.map((e) => e.id)).toEqual([entranceId]);
    expect(b.exams[0]).toMatchObject({ originalAmount: 500, finalAmount: 500 });
    // B.Tech → BBA: Non-Technical, no matching examination; personal details untouched.
    b = (await m.changePreferredCourse(sid, { courseId: courseBBA, branch: "" }))!;
    expect(b.registration).toMatchObject({ course: "BBA", category: "Non-Technical", fullName: "Aarav Mehta" });
    expect(b.exams).toHaveLength(0);
    b = (await m.changePreferredCourse(sid, { courseId: courseBTech, branch: "Computer Science Engineering" }))!;
    expect(b.registration.courseChanges).toHaveLength(2);
    const reg0 = await CetRegistration.findById(regId).lean();
    expect(reg0!.courseChanges[0]).toMatchObject({ fromCourse: "B.Tech", toCourse: "BBA", fromCategory: "technical", toCategory: "non_technical", by: "student" });

    const slot = b.exams[0].slots[0]; // capacity 1
    b = (await m.bookSlot(sid, { entranceExamId: entranceId, slotId: slot.id }))!;
    expect(b.registration).toMatchObject({ status: "payment_pending", slotStatus: "reserved" });
    expect(b.selected).toMatchObject({ slotId: slot.id, finalAmount: 500 });
    expect((await ExaminationSlot.findById(slot.id).lean())!.reservedSeats).toBe(1);
    // The 12th-appearing student cannot take the same (full) slot.
    const neha = await CetRegistration.findOne({ email: "neha@test.sgsu" }).lean();
    await expect(m.bookSlot(String(neha!.studentId), { entranceExamId: entranceId, slotId: slot.id })).rejects.toThrow(/full/);
    // Failed payment: seat released, slot cleared.
    const failed = await m.studentMockPay(sid, "failed");
    expect(failed.status).toBe("payment_failed");
    expect((await ExaminationSlot.findById(slot.id).lean())!.reservedSeats).toBe(0);
    expect(await CetRegistration.findById(regId).lean()).toMatchObject({ status: "registered", slotId: null, paymentStatus: "failed" });
    // Admin discount (40 %) before payment.
    await m.assignDiscount(regId, { percent: 40, reason: "Merit" }, adminId);
    b = (await m.bookSlot(sid, { entranceExamId: entranceId, slotId: slot.id }))!;
    expect(b.selected).toMatchObject({ originalAmount: 500, discountPercent: 40, discountAmount: 200, finalAmount: 300 });
    mails.length = 0;
    const ok = await m.studentMockPay(sid, "success");
    expect(ok.status).toBe("confirmed");
    expect(ok.loginId).toBe(loginId);
    expect((await m.studentMockPay(sid, "success")).alreadyConfirmed).toBe(true);
    expect(await ExaminationSlot.findById(slot.id).lean()).toMatchObject({ reservedSeats: 0, confirmedBookings: 1 });
    const pay = await CetPayment.findOne({ registrationId: regId, status: "success" }).lean();
    expect(pay).toMatchObject({ amount: 300, originalAmount: 500, discountPercent: 40, discountAmount: 200, provider: "mock" });
    const mail = mails.find((x) => x.subject === "SGSU CET – Payment Successful & Examination Slot Confirmed")!;
    expect(mail.text).toContain(loginId);
    expect(mail.text).not.toContain(password);
    entryToken = /\/cet\/exam\/(\S+)/.exec(mail.text)![1];
    // Same account, same Login ID; course locked; discount locked.
    await expect(m.changePreferredCourse(sid, { courseId: courseBBA, branch: "" })).rejects.toThrow(/confirmed/);
    await expect(m.assignDiscount(regId, { percent: 10, reason: "" }, adminId)).rejects.toThrow(/already paid/);
    const apps = await m.myApplications(sid);
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({ applicationNumber: reg0!.applicationNumber, status: "upcoming" });
    // Admin pages: registered (unpaid) vs payment successful.
    const unpaid = await m.listRegistrations({ view: "registered" });
    const paid = await m.listRegistrations({ view: "paid" });
    expect(unpaid.map((r) => r.email)).toEqual(["neha@test.sgsu"]);
    expect(paid.map((r) => r.email)).toEqual(["aarav@test.sgsu"]);
    expect(paid[0]).toMatchObject({ bookingStatus: "Slot confirmed", paidAmount: 300, courseChanges: 2 });
    const d = await m.registrationDetails(regId);
    expect(d.courseChanges).toHaveLength(2);
    expect(d.payment.fee).toMatchObject({ originalAmount: 500, finalAmount: 300 });
    expect(d.login.loginId).toBe(loginId);
    expect(JSON.stringify(d)).not.toMatch(/passwordHash|Aara@/);
    // Payment reminder only for unpaid students.
    await expect(m.sendPaymentReminder(regId, adminId)).rejects.toThrow(/already paid/);
    expect((await m.sendPaymentReminder(String(neha!._id), adminId)).emailStatus).toBe("sent");
  });

  it("examination link: schedule before sign-in, name + Login ID + password checked, other students refused", async () => {
    const { entryPage, verifyEntryLogin } = await import("@/services/cet.service");
    const page = await entryPage(entryToken, null);
    expect(page).toMatchObject({ status: "upcoming", signedIn: false, examPath: null });
    expect(JSON.stringify(page)).not.toContain("Aarav");
    await expect(verifyEntryLogin({ token: entryToken, fullName: "Someone Else", loginId, password })).rejects.toThrow('Full name does not match your registration. Enter it exactly as registered: "Aarav Mehta".');
    await expect(verifyEntryLogin({ token: entryToken, fullName: "Someone Else", loginId, password: "bad-pass1" })).rejects.toThrow("Unable to verify your examination credentials");
    await expect(verifyEntryLogin({ token: entryToken, fullName: "Aarav Mehta", loginId: "aarav@test.sgsu", password })).resolves.toMatchObject({ status: "upcoming" });
    const ok = await verifyEntryLogin({ token: entryToken, fullName: "  aarav   MEHTA ", loginId, password });
    expect(ok).toMatchObject({ status: "upcoming", mustChangePassword: false });
    expect(ok.examPath).toMatch(/^\/exam\//);
  });

  it("photograph + identity document: required before starting; encrypted, owner/admin only; admin review", async () => {
    const m = await import("@/services/cet.service");
    const { StudentDocument } = await import("@/models");
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(3000, 7)]);
    const pdf = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(3000, 65)]);
    expect((await m.documentsReady(sid)).ready).toBe(false);
    await expect(m.uploadDocument(sid, { kind: "photo", documentType: "", consent: false, file: png, live: true })).rejects.toThrow(/privacy notice/);
    await expect(m.uploadDocument(sid, { kind: "photo", documentType: "", consent: true, file: pdf, live: true })).rejects.toThrow(/again with your camera/);
    await expect(m.uploadDocument(sid, { kind: "identity", documentType: "aadhaar_full", consent: true, file: pdf })).rejects.toThrow(/Only the Aadhaar card/);
    await expect(m.uploadDocument(sid, { kind: "identity", documentType: "masked_aadhaar", consent: true, file: Buffer.from("MZ not a document") })).rejects.toThrow(/JPG, PNG or PDF/);
    await expect(m.uploadDocument(sid, { kind: "identity", documentType: "pan", consent: true, file: pdf })).rejects.toThrow(/Only the Aadhaar card/);
    // A saved photo (not captured live) is refused.
    await expect(m.uploadDocument(sid, { kind: "photo", documentType: "", consent: true, file: png })).rejects.toThrow(/live with the camera/);
    await m.uploadDocument(sid, { kind: "photo", documentType: "", consent: true, file: png, live: true });
    const st = await m.uploadDocument(sid, { kind: "identity", documentType: "masked_aadhaar", consent: true, file: pdf });
    expect(st.photo?.status).toBe("uploaded");
    expect(st.identity).toMatchObject({ status: "uploaded", documentType: "masked_aadhaar" });
    expect((await m.documentsReady(sid)).ready).toBe(true);
    // Stored encrypted (the raw bytes never appear in the bucket), read back intact by the owner / an admin only.
    const doc = await StudentDocument.findOne({ studentId: sid, kind: "identity", replaced: false }).lean();
    const chunks = await mongoose.connection.db!.collection("studentdocs.chunks").find({ files_id: doc!.fileId }).toArray();
    expect(Buffer.concat(chunks.map((c) => Buffer.from(c.data.buffer))).includes(Buffer.from("%PDF-1.4"))).toBe(false);
    expect((await m.readDocument(String(doc!._id), { id: sid, role: "STUDENT" })).body.equals(pdf)).toBe(true);
    expect((await m.readDocument(String(doc!._id), { id: adminId, role: "ADMIN" })).body.equals(pdf)).toBe(true);
    const other = await createStudentUser();
    await expect(m.readDocument(String(doc!._id), { id: String(other._id), role: "STUDENT" })).rejects.toThrow(/not found/i);
    // Admin review: re-upload request reaches the student; verified documents are locked.
    mails.length = 0;
    await expect(m.reviewDocument(String(doc!._id), { action: "reupload", remarks: "" }, adminId)).rejects.toThrow(/reason/);
    await m.reviewDocument(String(doc!._id), { action: "reupload", remarks: "Blurry copy" }, adminId);
    expect(mails[0].subject).toMatch(/upload your Aadhaar card again/);
    expect((await m.documentsReady(sid)).ready).toBe(false);
    await m.uploadDocument(sid, { kind: "identity", documentType: "masked_aadhaar", consent: true, file: pdf });
    const fresh = await StudentDocument.findOne({ studentId: sid, kind: "identity", replaced: false }).lean();
    await m.reviewDocument(String(fresh!._id), { action: "verify", remarks: "" }, adminId);
    await expect(m.uploadDocument(sid, { kind: "identity", documentType: "masked_aadhaar", consent: true, file: pdf })).rejects.toThrow(/already verified/);
    const d = await m.registrationDetails(regId);
    expect(d.documents.map((x) => x.status).sort()).toEqual(["uploaded", "verified"]);
  });

  it("slot papers: only the booked student can start; 10 warnings without any screen freeze, the 11th terminates", async () => {
    const { Exam, ExaminationSlot, CetRegistration, Attempt, StudentDocument } = await import("@/models");
    const { startAttempt, recordIntegrityEvent, saveAnswers, getAttemptForStudent } = await import("@/services/attempt.service");
    const reg = await CetRegistration.findById(regId).lean();
    const now = Date.now();
    const slotExam = await Exam.findById(reg!.examId).lean();
    const slotDoc = await ExaminationSlot.findById(reg!.slotId).lean();
    expect(new Date(slotExam!.hardEndAt!).getTime()).toBe(new Date(slotDoc!.endAt).getTime());
    expect(slotExam!.settings?.security?.maxWarnings).toBe(11);
    await Exam.updateOne({ _id: reg!.examId }, { $set: { startDate: new Date(now - 60_000), endDate: new Date(now + 30 * 60_000), hardEndAt: new Date(now + 30 * 60_000) } });
    await ExaminationSlot.updateOne({ _id: reg!.slotId }, { $set: { startAt: new Date(now - 60_000), endAt: new Date(now + 2 * 3_600_000) } });
    const other = await createStudentUser();
    await expect(startAttempt(reg!.examId as never, String(other._id))).rejects.toThrow(/not booked/);
    // Documents are required before starting.
    await StudentDocument.updateMany({ studentId: sid }, { $set: { status: "rejected" } });
    await expect(startAttempt(reg!.examId as never, sid)).rejects.toThrow(/Upload your photograph and Aadhaar card/);
    await StudentDocument.updateMany({ studentId: sid, replaced: false }, { $set: { status: "uploaded" } });
    const { attemptId } = await startAttempt(reg!.examId as never, sid);
    const a0 = await Attempt.findById(attemptId).lean();
    expect(new Date(a0!.deadlineAt).getTime()).toBe(now + 30 * 60_000);
    let n = 0;
    const violation = () => recordIntegrityEvent(attemptId, sid, { eventType: "tab_hidden", clientEventId: `tab-${++n}-${now}` } as never);
    const pause = () => new Promise((r) => setTimeout(r, 2100));
    for (let i = 1; i <= 10; i++) {
      const w = await violation();
      expect(w).toMatchObject({ counted: true, warningCount: i, progressive: true, freezeUntil: null, finalized: false, maxWarnings: 11 });
      await pause();
    }
    // No freeze: the exam stays interactive and answers save; the deadline never moves.
    const view = await getAttemptForStudent(attemptId, sid);
    expect(view.freezeUntil).toBeNull();
    const save = await saveAnswers(attemptId, sid, [{ examQuestionId: view.questions[0].id, selectedOption: 1, seq: 1 }]);
    expect(save.applied).toEqual([view.questions[0].id]);
    expect(new Date((await Attempt.findById(attemptId).lean())!.deadlineAt).getTime()).toBe(new Date(a0!.deadlineAt).getTime());
    const w11 = await violation();
    expect(w11).toMatchObject({ counted: true, warningCount: 11, finalized: true });
    const done = await Attempt.findById(attemptId).lean();
    expect(["terminated", "auto_submitted"]).toContain(done!.status);
    expect(done!.freezes ?? []).toHaveLength(0);
  });

  it("score is shown and emailed once, as soon as the attempt ends (even while the slot runs), with the score only", async () => {
    const { sendDueResultEmails, myApplications } = await import("@/services/cet.service");
    const { CetRegistration, EmailNotification, Exam } = await import("@/models");
    const reg = await CetRegistration.findOne({ status: "confirmed" }).lean();
    // Even an older slot paper set to "after the slot" now releases the score at once.
    await Exam.updateOne({ _id: reg!.examId }, { $set: { "settings.resultRelease": "after_end", endDate: new Date(Date.now() + 30 * 60_000) } });
    mails.length = 0;
    expect((await sendDueResultEmails()).resultEmails).toBe(1);
    expect((await sendDueResultEmails()).resultEmails).toBe(0);
    const exam = await Exam.findById(reg!.examId).lean();
    expect(exam!.settings?.allowAnswerReview).toBe(false);
    expect(exam!.settings?.resultRelease).toBe("immediate");
    expect(await EmailNotification.countDocuments({ type: "result", registrationId: reg!._id })).toBe(1);
    const mail = mails.find((m) => m.subject === "SGSU CET – Your Examination Score")!;
    expect(mail.text).toMatch(/YOUR SCORE: -?\d+(\.\d+)? \/ \d+/);
    expect(mail.text).not.toMatch(/correct option|answer key/i);
    // Student home shows the same score.
    const apps = await myApplications(String(reg!.studentId));
    expect(apps[0].completed).toBe(true);
    expect(apps[0].result).toBeTruthy();
    expect(apps[0].resultNotice).toBe("Your personal interview will come in soon.");
    const { getStudentResult } = await import("@/services/results.service");
    const res = await getStudentResult(apps[0].attemptId!, String(reg!.studentId));
    expect(res.cet).toMatchObject({ notice: "Your personal interview will come in soon.", applicationNumber: reg!.applicationNumber });
  });

  it("exam-day reminder is sent once and never contains a password", async () => {
    const { sendDueReminders } = await import("@/services/cet.service");
    const { CetRegistration, ExaminationSlot, EmailNotification } = await import("@/models");
    const reg = await CetRegistration.findOne({ status: "confirmed" }).lean();
    const slot = await ExaminationSlot.findById(reg!.slotId).lean();
    // 9:00 AM IST on the slot's date, slot still running.
    const at = new Date(`${slot!.date}T09:00:00+05:30`);
    await ExaminationSlot.updateOne({ _id: slot!._id }, { $set: { endAt: new Date(at.getTime() + 3_600_000 * 8) } });
    mails.length = 0;
    await sendDueReminders(at);
    await sendDueReminders(at);
    expect(await EmailNotification.countDocuments({ type: "reminder", registrationId: reg!._id })).toBe(1);
    expect(mails[0].subject).toBe("SGSU CET – Your Examination Is Scheduled for Today");
    expect(mails[0].text).not.toMatch(/Password:/);
  });

  it("mock payment is unavailable on a public production server", async () => {
    const { paymentMode } = await import("@/services/cet.service");
    const env = process.env as Record<string, string | undefined>;
    const saved = { NODE_ENV: env.NODE_ENV, PAYMENT_MODE: env.PAYMENT_MODE, MOCK: env.MOCK_PAYMENTS_ALLOWED };
    env.NODE_ENV = "production";
    env.PAYMENT_MODE = "mock";
    delete env.MOCK_PAYMENTS_ALLOWED;
    expect(paymentMode()).toBe("disabled");
    env.MOCK_PAYMENTS_ALLOWED = "true";
    expect(paymentMode()).toBe("mock");
    // Restore (an env var set to undefined would become the string "undefined").
    for (const [k, v] of [["NODE_ENV", saved.NODE_ENV], ["PAYMENT_MODE", saved.PAYMENT_MODE], ["MOCK_PAYMENTS_ALLOWED", saved.MOCK]] as const) if (v === undefined) delete env[k]; else env[k] = v;
  });

  it("admin reschedules a terminated student to a later slot: new paper, new link, old score leaves the ranking", async () => {
    const { rescheduleOptions, rescheduleRegistration, myApplications, entranceRanking } = await import("@/services/cet.service");
    const { CetRegistration, ExaminationSlot, Result } = await import("@/models");
    const reg = await CetRegistration.findOne({ entranceExamId: entranceId, status: "confirmed" }).lean();
    const fromSlot = await ExaminationSlot.findById(reg!.slotId).lean();
    const opts = await rescheduleOptions(String(reg!._id));
    expect(opts.slots.every((s) => s.id !== String(reg!.slotId))).toBe(true);
    const target = opts.slots.find((s) => s.ready && s.available !== 0)!;
    expect(target).toBeTruthy();
    await expect(rescheduleRegistration(String(reg!._id), { slotId: String(reg!.slotId) }, adminId)).rejects.toThrow(/already booked/);
    const beforeTarget = await ExaminationSlot.findById(target.id).lean();
    mails.length = 0;
    const out = await rescheduleRegistration(String(reg!._id), { slotId: target.id, reason: "Camera driver crashed" }, adminId);
    expect(out.emailStatus).toBe("sent");
    const after = await CetRegistration.findById(reg!._id).lean();
    expect(String(after!.slotId)).toBe(target.id);
    expect(String(after!.examId)).not.toBe(String(reg!.examId));
    expect(after!.entryTokenHash).not.toBe(reg!.entryTokenHash);
    expect(after!.reschedules).toHaveLength(1);
    expect(after!.reschedules[0].reason).toBe("Camera driver crashed");
    // Seats moved.
    expect((await ExaminationSlot.findById(target.id).lean())!.confirmedBookings).toBe(beforeTarget!.confirmedBookings + 1);
    expect((await ExaminationSlot.findById(fromSlot!._id).lean())!.confirmedBookings).toBe(Math.max(0, fromSlot!.confirmedBookings - 1));
    // Old score kept for audit but superseded → not in the ranking; the student is "scheduled" again.
    expect(await Result.countDocuments({ examId: reg!.examId, studentId: reg!.studentId, superseded: false })).toBe(0);
    const rk = await entranceRanking(entranceId);
    expect(rk.rows.some((r: { applicationNumber: string }) => r.applicationNumber === reg!.applicationNumber)).toBe(false);
    const apps = await myApplications(String(reg!.studentId));
    expect(apps[0].completed).toBe(false);
    // Email: new slot + new link, never the password.
    const mail = mails.find((m) => m.subject === "SGSU CET – Your Examination Has Been Rescheduled")!;
    expect(mail.text).toContain(target.label);
    expect(mail.text).toMatch(/\/cet\/exam\//);
    expect(mail.text).not.toMatch(/Password: [A-Z][a-z]{3}@/);
  });

  it("Razorpay: switched on by env keys only; server-side order amount; signature verified; webhook idempotent", async () => {
    const crypto = await import("node:crypto");
    const { createRegistration, studentBooking, bookSlot, studentRazorpayOrder, studentMockPay, razorpayConfirm, paymentMode, listRegistrations, rescheduleRegistration } = await import("@/services/cet.service");
    const { CetRegistration, CetPayment } = await import("@/models");
    const saved = { mode: process.env.PAYMENT_MODE, id: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET };
    const realFetch = global.fetch;
    try {
      process.env.PAYMENT_MODE = "razorpay";
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.RAZORPAY_KEY_SECRET;
      // Without keys the fee cannot be collected: payments stay off.
      expect(paymentMode()).toBe("disabled");
      process.env.RAZORPAY_KEY_ID = "rzp_test_abc123";
      process.env.RAZORPAY_KEY_SECRET = "test_secret_xyz";
      expect(paymentMode()).toBe("razorpay");

      const sent: { amount: number }[] = [];
      global.fetch = (async (_url: string, init: { body: string }) => {
        sent.push(JSON.parse(init.body));
        return new Response(JSON.stringify({ id: "order_TEST123", amount: sent.at(-1)!.amount, currency: "INR" }), { status: 200 });
      }) as never;

      const r = await createRegistration(regInput({ courseId: courseBTech, branch: "Computer Science Engineering", email: "rzp@test.sgsu", confirmEmail: "rzp@test.sgsu", fullName: "Riya Kapoor" }));
      const rreg = await CetRegistration.findOne({ applicationNumber: r.applicationNumber }).lean();
      const rsid = String(rreg!.studentId);
      const bk = (await studentBooking(rsid))!;
      expect(bk.paymentMode).toBe("razorpay");
      const slot = bk.exams[0].slots.find((x) => x.available !== 0)!;
      await bookSlot(rsid, { entranceExamId: entranceId, slotId: slot.id });
      const order = await studentRazorpayOrder(rsid);
      expect(order).toMatchObject({ keyId: "rzp_test_abc123", orderId: "order_TEST123" });
      // Amount comes from the server (fee × 100 paise), never from the browser.
      const fee = (await (await import("@/models")).EntranceExam.findById(entranceId).lean())!.fee;
      expect(sent[0].amount).toBe(Math.round(fee * 100));

      await expect(razorpayConfirm("order_TEST123", "pay_1", { signature: "bad", studentId: rsid })).rejects.toThrow(/verification failed/);
      expect((await CetRegistration.findOne({ email: "rzp@test.sgsu" }).lean())!.status).not.toBe("confirmed");
      const sig = crypto.createHmac("sha256", "test_secret_xyz").update("order_TEST123|pay_1").digest("hex");
      // Someone else's account cannot confirm this order.
      await expect(razorpayConfirm("order_TEST123", "pay_1", { signature: sig, studentId: sid })).rejects.toThrow(/another application/);
      const ok = await razorpayConfirm("order_TEST123", "pay_1", { signature: sig, studentId: rsid });
      expect(ok.status).toBe("confirmed");
      expect(ok.loginId).toBe(rreg!.loginId);
      // The webhook arriving later does not confirm twice.
      const again = await razorpayConfirm("order_TEST123", "pay_1", { fromWebhook: true });
      expect(again.alreadyConfirmed).toBe(true);
      expect(await CetPayment.countDocuments({ registrationId: rreg!._id, provider: "razorpay", status: "success" })).toBe(1);
      expect(await CetPayment.exists({ registrationId: rreg!._id, paymentId: "pay_1", isTest: true })).toBeTruthy();
      // Mock payments are refused while Razorpay is on.
      await expect(studentMockPay(rsid, "success")).resolves.toMatchObject({ alreadyConfirmed: true });

      // Paid, but the seat expired and the slot filled up meanwhile: the payment is kept and the admin confirms a slot.
      const neha = await CetRegistration.findOne({ email: "neha@test.sgsu" }).lean();
      const nsid = String(neha!.studentId);
      const target = (await studentBooking(nsid))!.exams[0].slots.find((x) => x.available !== 0 && x.id !== slot.id)!;
      await bookSlot(nsid, { entranceExamId: entranceId, slotId: target.id });
      sent.length = 0;
      global.fetch = (async (_url: string, init: { body: string }) => {
        sent.push(JSON.parse(init.body));
        return new Response(JSON.stringify({ id: "order_TEST456", amount: sent.at(-1)!.amount, currency: "INR" }), { status: 200 });
      }) as never;
      await studentRazorpayOrder(nsid);
      const { ExaminationSlot } = await import("@/models");
      await CetRegistration.updateOne({ _id: neha!._id }, { $set: { seatHeld: false } });
      const t = await ExaminationSlot.findById(target.id).lean();
      await ExaminationSlot.updateOne({ _id: target.id }, { $set: { capacity: t!.confirmedBookings, reservedSeats: 0 } });
      const parked = await razorpayConfirm("order_TEST456", "pay_2", { fromWebhook: true });
      expect(parked.status).toBe("paid_slot_pending");
      expect(await CetRegistration.findById(neha!._id).lean()).toMatchObject({ status: "paid_slot_pending", paymentStatus: "successful" });
      const paid = await listRegistrations({ view: "paid" });
      expect(paid.find((x) => x.email === "neha@test.sgsu")!.bookingStatus).toBe("Slot confirmation pending");
      await ExaminationSlot.updateOne({ _id: target.id }, { $set: { capacity: 50 } });
      const fixed = await rescheduleRegistration(String(neha!._id), { slotId: target.id }, adminId);
      expect(fixed.emailStatus).toBe("sent");
      expect((await CetRegistration.findById(neha!._id).lean())!.status).toBe("confirmed");
    } finally {
      global.fetch = realFetch;
      process.env.PAYMENT_MODE = saved.mode;
      if (saved.id === undefined) delete process.env.RAZORPAY_KEY_ID; else process.env.RAZORPAY_KEY_ID = saved.id;
      if (saved.secret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = saved.secret;
      if (saved.mode === undefined) delete process.env.PAYMENT_MODE;
    }
  });

  it("Razorpay webhook signature: only the exact body signed with the webhook secret is accepted", async () => {
    const crypto = await import("node:crypto");
    const { verifyWebhookSignature, verifyCheckoutSignature } = await import("@/lib/razorpay");
    const body = JSON.stringify({ event: "payment.captured" });
    const sig = crypto.createHmac("sha256", "whsec").update(body).digest("hex");
    expect(verifyWebhookSignature(body, sig, "whsec")).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig, "whsec")).toBe(false);
    expect(verifyWebhookSignature(body, sig, "")).toBe(false);
    expect(verifyCheckoutSignature("o", "p", "x", "")).toBe(false);
  });

  it("discount codes: common + one-time codes, higher of admin/code discount, used only after payment; same with Razorpay", async () => {
    const crypto = await import("node:crypto");
    const m = await import("@/services/cet.service");
    const { CetRegistration, CetPayment, DiscountCode } = await import("@/models");
    const reg = async (n: string) => {
      const r = await m.createRegistration(regInput({ courseId: courseBTech, branch: "Computer Science Engineering", email: `${n}@test.sgsu`, confirmEmail: `${n}@test.sgsu`, fullName: `Cpn ${n}` }));
      const sid = String((await CetRegistration.findOne({ applicationNumber: r.applicationNumber }).lean())!.studentId);
      const slot = (await m.studentBooking(sid))!.exams[0].slots.find((x) => x.available !== 0)!;
      await m.bookSlot(sid, { entranceExamId: entranceId, slotId: slot.id });
      return sid;
    };
    // Admin creates codes.
    await expect(m.createCoupons({ kind: "common", code: "MERIT40", count: 1, prefix: "", percent: 40, maxUses: 2, expiresAt: null, entranceExamId: null, note: "" }, adminId)).resolves.toMatchObject({ created: ["MERIT40"] });
    await expect(m.createCoupons({ kind: "common", code: "MERIT40", count: 1, prefix: "", percent: 50, maxUses: null, expiresAt: null, entranceExamId: null, note: "" }, adminId)).rejects.toThrow(/already exists/);
    await m.createCoupons({ kind: "common", code: "OLD50", count: 1, prefix: "", percent: 50, maxUses: null, expiresAt: new Date(Date.now() + 60_000), entranceExamId: null, note: "" }, adminId);
    const batch = await m.createCoupons({ kind: "single", code: "", count: 3, prefix: "SCHOL", percent: 50, maxUses: null, expiresAt: null, entranceExamId: entranceId, note: "Scholarship" }, adminId);
    expect(batch.created).toHaveLength(3);
    for (const c of batch.created) expect(c).toMatch(/^SCHOL-50-[A-HJ-NP-Z2-9]{6}$/);

    // Student A: wrong code → clear message; MERIT40 (40%) → ₹300.
    const a = await reg("cpna");
    await expect(m.applyCoupon(a, "NOPE")).rejects.toThrow("This discount code is not valid.");
    let b = (await m.applyCoupon(a, " merit40 "))!;
    expect(b.selected).toMatchObject({ originalAmount: 500, discountPercent: 40, finalAmount: 300, couponCode: "MERIT40" });
    // Admin gives 20 %: the higher (code 40 %) stays; admin 60 % would win.
    const aReg = await CetRegistration.findOne({ email: "cpna@test.sgsu" }).lean();
    await m.assignDiscount(String(aReg!._id), { percent: 20, reason: "" }, adminId);
    expect((await m.studentBooking(a))!.selected).toMatchObject({ discountPercent: 40, couponCode: "MERIT40" });
    await m.assignDiscount(String(aReg!._id), { percent: 60, reason: "" }, adminId);
    b = (await m.studentBooking(a))!;
    expect(b.selected).toMatchObject({ discountPercent: 60, finalAmount: 200, couponCode: null });
    await m.assignDiscount(String(aReg!._id), { percent: 0, reason: "" }, adminId);
    // Not counted until paid; a failed payment does not use it.
    expect((await DiscountCode.findOne({ code: "MERIT40" }).lean())!.usedCount).toBe(0);
    await m.studentMockPay(a, "failed");
    expect((await DiscountCode.findOne({ code: "MERIT40" }).lean())!.usedCount).toBe(0);
    const slotA = (await m.studentBooking(a))!.exams[0].slots.find((x) => x.available !== 0)!;
    await m.bookSlot(a, { entranceExamId: entranceId, slotId: slotA.id });
    expect((await m.studentBooking(a))!.selected!.finalAmount).toBe(300);
    await m.studentMockPay(a, "success");
    expect((await DiscountCode.findOne({ code: "MERIT40" }).lean())!.usedCount).toBe(1);
    expect(await CetPayment.findOne({ registrationId: aReg!._id, status: "success" }).lean()).toMatchObject({ amount: 300, discountPercent: 40, couponCode: "MERIT40" });
    await expect(m.applyCoupon(a, "OLD50")).rejects.toThrow(/already complete/);
    const paidRow = (await m.listRegistrations({ view: "paid" })).find((r) => r.email === "cpna@test.sgsu")!;
    expect(paidRow).toMatchObject({ couponCode: "MERIT40", paidAmount: 300 });

    // One-time code: first student owns it, a second student is refused.
    const s1 = await reg("cpnb");
    const s2 = await reg("cpnc");
    expect((await m.applyCoupon(s1, batch.created[0]))!.selected).toMatchObject({ finalAmount: 250 });
    await expect(m.applyCoupon(s2, batch.created[0])).rejects.toThrow("This discount code has already been used.");
    // Common code limit: MERIT40 has 2 uses; one used → s2 may still take it.
    await m.applyCoupon(s2, "MERIT40");
    // Code switched off before payment: removed at checkout, the student sees the full fee.
    const old = await DiscountCode.findOne({ code: "MERIT40" }).lean();
    await m.setCouponActive(String(old!._id), false, adminId);
    await expect(m.studentMockPay(s2, "success")).rejects.toThrow(/MERIT40 can no longer be used.*fee has been updated/);
    expect((await m.studentBooking(s2))!.selected).toMatchObject({ finalAmount: 500, couponCode: null });
    await m.setCouponActive(String(old!._id), true, adminId);
    // Expired.
    await DiscountCode.updateOne({ code: "OLD50" }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(m.applyCoupon(s2, "OLD50")).rejects.toThrow("This discount code has expired.");
    // Five wrong codes in a row (the expired one counts) → short lock.
    for (let i = 0; i < 3; i++) await expect(m.applyCoupon(s2, `BAD${i}X`)).rejects.toThrow(/not valid/);
    await expect(m.applyCoupon(s2, "BAD9X")).rejects.toThrow(/not valid/);
    await expect(m.applyCoupon(s2, "MERIT40")).rejects.toThrow(/Too many wrong codes/);
    await CetRegistration.updateOne({ email: "cpnc@test.sgsu" }, { $set: { couponLockedUntil: null } });
    // 100 % code: nothing to pay, confirmed directly.
    await m.createCoupons({ kind: "common", code: "FREE100", count: 1, prefix: "", percent: 100, maxUses: 1, expiresAt: null, entranceExamId: null, note: "" }, adminId);
    expect((await m.applyCoupon(s2, "FREE100"))!.selected).toMatchObject({ finalAmount: 0 });
    expect((await m.studentMockPay(s2, "success")).status).toBe("confirmed");
    expect(await CetPayment.findOne({ registrationId: (await CetRegistration.findOne({ email: "cpnc@test.sgsu" }).lean())!._id, status: "success" }).lean()).toMatchObject({ provider: "waived", amount: 0, couponCode: "FREE100" });
    const list = await m.listCoupons();
    expect(list.find((c) => c.code === "FREE100")).toMatchObject({ usedCount: 1, state: "used_up" });
    expect(list.find((c) => c.code === batch.created[0])).toMatchObject({ kind: "single", student: "Cpn cpnb", usedCount: 0 });

    // Razorpay: the order is created for the discounted amount (server-side), the code is used after verification.
    const saved = { mode: process.env.PAYMENT_MODE, id: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET };
    const realFetch = global.fetch;
    try {
      process.env.PAYMENT_MODE = "razorpay";
      process.env.RAZORPAY_KEY_ID = "rzp_test_abc123";
      process.env.RAZORPAY_KEY_SECRET = "test_secret_xyz";
      const sent: { amount: number }[] = [];
      global.fetch = (async (_url: string, init: { body: string }) => {
        sent.push(JSON.parse(init.body));
        return new Response(JSON.stringify({ id: "order_CPN1", amount: sent.at(-1)!.amount, currency: "INR" }), { status: 200 });
      }) as never;
      await m.studentRazorpayOrder(s1);
      expect(sent[0].amount).toBe(25000); // ₹250 in paise (50 % one-time code)
      const sig = crypto.createHmac("sha256", "test_secret_xyz").update("order_CPN1|pay_cpn1").digest("hex");
      expect((await m.razorpayConfirm("order_CPN1", "pay_cpn1", { signature: sig, studentId: s1 })).status).toBe("confirmed");
      expect((await DiscountCode.findOne({ code: batch.created[0] }).lean())!.usedCount).toBe(1);
      const p = await CetPayment.findOne({ orderId: "order_CPN1" }).lean();
      expect(p).toMatchObject({ amount: 250, couponCode: batch.created[0], status: "success", provider: "razorpay" });
    } finally {
      global.fetch = realFetch;
      if (saved.mode === undefined) delete process.env.PAYMENT_MODE; else process.env.PAYMENT_MODE = saved.mode;
      if (saved.id === undefined) delete process.env.RAZORPAY_KEY_ID; else process.env.RAZORPAY_KEY_ID = saved.id;
      if (saved.secret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = saved.secret;
    }
  });

  it("deleting an entrance examination removes its papers, slots, registrations, attempts and test-only students", async () => {
    const { deleteEntrance } = await import("@/services/cet.service");
    const m = await import("@/models");
    const before = await m.CetRegistration.find({ entranceExamId: entranceId }).lean();
    expect(before.length).toBeGreaterThan(0);
    const r = await deleteEntrance(entranceId, adminId);
    expect(r.registrations).toBe(before.length);
    expect(await m.EntranceExam.countDocuments({ _id: entranceId })).toBe(0);
    expect(await m.ExaminationSlot.countDocuments({ entranceExamId: entranceId })).toBe(0);
    expect(await m.CetRegistration.countDocuments({ entranceExamId: entranceId })).toBe(0);
    expect(await m.Exam.countDocuments({ "entrance.entranceExamId": new mongoose.Types.ObjectId(entranceId) })).toBe(0);
    expect(await m.User.countDocuments({ email: "aarav@test.sgsu" })).toBe(0);
    await expect(deleteEntrance(entranceId, adminId)).rejects.toThrow(/not found/i);
  });
});