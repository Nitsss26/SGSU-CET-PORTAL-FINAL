import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDb, teardownTestDb } from "../helpers/db";
import { createAdminUser, seedVerifiedQuestions } from "../helpers/fixtures";
import { Exam, ExamDefaultConfiguration, ExamQuestion } from "@/models";
import { getDefaultConfiguration, quickGenerateExam, saveDefaultConfiguration } from "@/services/exam-defaults.service";
import { duplicateExam, ensureAccessCode, getExamByAccessCode, getExamByToken, publishExam } from "@/services/exam.service";
import type { ExamDefaultsInput } from "@/lib/validation/exam-defaults";

let adminId: string;
beforeAll(async () => {
  await setupTestDb("quick");
  adminId = String((await createAdminUser())._id);
  await seedVerifiedQuestions({
    Physics: { Easy: 20, Medium: 25, Hard: 15 },
    Chemistry: { Easy: 20, Medium: 25, Hard: 15 },
    Mathematics: { Easy: 20, Medium: 25, Hard: 15 },
    "Quantitative Aptitude": { Easy: 10, Medium: 10, Hard: 5 },
  });
});
afterAll(teardownTestDb);

const paperOf = async (id: string) => {
  const e = await Exam.findById(id).lean();
  return ExamQuestion.find({ examId: id, examVersion: e!.version }).lean();
};

describe("default examination settings", () => {
  it("are created once with the documented starting values and persist edits", async () => {
    const c = await getDefaultConfiguration();
    expect(c).toMatchObject({ totalQuestions: 100, durationMinutes: 120, difficultyPercent: { Easy: 30, Medium: 45, Hard: 25 }, passingPercentage: 60, defaultValidityDays: 7 });
    expect(c.presets.find((p) => p.name === "PCM")?.counts).toEqual({ Physics: 35, Chemistry: 35, Mathematics: 30 });
    expect(await ExamDefaultConfiguration.countDocuments()).toBe(1);
    await getDefaultConfiguration();
    expect(await ExamDefaultConfiguration.countDocuments()).toBe(1);
  });
});

describe("Quick Generate", () => {
  let firstId: string;
  it("creates a draft with exact subject and difficulty distributions from the saved defaults", async () => {
    const cfg = await getDefaultConfiguration();
    const { id: cid, updatedAt, createdAt, ...rest } = cfg;
    void cid; void updatedAt; void createdAt;
    await saveDefaultConfiguration({ ...(rest as ExamDefaultsInput), totalQuestions: 60, durationMinutes: 90 }, adminId);

    const r = await quickGenerateExam(["Mathematics", "Physics", "Chemistry"], adminId);
    firstId = r.id;
    expect(r.title).toBe("SGSU PCM Entrance Assessment");
    const exam = await Exam.findById(r.id).lean();
    expect(exam).toMatchObject({ status: "draft", generationMode: "quick", totalQuestions: 60, durationMinutes: 90, selectedSubjects: ["Physics", "Chemistry", "Mathematics"] });
    expect(exam!.appliedConfigurationSnapshot).toMatchObject({ totalQuestions: 60, durationMinutes: 90 });
    expect(+exam!.endDate - +exam!.startDate).toBe(7 * 86_400_000);
    expect(exam!.passingMarks).toBe(144); // 60% of 60 × 4
    const paper = await paperOf(r.id);
    expect(paper).toHaveLength(60);
    const by = (k: "subject" | "difficulty") => paper.reduce<Record<string, number>>((a, p) => ((a[p.questionSnapshot![k]!] = (a[p.questionSnapshot![k]!] ?? 0) + 1), a), {});
    expect(by("subject")).toEqual({ Physics: 21, Chemistry: 21, Mathematics: 18 });
    expect(by("difficulty")).toEqual({ Easy: 18, Medium: 27, Hard: 15 });
    expect(new Set(paper.map((p) => String(p.questionId))).size).toBe(60);
  });

  it("uses the passing percentage and earliest submission chosen while generating", async () => {
    const r = await quickGenerateExam(["Physics"], adminId, undefined, { title: "Pass Pct Test", passingPercentage: 50, minSubmitMinutes: 20, subjectCounts: { Physics: 10 }, difficultyCounts: { Easy: 4, Medium: 4, Hard: 2 } });
    const e = await Exam.findById(r.id).lean();
    expect(e!.passingMarks).toBe(e!.totalMarks / 2);
    expect(e!.settings?.minSubmitMinutes).toBe(20);
  });

  it("gives a second exam with the same subjects a distinct title", async () => {
    const r = await quickGenerateExam(["Physics", "Chemistry", "Mathematics"], adminId);
    expect(r.title).toMatch(/^SGSU PCM Entrance Assessment · \d{1,2} \w{3} \d{4}$/);
  });

  it("uses changed defaults for new exams and leaves existing exams unchanged", async () => {
    const cfg = await getDefaultConfiguration();
    const { id, updatedAt, createdAt, ...rest } = cfg;
    void id; void updatedAt; void createdAt;
    await saveDefaultConfiguration({ ...(rest as ExamDefaultsInput), totalQuestions: 30, durationMinutes: 45, marking: { correct: 2, incorrect: 0.5, unanswered: 0 } }, adminId);
    const r = await quickGenerateExam(["Physics"], adminId);
    const fresh = await Exam.findById(r.id).lean();
    expect(fresh).toMatchObject({ totalQuestions: 30, durationMinutes: 45, marking: { correct: 2, incorrect: 0.5 } });
    expect((await paperOf(r.id)).every((p) => p.questionSnapshot!.subject === "Physics")).toBe(true);
    const old = await Exam.findById(firstId).lean();
    expect(old).toMatchObject({ totalQuestions: 60, durationMinutes: 90, marking: { correct: 4, incorrect: 1 } });
  });

  it("reports the exact shortage and keeps nothing when the bank is too small", async () => {
    const before = await Exam.countDocuments();
    await expect(quickGenerateExam(["Quantitative Aptitude"], adminId)).rejects.toThrow(/Only 25 usable Quantitative Aptitude questions/);
    expect(await Exam.countDocuments()).toBe(before);
  });
});

