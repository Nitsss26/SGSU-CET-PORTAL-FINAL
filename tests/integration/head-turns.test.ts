import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { examConfigSchema } from "@/lib/validation/exams";

let adminId: string;
beforeAll(async () => {
  await setupTestDb("headturns");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 10, Medium: 10, Hard: 10 } });
});
afterAll(teardownTestDb);

describe("head turns", () => {
  it("first 3 are reminders; from the 4th each counts in the shared warning limit", async () => {
    const { createExam, generateExamPaper, publishExam } = await import("@/services/exam.service");
    const { startAttempt, recordIntegrityEvent } = await import("@/services/attempt.service");
    const now = Date.now();
    const e = await createExam(
      examConfigSchema.parse({
        title: "Head turns", durationMinutes: 30, totalQuestions: 5, startDate: new Date(now - 60_000).toISOString(), endDate: new Date(now + 3_600_000).toISOString(),
        subjectDistribution: [{ subject: "Physics", count: 5 }],
        settings: { security: { fullscreen: false, maxWarnings: 3, terminateOnMaxWarnings: true }, cameraMonitoring: { enabled: true, headOrientationMonitoring: true, facePresenceDetection: true } },
      }),
      adminId,
    );
    await generateExamPaper(String(e._id), adminId);
    const exam = await publishExam(String(e._id), adminId);
    const s = String((await createStudentUser())._id);
    const { attemptId } = await startAttempt(exam._id as never, s);
    const turn = (i: number) => recordIntegrityEvent(String(attemptId), s, { eventType: i % 2 ? "head_turned_left" : "head_turned_right", clientEventId: `ht-${i}-${now}`, metadata: { durationMs: 3000 } } as never);
    for (let i = 1; i <= 3; i++) {
      const r = await turn(i);
      expect(r).toMatchObject({ counted: false, headTurns: i, warningCount: 0 });
    }
    const fourth = await turn(4);
    expect(fourth).toMatchObject({ counted: true, headTurns: 4, warningCount: 1 });
    await new Promise((r) => setTimeout(r, 2200));
    const fifth = await turn(5);
    expect(fifth).toMatchObject({ counted: true, warningCount: 2 });
  });
});
