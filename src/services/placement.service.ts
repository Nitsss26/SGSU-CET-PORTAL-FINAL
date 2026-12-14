import "server-only";
import { Types } from "mongoose";
import ExcelJS from "exceljs";
import { ImportBatch, Passage, Question, QuestionImage, audit } from "@/models";
import { computeContentHash } from "@/lib/dataset/normalize";
import { parseByFormat, detectFormat } from "@/lib/dataset/parse-files";
import { SUBJECTS, type Subject } from "@/lib/constants";
import { parseDocx, type ParsedQuestion } from "@/lib/placement/docx";
import { recordToQuestion, type RecordExtras } from "@/lib/placement/records";
import { categoryFromFilename, classifyTopic, estimateDifficulty, spreadLevels, type Level, type PlacementCategory } from "@/lib/placement/classify";
import { aiStatus, getAiProvider } from "@/lib/ai/provider";
import { badRequest } from "@/lib/errors";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const PLACEMENT_DIR = path.join(process.cwd(), "src", "data", "placement");

interface AnswerOverlay {
  source: string;
  method: string;
  answers: Record<string, { answer: string; explanation: string }>;
  unresolved?: Record<string, string>;
  /** Questions with no single correct option: replacement option text, then the answer. */
  fixes?: Record<string, { options: Record<string, string>; answer: string; explanation: string }>;
}

/** Answer keys prepared for shipped papers that came without one (src/data/placement/answer-overlays). */
function overlayFor(fileName: string): AnswerOverlay | null {
  const dir = path.join(PLACEMENT_DIR, "answer-overlays");
  if (!existsSync(dir)) return null;
  const base = fileName.replace(/\.[^.]+$/, "").replace(/_\d+$/, "").toLowerCase();
  const f = readdirSync(dir).find((x) => x.replace(/\.json$/, "").toLowerCase() === base);
  if (!f) return null;
  try {
    return JSON.parse(readFileSync(path.join(dir, f), "utf8")) as AnswerOverlay;
  } catch {
    return null;
  }
}

/**
 * Training & Placement bank: upload → extract → classify (category, subject, topic) → difficulty →
 * answer (from the file's key, or solved by the configured AI and cross-checked) → MongoDB.
 * No approval step: questions with a trusted answer are exam-ready immediately; questions whose
 * answer cannot be determined reliably are stored with answerStatus "incomplete" and are never
 * used in scored exams until an answer is added.
 */

export interface UploadFile {
  name: string;
  data: Uint8Array;
}

type Working = ParsedQuestion & { extras?: RecordExtras; file: string };

export interface PlacementSummary {
  files: { name: string; category: PlacementCategory; extracted: number; imported: number; duplicates: number; warnings: string[] }[];
  totalFiles: number;
  extracted: number;
  imported: number;
  duplicates: number;
  technical: number;
  nonTechnical: number;
  easy: number;
  medium: number;
  hard: number;
  answersExtracted: number;
  answersResolvedByAi: number;
  unresolved: number;
  examReady: number;
  ai: { enabled: boolean; provider: string | null; model: string };
}

const MAX_FILES = 10;
const MAX_BYTES = 15 * 1024 * 1024;
const DISPLAYABLE = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"]);

async function rowsFromXlsx(data: Uint8Array): Promise<Record<string, unknown>[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const header: string[] = [];
  ws.getRow(1).eachCell((c, i) => (header[i] = String(c.text ?? "").trim()));
  const rows: Record<string, unknown>[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const o: Record<string, unknown> = {};
    row.eachCell((c, i) => header[i] && (o[header[i]] = c.text));
    if (Object.keys(o).length) rows.push(o);
  });
  return rows;
}

