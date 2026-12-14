import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { Attempt, IntegrityEvent } from "@/models";
import { examConfigSchema } from "@/lib/validation/exams";

let adminId: string;
const now = Date.now();

async function svc() {
  const [exam, attempt] = await Promise.all([import("@/services/exam.service"), import("@/services/attempt.service")]);
  return { ...exam, ...attempt };
}

async function exam(settings: Record<string, unknown>) {
  const { createExam, generateExamPaper, publishExam } = await svc();
  const e = await createExam(
    examConfigSchema.parse({
      title: `Policy ${Math.random()}`,
      durationMinutes: 60,
      totalQuestions: 5,
      startDate: new Date(now - 60_000).toISOString(),
      endDate: new Date(now + 86_400_000).toISOString(),
      subjectDistribution: [{ subject: "Physics", count: 5 }],
      settings,
    }),
    adminId,
  );
  await generateExamPaper(String(e._id), adminId);
  return publishExam(String(e._id), adminId);
}

beforeAll(async () => {
  await setupTestDb("security-policies");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 10, Medium: 10, Hard: 10 } });
});
afterAll(teardownTestDb);

describe("network disconnection policy", () => {
  it("auto-submit finalises only after the grace period; resume never does", async () => {
    const { startAttempt, finalizeDisconnectedAttempts, saveAnswers } = await svc();
    const auto = await exam({ security: { networkPolicy: "auto_submit", networkGraceSeconds: 90, fullscreen: false } });
    const resume = await exam({ security: { networkPolicy: "resume", fullscreen: false } });
    const s1 = await createStudentUser();
    const s2 = await createStudentUser();
    const s3 = await createStudentUser();
    const a1 = await startAttempt(auto._id, String(s1._id));
    const a2 = await startAttempt(auto._id, String(s2._id));
    const a3 = await startAttempt(resume._id, String(s3._id));
    // a1 and a3: silent for 2 minutes; a2: silent for 30 seconds (short interruption).
    await Attempt.updateOne({ _id: a1.attemptId }, { lastActivityAt: new Date(Date.now() - 120_000) });
    await Attempt.updateOne({ _id: a2.attemptId }, { lastActivityAt: new Date(Date.now() - 30_000) });
    await Attempt.updateOne({ _id: a3.attemptId }, { lastActivityAt: new Date(Date.now() - 120_000) });
    expect(await finalizeDisconnectedAttempts()).toBe(1);
    expect(await Attempt.findById(a1.attemptId).lean()).toMatchObject({ status: "auto_submitted", finalizationReason: "network_disconnected" });
    expect((await Attempt.findById(a2.attemptId).lean())?.status).toBe("in_progress");
    expect((await Attempt.findById(a3.attemptId).lean())?.status).toBe("in_progress");
    const ev = await IntegrityEvent.findOne({ attemptId: a1.attemptId, eventType: "network_disconnected" }).lean();
    expect(ev).toMatchObject({ reviewStatus: "informational", countedAsWarning: false });

    // A request arriving late (before the cron ran) is refused and the attempt is finalised.
    await Attempt.updateOne({ _id: a2.attemptId }, { lastActivityAt: new Date(Date.now() - 200_000) });
    await expect(saveAnswers(String(a2.attemptId), String(s2._id), [])).rejects.toThrow(/prolonged disconnection/);
    expect((await Attempt.findById(a2.attemptId).lean())?.finalizationReason).toBe("network_disconnected");
  });
});

describe("focus loss and head orientation", () => {
  it("focus loss counts only when enabled; head-orientation events are informational", async () => {
    const { startAttempt, recordIntegrityEvent } = await svc();
    const on = await exam({ security: { focusLossWarnings: true, fullscreen: false, maxWarnings: 3 } });
    const off = await exam({ security: { focusLossWarnings: false, fullscreen: false } });
    const s = await createStudentUser();
    const a = await startAttempt(on._id, String(s._id));
    const r = await recordIntegrityEvent(String(a.attemptId), String(s._id), { clientEventId: "blur-1", eventType: "window_blur" });
    expect(r).toMatchObject({ counted: true, warningCount: 1 });
    const h = await recordIntegrityEvent(String(a.attemptId), String(s._id), { clientEventId: "head-1", eventType: "head_turned_left", metadata: { durationMs: 6000 } });
    expect(h.counted).toBe(false);
    expect((await IntegrityEvent.findOne({ clientEventId: "head-1" }).lean())?.reviewStatus).toBe("informational");

    const s2 = await createStudentUser();
    const b = await startAttempt(off._id, String(s2._id));
    expect((await recordIntegrityEvent(String(b.attemptId), String(s2._id), { clientEventId: "blur-2", eventType: "window_blur" })).counted).toBe(false);
  });
});

