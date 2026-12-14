import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { Accommodation, Attempt, IntegrityEvent, Result } from "@/models";
import { examConfigSchema } from "@/lib/validation/exams";
import { createExam, generateExamPaper, publishExam } from "@/services/exam.service";
import { getAttemptForStudent, recordIntegrityEvent, saveAnswers, startAttempt } from "@/services/attempt.service";
import { attemptEvents, examMonitoring, reviewIntegrityEvent } from "@/services/results.service";

let adminId: string;
let seq = 0;
const id = () => `evt-${Date.now()}-${++seq}`;
const camera = (over: Record<string, unknown> = {}) => ({
  enabled: true,
  facePresenceDetection: true,
  faceAbsenceGraceSeconds: 15,
  minWarningIntervalSeconds: 20,
  maxWarnings: 3,
  autoSubmitOnWarningLimit: true,
  ...over,
});

async function publishedExam(cameraMonitoring: Record<string, unknown>, security: Record<string, unknown> = {}) {
  const exam = await createExam(
    examConfigSchema.parse({
      title: "Camera exam",
      durationMinutes: 60,
      totalQuestions: 6,
      startDate: new Date(Date.now() - 60_000).toISOString(),
      endDate: new Date(Date.now() + 86_400_000).toISOString(),
      subjectDistribution: [{ subject: "Physics", count: 2 }, { subject: "Chemistry", count: 2 }, { subject: "Mathematics", count: 2 }],
      settings: { security: { fullscreen: false, ...security }, cameraMonitoring },
    }),
    adminId,
  );
  await generateExamPaper(String(exam._id), adminId);
  return publishExam(String(exam._id), adminId);
}

async function started(cm: Record<string, unknown>, security: Record<string, unknown> = {}) {
  const exam = await publishedExam(cm, security);
  const s = String((await createStudentUser())._id);
  const { attemptId } = await startAttempt(exam._id, s);
  return { exam, s, attemptId };
}

/** A violation reported by the browser, "occurring" `ago` ms in the past is irrelevant: the server uses its own clock for intervals. */
const absent = (attemptId: string, s: string, durationMs = 16_000) => recordIntegrityEvent(attemptId, s, { clientEventId: id(), eventType: "face_absent", metadata: { durationMs, detection: "no_face" } });
/** Moves the attempt's last camera warning back in time, standing in for the minimum interval. */
const waitInterval = (attemptId: string) => Attempt.updateOne({ _id: attemptId }, { $set: { lastCameraWarningAt: new Date(Date.now() - 60_000) } });

beforeAll(async () => {
  await setupTestDb("camera");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 10 }, Chemistry: { Easy: 10 }, Mathematics: { Easy: 10 } });
});
afterAll(teardownTestDb);

describe("camera monitoring settings", () => {
  it("is off by default, with auto-submit off and 3 warnings", () => {
    const parsed = examConfigSchema.parse({ title: "Default", durationMinutes: 10, totalQuestions: 1, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 1e6).toISOString(), subjectDistribution: [{ subject: "Physics", count: 1 }] });
    expect(parsed.settings.cameraMonitoring).toMatchObject({ enabled: false, facePresenceDetection: false, autoSubmitOnWarningLimit: false, maxWarnings: 3, faceAbsenceGraceSeconds: 15, recoveryConfirmationSeconds: 5 });
  });

  it("turning monitoring on makes the camera required, and the student sees the policy", async () => {
    const { s, attemptId, exam } = await started(camera());
    expect(exam.settings!.security!.camera).toBe(true);
    const view = await getAttemptForStudent(attemptId, s);
    expect(view.exam.cameraMonitoring).toMatchObject({ enabled: true, facePresenceDetection: true, maxWarnings: 3 });
  });
});