async function extract(file: UploadFile): Promise<{ questions: Working[]; media: Map<string, { data: Uint8Array; mime: string }>; warnings: string[]; sourceType: "docx_upload" | "xlsx_upload" | "csv_upload" | "json_upload" | "jsonl_upload" }> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".docx")) {
    const p = await parseDocx(file.data);
    return { questions: p.questions.map((q) => ({ ...q, file: file.name })), media: p.media, warnings: p.warnings, sourceType: "docx_upload" };
  }
  if (lower.endsWith(".xlsx")) {
    const rows = await rowsFromXlsx(file.data);
    return { questions: rows.map((r, i) => recordToQuestion(r, i)).filter(Boolean).map((q) => ({ ...q!, file: file.name })), media: new Map(), warnings: [], sourceType: "xlsx_upload" };
  }
  const fmt = detectFormat(file.name);
  if (!fmt) throw badRequest(`${file.name}: use a Word (.docx), Excel (.xlsx), CSV, JSON or JSONL file.`);
  const parsed = parseByFormat(fmt, new TextDecoder().decode(file.data));
  const warnings = parsed.errors.slice(0, 5).map((e) => `Line ${e.line}: ${e.message}`);
  return {
    questions: parsed.rows.map((r, i) => recordToQuestion(r.data, i)).filter(Boolean).map((q) => ({ ...q!, file: file.name })),
    media: new Map(),
    warnings,
    sourceType: fmt === "csv" ? "csv_upload" : fmt === "json" ? "json_upload" : "jsonl_upload",
  };
}

const LEVELS: Level[] = ["Easy", "Medium", "Hard"];
const asLevel = (s?: string): Level | null => LEVELS.find((l) => l.toLowerCase() === (s ?? "").trim().toLowerCase()) ?? null;
const asSubject = (s?: string): Subject | null => {
  if (!s) return null;
  const t = s.trim().toLowerCase();
  const direct = SUBJECTS.find((x) => x.toLowerCase() === t);
  if (direct) return direct;
  if (/^maths?$/.test(t)) return "Mathematics";
  if (/quant|aptitude/.test(t)) return "Quantitative Aptitude";
  if (/reason/.test(t)) return "Logical Reasoning";
  if (/verbal|english/.test(t)) return "Verbal Ability";
  if (/dbms|sql|os|network|computer|oops?/.test(t)) return "Computer Science";
  if (/coding|programming|dsa|python|java|c\+\+/.test(t)) return "Coding";
  return null;
};

/* ------------------------------- AI helpers ------------------------------ */

interface AiVerdict {
  i: number;
  subject?: string;
  chapter?: string;
  topic?: string;
  difficulty?: string;
  answer?: string | null;
  explanation?: string;
  confident?: boolean;
}