describe("camera and microphone turned off", () => {
  it("submits only after the grace period, clears when the device returns, and an admin can restore", async () => {
    const { startAttempt, saveAnswers, finalizeDisconnectedAttempts, adminRestoreAttempt } = await svc();
    const e = await exam({ security: { fullscreen: false, camera: true, microphone: true, soundMonitoring: true, cameraDisconnectPolicy: "auto_submit", cameraGraceSeconds: 10, microphoneDisconnectPolicy: "auto_submit", microphoneGraceSeconds: 10 } });
    const s = await createStudentUser();
    const a = await startAttempt(e._id, String(s._id));
    const id = String(a.attemptId);
    // Camera goes off: the server starts its own clock.
    await saveAnswers(id, String(s._id), [], { camera: "off", microphone: "on" });
    expect((await Attempt.findById(id).lean())?.deviceOff?.cameraSince).toBeTruthy();
    // Back on within the grace period: cleared, nothing happens.
    await saveAnswers(id, String(s._id), [], { camera: "on", microphone: "on" });
    expect((await Attempt.findById(id).lean())?.deviceOff?.cameraSince).toBeNull();
    // Off again for longer than 10 s: the next report finalises the attempt.
    await saveAnswers(id, String(s._id), [], { camera: "on", microphone: "off" });
    await Attempt.updateOne({ _id: id }, { "deviceOff.microphoneSince": new Date(Date.now() - 15_000) });
    await expect(saveAnswers(id, String(s._id), [], { camera: "on", microphone: "off" })).rejects.toThrow(/microphone stayed off/);
    const done = await Attempt.findById(id).lean();
    expect(done).toMatchObject({ status: "auto_submitted", finalizationReason: "microphone_disconnected" });
    expect(await IntegrityEvent.countDocuments({ attemptId: id, eventType: "microphone_disconnected", countedAsWarning: false })).toBe(1);
    // A repeated report does not finalise twice.
    await expect(saveAnswers(id, String(s._id), [], { microphone: "off" })).rejects.toThrow(/already been submitted/);
    expect(await IntegrityEvent.countDocuments({ attemptId: id, eventType: "microphone_disconnected" })).toBe(1);

    // Admin review: a genuine failure is restored with the remaining time.
    const r = await adminRestoreAttempt(id, adminId, "Power cut");
    expect(r.status).toBe("in_progress");
    const restored = await Attempt.findById(id).lean();
    expect(restored).toMatchObject({ status: "in_progress", finalizationReason: null });
    expect(new Date(restored!.deadlineAt).getTime()).toBeGreaterThan(Date.now() + 50 * 60_000);

    // The scheduled reconciliation finalises a camera that stayed off even if the browser went quiet.
    await Attempt.updateOne({ _id: id }, { "deviceOff.cameraSince": new Date(Date.now() - 30_000), lastActivityAt: new Date() });
    expect(await finalizeDisconnectedAttempts(String(e._id))).toBe(1);
    expect((await Attempt.findById(id).lean())?.finalizationReason).toBe("camera_disconnected");
  });

  it("policy 'warn' never submits, and student-initiated / rule terminations cannot be restored", async () => {
    const { startAttempt, saveAnswers, submitAttempt, adminRestoreAttempt } = await svc();
    const e = await exam({ security: { fullscreen: false, camera: true, cameraDisconnectPolicy: "warn" } });
    const s = await createStudentUser();
    const a = await startAttempt(e._id, String(s._id));
    await saveAnswers(String(a.attemptId), String(s._id), [], { camera: "off" });
    await Attempt.updateOne({ _id: a.attemptId }, { "deviceOff.cameraSince": new Date(Date.now() - 600_000) });
    await saveAnswers(String(a.attemptId), String(s._id), [], { camera: "off" });
    expect((await Attempt.findById(a.attemptId).lean())?.status).toBe("in_progress");
    await submitAttempt(String(a.attemptId), String(s._id));
    await expect(adminRestoreAttempt(String(a.attemptId), adminId, "x")).rejects.toThrow(/Only attempts submitted automatically/);
  });
});

describe("student-specific watermark", () => {
  it("each student receives only their own enrollment number and the exam code; it can be turned off", async () => {
    const { startAttempt, getAttemptForStudent } = await svc();
    const e = await exam({ security: { fullscreen: false, watermark: true } });
    const { User } = await import("@/models");
    const a = await createStudentUser();
    const b = await createStudentUser();
    await User.updateOne({ _id: a._id }, { $set: { enrollmentNumber: "WMROLL001" } });
    const pa = await getAttemptForStudent(String((await startAttempt(e._id, String(a._id))).attemptId), String(a._id));
    const pb = await getAttemptForStudent(String((await startAttempt(e._id, String(b._id))).attemptId), String(b._id));
    expect(pa.exam.watermark).toMatchObject({ enrollment: "WMROLL001", examCode: e.accessCode, name: a.fullName });
    // No roll number (e.g. a 12th-passed student): the name alone identifies the student.
    expect(pb.exam.watermark).toMatchObject({ enrollment: "", name: b.fullName });
    expect(JSON.stringify(pb)).not.toContain("WMROLL001");
    const off = await exam({ security: { fullscreen: false, watermark: false } });
    const pc = await getAttemptForStudent(String((await startAttempt(off._id, String(a._id))).attemptId), String(a._id));
    expect(pc.exam.watermark).toBeNull();
  });
});
