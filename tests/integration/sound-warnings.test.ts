import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, createStudentUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { examConfigSchema } from "@/lib/validation/exams";

let adminId: string;
beforeAll(async () => {
  await setupTestDb("soundwarn");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({ Physics: { Easy: 10, Medium: 10, Hard: 10 } });
});
afterAll(teardownTestDb);

describe("background sound", () => {
  it("first 3 loud-sound episodes are reminders; from the 4th each counts in the shared warning limit", async () => {
    const { createExam, generateExamPaper, publishExam } = await import("@/services/exam.service");
    const { startAttempt, recordIntegrityEvent } = await import("@/services/attempt.service");
    const now = Date.now();
    const e = await createExam(
      examConfigSchema.parse({
        title: "Sound", durationMinutes: 30, totalQuestions: 3, startDate: new Date(now - 60_000).toISOString(), endDate: new Date(now + 3_600_000).toISOString(),
        subjectDistribution: [{ subject: "Physics", count: 3 }],
        settings: { security: { fullscreen: false, microphone: true, soundMonitoring: true, maxWarnings: 3, terminateOnMaxWarnings: true } },
      }),
      adminId,
    );
    await generateExamPaper(String(e._id), adminId);
    const exam = await publishExam(String(e._id), adminId);
    const s = String((await createStudentUser())._id);
    const { attemptId } = await startAttempt(exam._id as never, s);
    const loud = (i: number) => recordIntegrityEvent(String(attemptId), s, { eventType: "sound_level", clientEventId: `snd-${i}-${now}`, metadata: { relativeLevel: 55, durationMs: 3200 } } as never);
    for (let i = 1; i <= 3; i++) expect(await loud(i)).toMatchObject({ counted: false, soundEpisodes: i, warningCount: 0 });
    expect(await loud(4)).toMatchObject({ counted: true, soundEpisodes: 4, warningCount: 1 });
    // A Bluetooth earphone connected during the exam is always a warning.
    await new Promise((r) => setTimeout(r, 2200));
    expect(await recordIntegrityEvent(String(attemptId), s, { eventType: "bluetooth_audio", clientEventId: `bt-${now}`, metadata: { devices: "AirPods Pro" } } as never)).toMatchObject({ counted: true, warningCount: 2 });
  });
});