function parseJsonArray(text: string): AiVerdict[] {
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return [];
  try {
    const v = JSON.parse(m[0]);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const SYSTEM = "You are a careful university examiner for Indian placement and entrance tests (JEE, aptitude, computer science). You answer only with JSON.";

function describe(q: Working, i: number) {
  const opts = q.options.map((o, j) => `(${"ABCD"[j]}) ${o}`).join("  ");
  return `#${i}\n${q.passage ? `Passage: ${q.passage.text.slice(0, 1500)}\n` : ""}Question: ${q.text}\nOptions: ${opts}${q.images.length ? "\n[The question has a figure that is not shown.]" : ""}`;
}

/** Topic / difficulty / missing answers for a batch, from the configured AI. Returns null if AI is off or fails. */
async function aiAnalyse(batch: { q: Working; i: number; needAnswer: boolean }[], category: PlacementCategory): Promise<Map<number, AiVerdict> | null> {
  if (!aiStatus().enabled) return null;
  try {
    const ai = getAiProvider();
    const prompt = [
      "TASK=PLACEMENT_ANALYSE",
      `Category: ${category === "technical" ? "Technical" : "Non-Technical"}.`,
      `Allowed subjects: ${SUBJECTS.join(", ")}.`,
      "For EVERY question return an object {i, subject, chapter, topic, difficulty (Easy|Medium|Hard, judged on concepts, steps and calculation), answer, explanation, confident}.",
      "When NEEDS_ANSWER is true: solve the question step by step yourself, then give answer as the option letter and a 1–3 sentence explanation. If the question is incomplete, depends on a figure you cannot see, or more than one option could be correct, set answer to null and confident to false. Never guess.",
      "When NEEDS_ANSWER is false: set answer to null.",
      "Reply with a JSON array only.",
      ...batch.map(({ q, i, needAnswer }) => `${describe(q, i)}\nNEEDS_ANSWER=${needAnswer}`),
    ].join("\n\n");
    const out = parseJsonArray(await ai.complete(SYSTEM, prompt, { maxTokens: 6000 }));
    return new Map(out.filter((v) => Number.isInteger(v.i)).map((v) => [v.i, v]));
  } catch {
    return null;
  }
}

/** Independent second solve; the answer is accepted only when both agree. */
async function aiCrossCheck(items: { q: Working; i: number; proposed: number }[]): Promise<Set<number>> {
  const agreed = new Set<number>();
  if (!items.length || !aiStatus().enabled) return agreed;
  try {
    const ai = getAiProvider();
    const prompt = [
      "TASK=PLACEMENT_VERIFY",
      "Solve each question independently from scratch (do not assume any answer is given). Return a JSON array of {i, answer} with the option letter, or answer null if you cannot be sure.",
      ...items.map(({ q, i }) => describe(q, i)),
    ].join("\n\n");
    const out = parseJsonArray(await ai.complete(SYSTEM, prompt, { maxTokens: 3000 }));
    const byI = new Map(out.map((v) => [v.i, v.answer]));
    for (const it of items) {
      const a = byI.get(it.i);
      if (typeof a === "string" && "ABCD".indexOf(a.trim().toUpperCase().replace(/[()]/g, "")) + 1 === it.proposed) agreed.add(it.i);
    }
  } catch {
    /* leave unresolved */
  }
  return agreed;
}

/* ------------------------------- main entry ------------------------------ */

export async function processPlacementUpload(files: UploadFile[], adminId: string, opts: { category?: PlacementCategory } = {}): Promise<PlacementSummary> {
  if (!files.length) throw badRequest("Choose at least one file.");
  if (files.length > MAX_FILES) throw badRequest(`Upload at most ${MAX_FILES} files at a time.`);
  for (const f of files) if (f.data.byteLength > MAX_BYTES) throw badRequest(`${f.name} is larger than 15 MB.`);
  const userId = new Types.ObjectId(adminId);
  const st = aiStatus();
  const summary: PlacementSummary = { files: [], totalFiles: files.length, extracted: 0, imported: 0, duplicates: 0, technical: 0, nonTechnical: 0, easy: 0, medium: 0, hard: 0, answersExtracted: 0, answersResolvedByAi: 0, unresolved: 0, examReady: 0, ai: { enabled: st.enabled, provider: st.provider, model: st.model } };

  for (const file of files) {
    const { questions, media, warnings, sourceType } = await extract(file);
    const usable = questions.filter((q) => q.text && q.options.length >= 2 && q.options.every((o) => o));
    const dropped = questions.length - usable.length;
    if (dropped) warnings.push(`${dropped} item(s) without a complete set of options were skipped.`);

    // 1. Category: file name first (Non-Technical checked before Technical), then the tab, then content.
    let category = categoryFromFilename(file.name) ?? opts.category ?? null;
    if (!category) {
      const votes = usable.map((q) => classifyTopic({ text: q.text, options: q.options, section: q.section }).category);
      category = votes.filter((v) => v === "technical").length > votes.length / 2 ? "technical" : "non_technical";
    }

    // 2. Topic + 3. difficulty, per question.
    const topics = usable.map((q) => {
      const given = asSubject(q.extras?.subject);
      const t = classifyTopic({ text: q.text, options: q.options, section: q.section || q.extras?.subject, category, passage: !!q.passage });
      return {
        subject: given ?? t.subject,
        chapter: q.extras?.chapter || t.chapter,
        topic: q.extras?.topic || t.topic,
        subtopic: q.extras?.subtopic ?? "",
        confidence: q.extras?.topic ? 1 : t.confidence,
      };
    });
    const levels = spreadLevels(usable.map((q, i) => ({ ...estimateDifficulty({ text: q.text, options: q.options, subject: topics[i].subject, fileHint: file.name }), given: asLevel(q.extras?.difficulty) }))).map((l) => (l as { given: Level | null }).given ?? l.level);

    // 4. Answers: the file's key, then a prepared answer key for known papers, then the configured AI.
    const answers = usable.map((q) => ({ answer: q.answer, source: q.answer ? ("uploaded" as const) : null as "uploaded" | "ai_generated" | null, explanation: q.explanation, note: "" }));
    const overlay = overlayFor(file.name);
    if (overlay)
      usable.forEach((q, i) => {
        if (answers[i].answer) return; // answers given in the file are never changed
        const fix = overlay.fixes?.[String(q.number)];
        if (fix) {
          for (const [letter, text] of Object.entries(fix.options)) {
            const k = "ABCD".indexOf(letter.toUpperCase());
            if (k >= 0 && k < q.options.length) q.options[k] = text;
          }
          const n = "ABCD".indexOf(fix.answer.toUpperCase()) + 1;
          answers[i] = { answer: n, source: "ai_generated", explanation: fix.explanation, note: `${overlay.method} This question's options were corrected.` };
          return;
        }
        const o = overlay.answers[String(q.number)];
        const n = o ? "ABCD".indexOf(o.answer.toUpperCase()) + 1 : 0;
        if (n >= 1 && n <= q.options.length) answers[i] = { answer: n, source: "ai_generated", explanation: o!.explanation, note: overlay.method };
        else if (overlay.unresolved?.[String(q.number)]) answers[i].note = `No answer recorded: ${overlay.unresolved[String(q.number)]}`;
      });
    if (st.enabled) {
      const proposals: { q: Working; i: number; proposed: number }[] = [];
      for (let start = 0; start < usable.length; start += 12) {
        const batch = usable.slice(start, start + 12).map((q, k) => ({ q, i: start + k, needAnswer: !answers[start + k].answer }));
        const verdicts = await aiAnalyse(batch, category);
        if (!verdicts) continue;
        for (const { i } of batch) {
          const v = verdicts.get(i);
          if (!v) continue;
          const subj = asSubject(v.subject);
          if (subj && !usable[i].extras?.subject) topics[i].subject = subj;
          if (v.topic && !usable[i].extras?.topic) {
            topics[i].topic = String(v.topic).slice(0, 120);
            topics[i].chapter = String(v.chapter ?? topics[i].chapter).slice(0, 120);
            topics[i].confidence = 0.9;
          }
          const lv = asLevel(v.difficulty);
          if (lv && !usable[i].extras?.difficulty) levels[i] = lv;
          if (!answers[i].answer && v.answer && v.confident !== false) {
            const n = "ABCD".indexOf(String(v.answer).trim().toUpperCase().replace(/[()]/g, "")) + 1;
            if (n >= 1 && n <= usable[i].options.length) {
              proposals.push({ q: usable[i], i, proposed: n });
              answers[i].explanation = answers[i].explanation || String(v.explanation ?? "").slice(0, 4000);
            }
          } else if (answers[i].answer && !answers[i].explanation && v.explanation) {
            answers[i].explanation = String(v.explanation).slice(0, 4000);
          }
        }
      }
      for (let start = 0; start < proposals.length; start += 12) {
        const chunk = proposals.slice(start, start + 12);
        const agreed = await aiCrossCheck(chunk);
        for (const p of chunk) if (agreed.has(p.i)) answers[p.i] = { answer: p.proposed, source: "ai_generated", explanation: answers[p.i].explanation, note: `Answer solved by AI (${st.provider}/${st.model}) and confirmed by an independent second solve.` };
        else answers[p.i].explanation = "";
      }
    }

    // 5. Images and passages.
    const imagePath = new Map<string, string>();
    for (const [name, m] of media) {
      if (!DISPLAYABLE.has(m.mime)) continue;
      const doc = await QuestionImage.create({ data: Buffer.from(m.data), mime: m.mime, size: m.data.byteLength, filename: `${file.name}:${name}`.slice(0, 200), uploadedBy: userId });
      imagePath.set(name, `/api/images/${doc._id}`);
    }
    const passageIds = new Map<string, Types.ObjectId>();
    for (const q of usable)
      if (q.passage && !passageIds.has(q.passage.key)) {
        const i = usable.indexOf(q);
        const p = await Passage.create({ title: "Reading passage", text: q.passage.text.slice(0, 20000), subject: topics[i].subject, topic: topics[i].topic, createdBy: userId });
        passageIds.set(q.passage.key, p._id);
      }

    // 6. Store (duplicates by content hash are skipped).
    const batch = await ImportBatch.create({ sourceType, filename: `Training & Placement: ${file.name}`, files: [file.name], importedBy: userId, totalRecords: questions.length, status: "completed" });
    const docs = usable.map((q, i) => {
      const subject = topics[i].subject;
      const hash = `tp:${computeContentHash({ subject, questionType: "single_correct", questionText: q.text, options: q.options })}`;
      const a = answers[i];
      const complete = !!a.answer;
      const imgs = q.images.map((x) => imagePath.get(x)).filter(Boolean) as string[];
      const missingFigure = q.images.length > imgs.length;
      return {
        bank: "training_placement",
        placementCategory: category,
        originalQuestionId: `${file.name.replace(/\.[^.]+$/, "")}#${q.number}`,
        subject,
        chapter: topics[i].chapter,
        topic: topics[i].topic,
        subtopic: topics[i].subtopic,
        topicConfidence: topics[i].confidence,
        difficulty: levels[i],
        questionType: "single_correct",
        questionText: q.text,
        options: q.options,
        correctOption: a.answer,
        correctOptions: a.answer ? [a.answer] : [],
        explanation: a.explanation ?? "",
        questionImages: imgs,
        passageId: q.passage ? (passageIds.get(q.passage.key) ?? null) : null,
        answerStatus: complete && !missingFigure ? "complete" : "incomplete",
        answerSource: a.source ?? "",
        sourceType,
        sourceFile: file.name,
        sourceKey: `${file.name}#${q.index}`,
        originalSource: q.section ? `${file.name} · ${q.section}` : file.name,
        contentHash: hash,
        verificationStatus: complete && !missingFigure ? "verified" : "pending",
        verifiedAt: complete && !missingFigure ? new Date() : null,
        assetStatus: q.images.length ? (missingFigure ? "missing" : "ok") : "none",
        curationNotes: a.note ? [a.note] : [],
        importBatchId: batch._id,
        createdBy: userId,
      };
    });
    const unique = new Map<string, (typeof docs)[number]>();
    for (const d of docs) if (!unique.has(d.contentHash)) unique.set(d.contentHash, d);
    const existingDocs = await Question.find({ contentHash: { $in: [...unique.keys()] } }).select("contentHash answerStatus assetStatus").lean();
    const existing = new Set(existingDocs.map((x) => x.contentHash));
    // A re-upload that now carries an answer (or a newly configured AI solved it) completes earlier incomplete copies.
    for (const ex of existingDocs) {
      const d = unique.get(ex.contentHash);
      if (ex.answerStatus === "incomplete" && d && d.answerStatus === "complete")
        await Question.updateOne({ _id: ex._id }, { $set: { correctOption: d.correctOption, correctOptions: d.correctOptions, explanation: d.explanation, answerSource: d.answerSource, answerStatus: "complete", verificationStatus: "verified", verifiedAt: new Date(), curationNotes: d.curationNotes } });
    }
    const toInsert = [...unique.values()].filter((d) => !existing.has(d.contentHash));
    if (toInsert.length) await Question.insertMany(toInsert, { ordered: false, throwOnValidationError: true });
    const duplicates = docs.length - toInsert.length;

    for (const d of toInsert) {
      if (d.placementCategory === "technical") summary.technical++;
      else summary.nonTechnical++;
      if (d.difficulty === "Easy") summary.easy++;
      else if (d.difficulty === "Medium") summary.medium++;
      else summary.hard++;
      if (d.answerSource === "uploaded") summary.answersExtracted++;
      if (d.answerSource === "ai_generated") summary.answersResolvedByAi++;
      if (d.answerStatus === "incomplete") summary.unresolved++;
      else summary.examReady++;
    }
    summary.extracted += questions.length;
    summary.imported += toInsert.length;
    summary.duplicates += duplicates;
    summary.files.push({ name: file.name, category, extracted: questions.length, imported: toInsert.length, duplicates, warnings });
    await ImportBatch.updateOne(
      { _id: batch._id },
      { $set: { validRecords: usable.length, rejectedRecords: dropped, duplicateRecords: duplicates, alreadyImported: duplicates, importedCount: toInsert.length, mcqCount: toInsert.length, missingAnswerKeys: toInsert.filter((d) => d.answerStatus === "incomplete").length, pendingReview: 0 } },
    );
  }
  await audit(adminId, "placement.upload", "Question", "", { files: files.map((f) => f.name), imported: summary.imported });
  return summary;
}

/** Saving an answer from the bank turns an incomplete question into an exam-ready one. */
export async function setPlacementAnswer(id: string, correctOption: number, explanation: string | undefined, adminId: string) {
  const q = await Question.findOne({ _id: id, bank: "training_placement" });
  if (!q) throw badRequest("Question not found in the Training & Placement bank.");
  if (correctOption < 1 || correctOption > q.options.length) throw badRequest("Choose one of the options.");
  q.correctOption = correctOption;
  q.correctOptions = [correctOption];
  if (explanation !== undefined) q.explanation = explanation;
  q.answerSource = "manual";
  if (q.assetStatus !== "missing") {
    q.answerStatus = "complete";
    q.verificationStatus = "verified";
    q.verifiedAt = new Date();
  }
  await q.save();
  await audit(adminId, "placement.answer", "Question", id, { correctOption });
  return { id, answerStatus: q.answerStatus };
}

/**
 * Tries the configured AI on stored questions that still have no answer (up to `limit` per call).
 * Each answer must be confirmed by an independent second solve; otherwise the question stays incomplete.
 */
export async function resolveMissingAnswers(adminId: string, limit = 48) {
  const st = aiStatus();
  if (!st.enabled) throw badRequest("AI is not configured on the server (set AI_PROVIDER and AI_API_KEY), so missing answers cannot be solved automatically.");
  const docs = await Question.find({ bank: "training_placement", answerStatus: "incomplete", archived: false, assetStatus: { $ne: "missing" } }).limit(limit).lean();
  const passages = new Map((await Passage.find({ _id: { $in: docs.map((d) => d.passageId).filter(Boolean) } }).lean()).map((p) => [String(p._id), p.text]));
  const work: Working[] = docs.map((d, i) => ({ number: i + 1, index: i, text: d.questionText, options: d.options, images: d.questionImages ?? [], section: d.subject, passage: d.passageId ? { key: String(d.passageId), text: passages.get(String(d.passageId)) ?? "" } : null, answer: null, explanation: "", file: d.sourceFile }));
  const proposals: { q: Working; i: number; proposed: number }[] = [];
  const expl = new Map<number, string>();
  for (let start = 0; start < work.length; start += 12) {
    const batch = work.slice(start, start + 12).map((q, k) => ({ q, i: start + k, needAnswer: true }));
    const verdicts = await aiAnalyse(batch, (docs[start]?.placementCategory as PlacementCategory) || "non_technical");
    for (const { i } of batch) {
      const v = verdicts?.get(i);
      if (!v?.answer || v.confident === false) continue;
      const n = "ABCD".indexOf(String(v.answer).trim().toUpperCase().replace(/[()]/g, "")) + 1;
      if (n >= 1 && n <= work[i].options.length) {
        proposals.push({ q: work[i], i, proposed: n });
        expl.set(i, String(v.explanation ?? "").slice(0, 4000));
      }
    }
  }
  let solved = 0;
  for (let start = 0; start < proposals.length; start += 12) {
    const chunk = proposals.slice(start, start + 12);
    const agreed = await aiCrossCheck(chunk);
    for (const p of chunk) {
      if (!agreed.has(p.i)) continue;
      solved++;
      await Question.updateOne(
        { _id: docs[p.i]._id, answerStatus: "incomplete" },
        { $set: { correctOption: p.proposed, correctOptions: [p.proposed], explanation: expl.get(p.i) ?? "", answerSource: "ai_generated", answerStatus: "complete", verificationStatus: "verified", verifiedAt: new Date() }, $push: { curationNotes: `Answer solved by AI (${st.provider}/${st.model}) and confirmed by an independent second solve.` } },
      );
    }
  }
  const remaining = await Question.countDocuments({ bank: "training_placement", answerStatus: "incomplete", archived: false });
  await audit(adminId, "placement.resolve_answers", "Question", "", { tried: docs.length, solved });
  return { tried: docs.length, solved, remaining };
}

/**
 * Question papers shipped with the portal (src/data/placement) are loaded into the Training & Placement
 * bank the first time an administrator opens the portal. Files already present are skipped.
 */
export async function ensureBundledPlacement(adminId: string) {
  if (!existsSync(PLACEMENT_DIR)) return null;
  const names = readdirSync(PLACEMENT_DIR).filter((f) => /\.(docx|xlsx|csv|json|jsonl)$/i.test(f));
  const todo: UploadFile[] = [];
  for (const name of names) {
    if (await Question.exists({ bank: "training_placement", sourceFile: name })) continue;
    todo.push({ name, data: new Uint8Array(readFileSync(path.join(PLACEMENT_DIR, name))) });
  }
  if (!todo.length) return null;
  return processPlacementUpload(todo, adminId);
}
