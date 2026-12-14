import "server-only";
import { Types } from "mongoose";
import { Exam, ExamDefaultConfiguration, ExamQuestion, audit } from "@/models";
import { AppError } from "@/lib/errors";
import { type AudienceInput, examConfigSchema } from "@/lib/validation/exams";
import { examDefaultsSchema, type ExamDefaultsInput } from "@/lib/validation/exam-defaults";
import { DEFAULT_PRESETS, canonicalSubjects, formatTitle, planDifficulty, planSubjects, type QuickPreset } from "@/lib/exam/quick";
import { PROFILE_DEFAULTS_REVISION, REVISION_2_CHANGES, initialProfiles, securityProfileSchema, type SecurityProfile } from "@/lib/exam/profiles";
import { badRequest } from "@/lib/errors";
import type { Subject } from "@/lib/constants";
import { createExam, generateExamPaper } from "./exam.service";

function plain(doc: Record<string, unknown>) {
  const presets = ((doc.presets as { name: string; counts: Map<string, number> | Record<string, number> }[]) ?? []).map((p) => ({
    name: p.name,
    counts: p.counts instanceof Map ? Object.fromEntries(p.counts) : p.counts,
  }));
  const saved = Array.isArray(doc.profiles) ? (doc.profiles as unknown[]) : [];
  // Missing or older profiles are completed with the initial values; saved values always win.
  const profiles = initialProfiles().map((init) => {
    const s = saved.find((p) => (p as { key?: string }).key === init.key) as Partial<SecurityProfile> | undefined;
    if (!s) return init;
    const merged = securityProfileSchema.safeParse({ ...init, ...s, security: { ...init.security, ...(s.security ?? {}) }, cameraMonitoring: { ...init.cameraMonitoring, ...(s.cameraMonitoring ?? {}) } });
    return merged.success ? merged.data : init;
  });
  return { ...doc, id: String(doc._id), _id: undefined, presets, profiles, settingsVersion: Number(doc.settingsVersion ?? 1) } as unknown as Omit<ExamDefaultsInput, "profiles"> & { id: string; updatedAt?: Date; createdAt?: Date; profiles: SecurityProfile[]; settingsVersion: number };
}

/** The saved default configuration; created with the documented starting values the first time. */
export async function getDefaultConfiguration() {
  let doc = await ExamDefaultConfiguration.findOne({ isDefault: true }).lean();
  if (!doc) {
    try {
      await ExamDefaultConfiguration.create({ isDefault: true, presets: DEFAULT_PRESETS, profiles: initialProfiles(), defaultProfile: "proctored", settingsVersion: 1, profileDefaultsRevision: PROFILE_DEFAULTS_REVISION });
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // created concurrently
    }
    doc = await ExamDefaultConfiguration.findOne({ isDefault: true }).lean();
  } else if (!Array.isArray((doc as { profiles?: unknown }).profiles) || !(doc as { profiles: unknown[] }).profiles.length) {
    // Existing installations: store the initial profiles once, without touching other saved values.
    await ExamDefaultConfiguration.updateOne({ _id: doc._id, $or: [{ profiles: { $exists: false } }, { profiles: { $size: 0 } }, { profiles: null }] }, { $set: { profiles: initialProfiles() } });
    doc = await ExamDefaultConfiguration.findOne({ isDefault: true }).lean();
  }
  if (doc && Number((doc as { profileDefaultsRevision?: number }).profileDefaultsRevision ?? 1) < PROFILE_DEFAULTS_REVISION) doc = await migrateProfileDefaults(doc as unknown as Record<string, unknown>);
  return plain(doc as unknown as Record<string, unknown>);
}