describe("camera visibility warnings (server-validated)", () => {
  it("warnings 1, 2, 3 then automatic submission with camera_warning_limit; answers kept and evaluated once", async () => {
    const { s, attemptId } = await started(camera());
    const a = await Attempt.findById(attemptId).lean();
    const q = String(a!.questionOrder[0].examQuestionId);
    await saveAnswers(attemptId, s, [{ examQuestionId: q, selectedOption: 2, seq: 1 }]);

    const w1 = await absent(attemptId, s);
    expect(w1).toMatchObject({ counted: true, cameraWarningCount: 1, cameraMaxWarnings: 3, finalized: false });
    // The same browser event delivered twice is ignored.
    const dupId = id();
    const first = await recordIntegrityEvent(attemptId, s, { clientEventId: dupId, eventType: "face_absent", metadata: { durationMs: 16_000 } });
    expect(first.counted).toBe(false); // within the minimum interval
    expect((await recordIntegrityEvent(attemptId, s, { clientEventId: dupId, eventType: "face_absent", metadata: { durationMs: 16_000 } })).duplicate).toBe(true);
    expect((await Attempt.findById(attemptId).lean())!.cameraWarningCount).toBe(1);

    await waitInterval(attemptId);
    expect(await absent(attemptId, s)).toMatchObject({ counted: true, cameraWarningCount: 2, finalized: false });
    await waitInterval(attemptId);
    const w3 = await absent(attemptId, s);
    expect(w3).toMatchObject({ counted: true, cameraWarningCount: 3, finalized: true, reason: "camera_warning_limit", status: "auto_submitted" });

    const done = await Attempt.findById(attemptId).lean();
    expect(done!.status).toBe("auto_submitted");
    expect(done!.finalizationReason).toBe("camera_warning_limit");
    expect(await Result.countDocuments({ attemptId })).toBe(1);
    const result = await Result.findOne({ attemptId }).lean();
    expect(result!.attemptedCount).toBe(1);
    // Further changes are refused; the result is not duplicated.
    await expect(saveAnswers(attemptId, s, [{ examQuestionId: q, selectedOption: 3, seq: 2 }])).rejects.toThrow(/already been submitted/);
    await waitInterval(attemptId);
    expect((await absent(attemptId, s)).counted).toBe(false);
    expect(await Result.countDocuments({ attemptId })).toBe(1);

    const events = await attemptEvents(String(done!.examId), attemptId);
    const counted = events.filter((e) => e.countedAsWarning);
    expect(counted.map((e) => e.warningNumber)).toEqual([1, 2, 3]);
    expect(counted.map((e) => e.actionTaken)).toEqual(["warning_issued", "warning_issued", "auto_submitted"]);
    expect(counted.every((e) => e.category === "camera_visibility" && e.durationMs === 16_000)).toBe(true);
  });

  it("rejects violations shorter than the grace period and ignores technical camera problems", async () => {
    const { s, attemptId } = await started(camera());
    expect((await absent(attemptId, s, 5_000)).counted).toBe(false);
    for (const t of ["camera_interrupted", "camera_denied", "face_detection_unavailable", "network_offline", "inactivity_reminder"] as const)
      expect((await recordIntegrityEvent(attemptId, s, { clientEventId: id(), eventType: t })).counted).toBe(false);
    expect((await Attempt.findById(attemptId).lean())!.cameraWarningCount).toBe(0);
    const ev = await IntegrityEvent.findOne({ attemptId, eventType: "camera_interrupted" }).lean();
    expect(ev!.reviewStatus).toBe("informational");
    expect(ev!.expiresAt).toBeTruthy(); // retention limit applied
  });

  it("with auto-submit off, the limit is recorded for review and the exam continues", async () => {
    const { s, attemptId } = await started(camera({ autoSubmitOnWarningLimit: false }));
    for (let i = 0; i < 3; i++) {
      await waitInterval(attemptId);
      await absent(attemptId, s);
    }
    const a = await Attempt.findById(attemptId).lean();
    expect(a!.status).toBe("in_progress");
    expect(a!.cameraWarningCount).toBe(3);
    const last = await IntegrityEvent.findOne({ attemptId, warningNumber: 3 }).lean();
    expect(last!.actionTaken).toBe("limit_reached_review");
  });

  it("warnings are not counted when face detection or visibility warnings are off", async () => {
    const off = await started({ enabled: true, facePresenceDetection: false });
    expect((await absent(off.attemptId, off.s)).counted).toBe(false);
    const noWarn = await started(camera({ visibilityWarnings: false }));
    expect((await absent(noWarn.attemptId, noWarn.s)).counted).toBe(false);
  });

  it("shared limit: camera and tab-switch warnings add up to one limit", async () => {
    const { s, attemptId } = await started(camera({ countTowardSharedLimit: true }), { tabSwitchWarnings: true, maxWarnings: 2, terminateOnMaxWarnings: true });
    const tab = await recordIntegrityEvent(attemptId, s, { clientEventId: id(), eventType: "tab_hidden" });
    expect(tab).toMatchObject({ counted: true, warningCount: 1 });
    await Attempt.updateOne({ _id: attemptId }, { $set: { lastWarningAt: new Date(Date.now() - 60_000) } });
    const cam = await absent(attemptId, s);
    expect(cam).toMatchObject({ counted: true, warningCount: 2, cameraSharedLimit: true, finalized: true, reason: "camera_warning_limit" });
  });

  it("an admin can dismiss an incorrect warning, which withdraws it from the count", async () => {
    const { s, attemptId, exam } = await started(camera());
    await absent(attemptId, s);
    const ev = await IntegrityEvent.findOne({ attemptId, countedAsWarning: true }).lean();
    const r = await reviewIntegrityEvent(String(exam._id), String(ev!._id), adminId, "dismissed", "Poor lighting, student was present");
    expect(r.warningWithdrawn).toBe(true);
    expect((await Attempt.findById(attemptId).lean())!.cameraWarningCount).toBe(0);
    // Dismissing twice does not withdraw twice.
    expect((await reviewIntegrityEvent(String(exam._id), String(ev!._id), adminId, "dismissed")).warningWithdrawn).toBe(false);
    expect((await IntegrityEvent.findById(ev!._id).lean())!.actionTaken).toBe("warning_dismissed");
  });

  it("an approved camera accommodation turns monitoring off for that student only", async () => {
    const exam = await publishedExam(camera());
    const exempt = String((await createStudentUser())._id);
    const other = String((await createStudentUser())._id);
    await Accommodation.create({ examId: exam._id, studentId: exempt, reason: "No working camera at home", requestCamera: true, status: "approved" });
    const a1 = await startAttempt(exam._id, exempt);
    const a2 = await startAttempt(exam._id, other);
    expect((await getAttemptForStudent(a1.attemptId, exempt)).exam.cameraMonitoring.enabled).toBe(false);
    expect((await absent(a1.attemptId, exempt)).counted).toBe(false);
    expect((await absent(a2.attemptId, other)).counted).toBe(true);
  });

  it("students are monitored independently and admins see camera status", async () => {
    const exam = await publishedExam(camera());
    const s1 = String((await createStudentUser())._id);
    const s2 = String((await createStudentUser())._id);
    const a1 = await startAttempt(exam._id, s1);
    const a2 = await startAttempt(exam._id, s2);
    await absent(a1.attemptId, s1);
    await Attempt.updateOne({ _id: a1.attemptId }, { $set: { cameraState: { camera: "active", face: "no_face", updatedAt: new Date() } } });
    await Attempt.updateOne({ _id: a2.attemptId }, { $set: { cameraState: { camera: "active", face: "visible", updatedAt: new Date() } } });
    const m = await examMonitoring(String(exam._id));
    const r1 = m.rows.find((r) => r.attemptId === a1.attemptId)!;
    const r2 = m.rows.find((r) => r.attemptId === a2.attemptId)!;
    expect(r1).toMatchObject({ cameraWarningCount: 1, camera: { camera: "Camera Active", face: "No Face Detected" } });
    expect(r2).toMatchObject({ cameraWarningCount: 0, camera: { camera: "Camera Active", face: "Face Visible" } });
    expect(r1.lastEvent?.type).toBe("face_absent");
  });

  it("informational camera events are not stored when event logging is off (warnings still are)", async () => {
    const { s, attemptId } = await started(camera({ eventLoggingEnabled: false }));
    await recordIntegrityEvent(attemptId, s, { clientEventId: id(), eventType: "camera_interrupted" });
    expect(await IntegrityEvent.countDocuments({ attemptId, eventType: "camera_interrupted" })).toBe(0);
    await absent(attemptId, s);
    expect(await IntegrityEvent.countDocuments({ attemptId, eventType: "face_absent" })).toBe(1);
  });
});
