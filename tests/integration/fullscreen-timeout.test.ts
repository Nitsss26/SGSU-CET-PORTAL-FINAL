import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { examConfigSchema } from "@/lib/validation/exams";
import { Attempt } from "@/models";

let adminId: string;
beforeAll(async () => {
  await setupTestDb("fstimeout");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 10, Medium: 10, Hard: 10 } });
});
afterAll(teardownTestDb);

async function setup(fullscreen = true) {
  const { createExam, generateExamPaper, publishExam } = await import("@/services/exam.service");
  const { startAttempt } = await import("@/services/attempt.service");
  const now = Date.now();
  const e = await createExam(examConfigSchema.parse({ title: `FS ${now}`, durationMinutes: 30, totalQuestions: 3, startDate: new Date(now - 60_000).toISOString(), endDate: new Date(now + 3_600_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 3 }], settings: { security: { fullscreen, fullscreenGraceSeconds: 10 } } }), adminId);
  await generateExamPaper(String(e._id), adminId);
  const exam = await publishExam(String(e._id), adminId);
  const s = String((await createStudentUser())._id);
  const { attemptId } = await startAttempt(exam._id as never, s);
  return { s, attemptId: String(attemptId) };
}
const ev = (eventType: string, at: number, i: string) => ({ eventType, clientEventId: `fs-${i}-${at}`, occurredAt: new Date(at) }) as never;

describe("fullscreen not restored in time", () => {
  it("an early timeout claim, or one after the student came back, does not submit", async () => {
    const { recordIntegrityEvent } = await import("@/services/attempt.service");
    const { s, attemptId } = await setup();
    const now = Date.now();
    // Left 3 s ago: a timeout claim is too early and is ignored.
    await recordIntegrityEvent(attemptId, s, ev("fullscreen_exit", now - 3000, "a"));
    expect(await recordIntegrityEvent(attemptId, s, ev("fullscreen_timeout", now, "b"))).toMatchObject({ finalized: false });
    // The student came back after leaving: a later timeout claim does not submit.
    await recordIntegrityEvent(attemptId, s, ev("fullscreen_restored", now - 2000, "c"));
    expect(await recordIntegrityEvent(attemptId, s, ev("fullscreen_timeout", now + 9000, "e"))).toMatchObject({ finalized: false });
  });

  it("a fresh exit 11 s ago without return submits the exam", async () => {
    const { recordIntegrityEvent } = await import("@/services/attempt.service");
    const { s, attemptId } = await setup();
    const now = Date.now();
    await recordIntegrityEvent(attemptId, s, ev("fullscreen_exit", now - 11_000, "x"));
    const r = await recordIntegrityEvent(attemptId, s, ev("fullscreen_timeout", now, "y"));
    expect(r).toMatchObject({ finalized: true, reason: "fullscreen_not_restored" });
    expect((await Attempt.findById(attemptId).lean())!.finalizationReason).toBe("fullscreen_not_restored");
  });

  it("exams without fullscreen are never submitted by this rule", async () => {
    const { recordIntegrityEvent } = await import("@/services/attempt.service");
    const { s, attemptId } = await setup(false);
    const now = Date.now();
    await recordIntegrityEvent(attemptId, s, ev("fullscreen_exit", now - 20_000, "p"));
    expect(await recordIntegrityEvent(attemptId, s, ev("fullscreen_timeout", now, "q"))).toMatchObject({ finalized: false });
  });
});