/** Moves untouched old initial values to the current ones (5 s camera/mic, 120 s network, one shared warning limit). */
async function migrateProfileDefaults(doc: Record<string, unknown>) {
  const profiles = (Array.isArray(doc.profiles) ? doc.profiles : []) as Record<string, Record<string, unknown>>[];
  for (const p of profiles) {
    const change = REVISION_2_CHANGES[String(p.key) as keyof typeof REVISION_2_CHANGES];
    if (!change) continue;
    for (const group of ["security", "cameraMonitoring"] as const) {
      const target = (p[group] ?? {}) as Record<string, unknown>;
      for (const [k, [from, to]] of Object.entries(change[group] as Record<string, readonly [unknown, unknown]>)) if (target[k] === from || target[k] === undefined) target[k] = to;
      p[group] = target;
    }
  }
  // Revision 5 (requested by the CET Entrance Cell): Proctored is 5 s camera / 5 s microphone / 120 s network.
  for (const p of profiles) {
    if (String(p.key) !== "proctored") continue;
    p.security = { ...((p.security ?? {}) as Record<string, unknown>), cameraGraceSeconds: 5, microphoneGraceSeconds: 5, networkGraceSeconds: 120 };
  }
  // Results are released after the examination closes (CET Entrance Cell decision).
  await ExamDefaultConfiguration.updateOne({ _id: doc._id }, { $set: { profiles, resultRelease: "after_end", allowAnswerReview: false, profileDefaultsRevision: PROFILE_DEFAULTS_REVISION } });
  // Default passing percentage is 60% (an untouched old 40% default moves to 60%).
  await ExamDefaultConfiguration.updateOne({ _id: doc._id, passingPercentage: { $in: [40, null] } }, { $set: { passingPercentage: 60 } });
  // Examinations that have not finished yet and still carry the old 10 s / 60 s timings get the new ones.
  const open = { status: { $in: ["draft", "published"] }, endDate: { $gt: new Date() } };
  await Exam.updateMany({ ...open, "settings.security.cameraGraceSeconds": { $gt: 5 } }, { $set: { "settings.security.cameraGraceSeconds": 5 } });
  await Exam.updateMany({ ...open, "settings.security.microphoneGraceSeconds": { $gt: 5 } }, { $set: { "settings.security.microphoneGraceSeconds": 5 } });
  // Network loss: 120 s before the exam is submitted (open exams that still carry the earlier 30 s / 60 s).
  await Exam.updateMany({ ...open, "settings.security.networkPolicy": "auto_submit", "settings.security.networkGraceSeconds": { $in: [30, 60] } }, { $set: { "settings.security.networkGraceSeconds": 120 } });
  await Exam.updateMany({ ...open, "settings.cameraMonitoring.enabled": true }, { $set: { "settings.cameraMonitoring.countTowardSharedLimit": true } });
  return ExamDefaultConfiguration.findOne({ _id: doc._id }).lean();
}

export async function saveDefaultConfiguration(input: ExamDefaultsInput, adminId: string) {
  const current = await getDefaultConfiguration();
  // Only validated fields are written (callers may pass a full document read from the API).
  const clean = examDefaultsSchema.parse(input);
  const doc = await ExamDefaultConfiguration.findOneAndUpdate(
    { _id: current.id },
    { $set: { ...clean, ...(clean.profiles ? {} : { profiles: current.profiles }), updatedBy: new Types.ObjectId(adminId) }, $inc: { settingsVersion: 1 } },
    { returnDocument: "after" },
  ).lean();
  await audit(adminId, "exam_defaults.update", "ExamDefaultConfiguration", current.id);
  return plain(doc as unknown as Record<string, unknown>);
}

async function uniqueTitle(base: string, now: Date) {
  if (!(await Exam.exists({ title: base }))) return base;
  const dated = `${base} · ${now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}`.slice(0, 200);
  if (!(await Exam.exists({ title: dated }))) return dated;
  for (let i = 2; i < 100; i++) {
    const t = `${dated} (${i})`.slice(0, 200);
    if (!(await Exam.exists({ title: t }))) return t;
  }
  return `${dated} (${Date.now() % 10000})`;
}

/**
 * Quick Generate: builds a complete exam from the saved defaults and the chosen subjects, saves it
 * as a draft and generates its paper. If the bank cannot supply the required questions, nothing is
 * kept and the exact shortage is reported.
 */
export interface QuickExtras {
  title?: string;
  passingPercentage?: number;
  minSubmitMinutes?: number;
  durationMinutes?: number;
  examinationType?: "normal" | "entrance";
  subjectCounts?: Partial<Record<Subject, number>>;
  difficultyCounts?: { Easy: number; Medium: number; Hard: number };
  banks?: ("database" | "training_placement")[];
  placementCategories?: ("technical" | "non_technical")[];
  showAnswerKey?: boolean;
  answerKeyWhen?: "immediate" | "after_end" | "manual";
  showRanking?: boolean;
}