describe("exam link and access code", () => {
  it("are created once at publish, resolve to the same exam, and never change", async () => {
    const r = await quickGenerateExam(["Chemistry"], adminId);
    const pub = await publishExam(r.id, adminId);
    expect(pub.accessCode).toMatch(/^SGSU-[A-Z2-9]{6}$/);
    expect(pub.shareToken).toBeTruthy();
    const byCode = await getExamByAccessCode(pub.accessCode!.toLowerCase().replace("-", " "));
    const byToken = await getExamByToken(pub.shareToken!);
    expect(String(byCode!._id)).toBe(r.id);
    expect(String(byToken!._id)).toBe(r.id);
    // reading again (share modal, refresh, re-login) returns the same code
    expect(await ensureAccessCode(r.id)).toBe(pub.accessCode);
    expect(await ensureAccessCode(r.id)).toBe(pub.accessCode);
    // a duplicate is a new draft without the original's link or code
    const copy = await duplicateExam(r.id, adminId);
    expect(copy.accessCode).toBeUndefined();
    expect(copy.shareToken).toBeUndefined();
    expect(await getExamByAccessCode("SGSU-AAAAAA")).toBeNull();
  });

  it("backfills a code (once) for exams published before codes existed", async () => {
    const r = await quickGenerateExam(["Mathematics"], adminId);
    await publishExam(r.id, adminId);
    await Exam.updateOne({ _id: r.id }, { $unset: { accessCode: 1 } });
    const c1 = await ensureAccessCode(r.id);
    const c2 = await ensureAccessCode(r.id);
    expect(c1).toMatch(/^SGSU-/);
    expect(c2).toBe(c1);
  });
});

describe("security profiles and saved defaults", () => {
  it("initialises the Proctored profile once and never overwrites saved values", async () => {
    const { getDefaultConfiguration, saveDefaultConfiguration } = await svc();
    const cfg = await getDefaultConfiguration();
    expect(cfg.defaultProfile).toBe("proctored");
    const p = cfg.profiles.find((x) => x.key === "proctored")!;
    expect(p.security).toMatchObject({ camera: true, microphone: true, soundMonitoring: true, fullscreen: true, tabSwitchWarnings: true, focusLossWarnings: true, maxWarnings: 3, networkPolicy: "auto_submit", networkGraceSeconds: 120, cameraDisconnectPolicy: "auto_submit", cameraGraceSeconds: 5, microphoneDisconnectPolicy: "auto_submit", microphoneGraceSeconds: 5, watermark: true, oneAttempt: true, requireVerifiedStudent: false });
    expect(p.cameraMonitoring).toMatchObject({ enabled: true, facePresenceDetection: true, headOrientationMonitoring: true, initialReminderSeconds: 2, sustainedAlertSeconds: 3, countTowardSharedLimit: true });
    // Saving keeps one document and increases the version.
    const edited = cfg.profiles.map((x) => (x.key === "proctored" ? { ...x, security: { ...x.security, cameraGraceSeconds: 20 } } : x));
    const { id, profiles, settingsVersion, ...rest } = cfg as typeof cfg & { settingsVersion: number };
    void id; void profiles;
    const saved = await saveDefaultConfiguration({ ...(rest as Record<string, unknown>), profiles: edited } as never, adminId);
    expect(saved.settingsVersion).toBe(settingsVersion + 1);
    expect(saved.profiles.find((x) => x.key === "proctored")!.security.cameraGraceSeconds).toBe(20);
    const again = await getDefaultConfiguration();
    expect(again.profiles.find((x) => x.key === "proctored")!.security.cameraGraceSeconds).toBe(20);
    const { ExamDefaultConfiguration } = await import("@/models");
    expect(await ExamDefaultConfiguration.countDocuments({ isDefault: true })).toBe(1);
  });

  it("moves old proctored timings to 5 s camera, 5 s microphone and 120 s network", async () => {
    const { getDefaultConfiguration } = await svc();
    const { ExamDefaultConfiguration } = await import("@/models");
    const cfg = await getDefaultConfiguration();
    const old = cfg.profiles.map((x) => (x.key === "proctored" ? { ...x, security: { ...x.security, cameraGraceSeconds: 10, microphoneGraceSeconds: 10, networkGraceSeconds: 45 }, cameraMonitoring: { ...x.cameraMonitoring, countTowardSharedLimit: false } } : x));
    await ExamDefaultConfiguration.updateOne({ isDefault: true }, { $set: { profiles: old, profileDefaultsRevision: 1 } });
    const after = (await getDefaultConfiguration()).profiles.find((x) => x.key === "proctored")!;
    expect(after.security).toMatchObject({ cameraGraceSeconds: 5, microphoneGraceSeconds: 5, networkGraceSeconds: 120 });
    expect(after.cameraMonitoring.countTowardSharedLimit).toBe(true);
  });

  it("Quick Generate uses the typed name, exact counts and the default profile; old exams keep their snapshot", async () => {
    const { quickGenerateExam, getDefaultConfiguration, saveDefaultConfiguration } = await svc();
    const { Exam } = await import("@/models");
    await expect(quickGenerateExam(["Physics", "Chemistry"], adminId, undefined, { title: "Mismatch", subjectCounts: { Physics: 4, Chemistry: 4 }, difficultyCounts: { Easy: 1, Medium: 1, Hard: 1 } })).rejects.toThrow(/add up to 8/);
    const made = await quickGenerateExam(["Physics", "Chemistry"], adminId, undefined, { title: "HCSO Technical Placement Test", subjectCounts: { Physics: 4, Chemistry: 2 }, difficultyCounts: { Easy: 2, Medium: 2, Hard: 2 } });
    expect(made.title).toBe("HCSO Technical Placement Test");
    expect(made.counts).toEqual({ Physics: 4, Chemistry: 2 });
    const e1 = await Exam.findById(made.id).lean();
    expect(e1).toMatchObject({ totalQuestions: 6, securityProfile: "proctored", difficultyDistribution: { Easy: 2, Medium: 2, Hard: 2 } });
    expect(e1!.settings!.security).toMatchObject({ camera: true, cameraDisconnectPolicy: "auto_submit", watermark: true });
    expect(e1!.settings!.cameraMonitoring).toMatchObject({ enabled: true, headOrientationMonitoring: true });

    // Change the defaults: the new exam follows, the old one does not.
    const cfg = await getDefaultConfiguration();
    const { id, profiles, settingsVersion, ...rest } = cfg as typeof cfg & { settingsVersion: number };
    void id; void settingsVersion;
    await saveDefaultConfiguration({ ...(rest as Record<string, unknown>), defaultProfile: "standard", profiles } as never, adminId);
    const made2 = await quickGenerateExam(["Physics"], adminId, undefined, { title: "Second", subjectCounts: { Physics: 3 }, difficultyCounts: { Easy: 1, Medium: 1, Hard: 1 } });
    const e2 = await Exam.findById(made2.id).lean();
    expect(e2).toMatchObject({ securityProfile: "standard" });
    expect(e2!.settings!.security!.camera).toBe(false);
    expect((await Exam.findById(made.id).lean())!.settings!.security!.camera).toBe(true);
  });

  it("Custom Generate copies the chosen profile from Settings, whatever the form sent", async () => {
    const { createExam } = await svc();
    const { examConfigSchema } = await import("@/lib/validation/exams");
    const e = await createExam(examConfigSchema.parse({ title: "Custom proctored", durationMinutes: 30, totalQuestions: 3, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 86_400_000).toISOString(), subjectDistribution: [{ subject: "Physics", count: 3 }], securityProfile: "practice", settings: { security: { fullscreen: true, camera: true } } }), adminId);
    expect(e).toMatchObject({ securityProfile: "practice" });
    expect(e.settings!.security).toMatchObject({ fullscreen: false, camera: false, oneAttempt: false });
  });
});

async function svc() {
  return { ...(await import("@/services/exam-defaults.service")), ...(await import("@/services/exam.service")) };
}