export async function quickGenerateExam(subjects: string[], adminId: string, audience?: AudienceInput, extra: QuickExtras = {}) {
  const cfg = await getDefaultConfiguration();
  let sel = canonicalSubjects(subjects);
  let total = cfg.totalQuestions;
  let counts: Record<string, number>;
  let preset: string | null = null;
  if (extra.subjectCounts) {
    counts = Object.fromEntries(sel.map((s) => [s, Number(extra.subjectCounts?.[s as Subject] ?? 0)]).filter(([, n]) => Number(n) > 0));
    sel = sel.filter((s) => counts[s] > 0);
    if (!sel.length) throw badRequest("Enter how many questions each selected subject should have.");
    total = Object.values(counts).reduce((a, n) => a + n, 0);
  } else {
    const plan = planSubjects(total, sel, cfg.presets as QuickPreset[]);
    counts = plan.counts;
    preset = plan.preset;
  }
  let difficulty = planDifficulty(total, cfg.difficultyPercent);
  if (extra.difficultyCounts) {
    const d = extra.difficultyCounts;
    const sum = d.Easy + d.Medium + d.Hard;
    if (sum !== total) throw badRequest(`Easy + Medium + Hard is ${sum}, but the subjects add up to ${total}. Make both totals the same.`);
    difficulty = { Easy: d.Easy, Medium: d.Medium, Hard: d.Hard };
  }
  const profile = cfg.profiles.find((p) => p.key === cfg.defaultProfile) ?? cfg.profiles[0];
  const banks = extra.banks?.length ? extra.banks : ((cfg as { defaultBanks?: ("database" | "training_placement")[] }).defaultBanks ?? ["database"]);
  const now = new Date();
  now.setSeconds(0, 0);
  const title = extra.title?.trim() || (await uniqueTitle(formatTitle(cfg.titlePattern, sel, now), now));
  const totalMarks = total * cfg.marking.correct;

  const input = examConfigSchema.parse({
    title,
    description: `Generated with Quick Generate from the saved default settings${preset ? ` (${preset} distribution)` : ""}.`,
    category: cfg.examCategory,
    durationMinutes: extra.durationMinutes ?? cfg.durationMinutes,
    totalQuestions: total,
    startDate: now,
    endDate: new Date(now.getTime() + cfg.defaultValidityDays * 86_400_000),
    passingMarks: Math.round(((extra.passingPercentage ?? cfg.passingPercentage) / 100) * totalMarks * 100) / 100,
    subjectDistribution: sel.map((s) => ({ subject: s, count: counts[s], difficulty: null, topics: [] })),
    ...(audience ? { audience } : {}),
    difficultyDistribution: difficulty,
    selection: { mode: "random", sources: [], includeNumerical: cfg.includeNumerical, manualQuestionIds: [], avoidRecentDays: cfg.avoidRecentDays ?? 0, banks, placementCategories: extra.placementCategories ?? [] },
    marking: cfg.marking,
    settings: {
      shuffleQuestions: cfg.shuffleQuestions,
      shuffleOptions: cfg.shuffleOptions,
      showTopic: false,
      // Answer key: hidden unless the admin chose "Yes"; then results and the key appear at the chosen time.
      resultRelease: extra.showAnswerKey ? (extra.answerKeyWhen ?? "after_end") : cfg.resultRelease,
      resultsReleased: false,
      allowAnswerReview: !!extra.showAnswerKey,
      showRanking: !!extra.showRanking,
      minSubmitMinutes: extra.minSubmitMinutes ?? 0,
      security: { ...profile.security, autoFinalizeOnTimeout: true },
      cameraMonitoring: profile.cameraMonitoring,
    },
    examinationType: extra.examinationType ?? "normal",
  });

  const exam = await createExam(input, adminId);
  const snapshot = { ...cfg, id: undefined, appliedAt: new Date(), subjectCounts: counts, difficultyCounts: difficulty, preset };
  await Exam.updateOne(
    { _id: exam._id },
    { $set: { generationMode: "quick", selectedSubjects: sel, defaultConfigurationId: new Types.ObjectId(cfg.id), appliedConfigurationSnapshot: snapshot, securityProfile: profile.key, settingsVersion: cfg.settingsVersion } },
  );
  try {
    await generateExamPaper(String(exam._id), adminId);
  } catch (err) {
    // Do not leave a half-made draft behind: report the shortage and let the admin adjust.
    await ExamQuestion.deleteMany({ examId: exam._id });
    await Exam.deleteOne({ _id: exam._id });
    if (err instanceof AppError) throw new AppError(err.code, err.message, { ...(typeof err.details === "object" ? err.details : {}), plan: { subjects: counts, difficulty, total } });
    throw err;
  }
  await audit(adminId, "exam.quick_generate", "Exam", String(exam._id), { subjects: sel, counts, difficulty });
  return { id: String(exam._id), title, counts, difficulty };
}
