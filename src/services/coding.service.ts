import "server-only";
import { randomInt } from "node:crypto";
import type { QueryFilter } from "mongoose";
import { z } from "zod";
import { ExamQuestion, Question, audit } from "@/models";
import type { QuestionDoc } from "@/models/Question";
import { computeContentHash } from "@/lib/dataset/normalize";
import { badRequest } from "@/lib/errors";
import { AiUnavailableError, aiStatus, getAiProvider } from "@/lib/ai/provider";
import { CODE_LANGUAGES, CODE_LANGUAGE_LABELS, CODING_TOPIC_TARGETS, CODING_TOPICS, DIFFICULTIES, type CodeLanguage } from "@/lib/constants";
import { buildQuestionFilter } from "./question.service";
import type { QuestionListQuery } from "@/lib/validation/questions";

const SPLIT = { Easy: 0.3, Medium: 0.4, Hard: 0.3 } as const;

/** Per-topic targets split 30/40/30 the same way the generator does. */
export function topicTargets(total: number) {
  const Easy = Math.round(total * SPLIT.Easy);
  const Medium = Math.round(total * SPLIT.Medium);
  return { Easy, Medium, Hard: total - Easy - Medium };
}

export async function codingStats() {
  // Database bank only: Training & Placement questions are counted in their own bank.
  const match = { subject: "Coding", archived: false, bank: { $ne: "training_placement" } };
  const [agg] = await Question.aggregate([
    { $match: match },
    {
      $facet: {
        total: [{ $count: "n" }],
        byStatus: [{ $group: { _id: "$verificationStatus", n: { $sum: 1 } } }],
        byLanguage: [{ $group: { _id: "$language", n: { $sum: 1 } } }],
        byMethod: [{ $group: { _id: "$codeVerification.method", n: { $sum: 1 } } }],
        bySource: [{ $group: { _id: "$sourceType", n: { $sum: 1 } } }],
        matrix: [{ $group: { _id: { topic: "$topic", difficulty: "$difficulty" }, n: { $sum: 1 } } }],
        ids: [{ $project: { _id: 1 } }],
      },
    },
  ]);
  const map = (arr: { _id: string | null; n: number }[]) => Object.fromEntries(arr.map((x) => [x._id ?? "", x.n]));
  const ids = (agg.ids as { _id: unknown }[]).map((x) => x._id);
  const used = ids.length ? (await ExamQuestion.distinct("questionId", { questionId: { $in: ids } })).length : 0;
  const matrix = agg.matrix as { _id: { topic: string; difficulty: string }; n: number }[];
  const cell = (topic: string, d: string) => matrix.find((m) => m._id.topic === topic && m._id.difficulty === d)?.n ?? 0;
  const knownTopics = new Set<string>(CODING_TOPICS);
  const extraTopics = [...new Set(matrix.map((m) => m._id.topic).filter((t) => t && !knownTopics.has(t)))].sort();
  return {
    total: agg.total[0]?.n ?? 0,
    byStatus: { verified: 0, pending: 0, rejected: 0, ...map(agg.byStatus) },
    byLanguage: Object.fromEntries(CODE_LANGUAGES.map((l) => [l, map(agg.byLanguage)[l] ?? 0])),
    byMethod: map(agg.byMethod),
    bySource: map(agg.bySource),
    usedInPapers: used,
    topics: [...CODING_TOPICS, ...extraTopics].map((topic) => {
      const target = CODING_TOPIC_TARGETS[topic as keyof typeof CODING_TOPIC_TARGETS] ?? 0;
      const t = topicTargets(target);
      return {
        topic,
        target,
        counts: Object.fromEntries(DIFFICULTIES.map((d) => [d, cell(topic, d)])) as Record<(typeof DIFFICULTIES)[number], number>,
        targets: t,
        total: DIFFICULTIES.reduce((a, d) => a + cell(topic, d), 0),
      };
    }),
    ai: aiStatus(),
  };
}

/* ------------------------------------------------------------------------------------------- */
/*  Export                                                                                      */
/* ------------------------------------------------------------------------------------------- */

const EXPORT_FIELDS = "originalQuestionId questionText options correctOption explanation subject topic subtopic difficulty language verificationStatus codeVerification sourceType";

export async function exportCodingQuestions(q: Partial<QuestionListQuery>, format: "jsonl" | "csv") {
  const filter: QueryFilter<QuestionDoc> = { ...buildQuestionFilter(q), subject: "Coding" };
  const docs = await Question.find(filter).sort({ originalQuestionId: 1, _id: 1 }).select(EXPORT_FIELDS).limit(20000).lean();
  const rows = docs.map((d) => ({
    question_id: d.originalQuestionId || String(d._id),
    question: d.questionText,
    option_1: d.options[0] ?? "",
    option_2: d.options[1] ?? "",
    option_3: d.options[2] ?? "",
    option_4: d.options[3] ?? "",
    correct_option: d.correctOption,
    solution: d.explanation,
    subject: d.subject,
    topic: d.topic,
    subtopic: d.subtopic,
    difficulty: d.difficulty,
    question_type: "single_correct",
    language: d.language ?? "",
    verification_status: d.verificationStatus,
    verification_method: d.codeVerification?.method ?? "",
    source_type: d.sourceType,
  }));
  if (format === "jsonl") return { body: rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : ""), count: rows.length };
  const cols = Object.keys(rows[0] ?? { question_id: "" });
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    // Neutralise spreadsheet formulas and quote every field.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return { body: [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c as keyof typeof r])).join(","))].join("\r\n") + "\r\n", count: rows.length };
}

/* ------------------------------------------------------------------------------------------- */
/*  AI drafts                                                                                   */
/* ------------------------------------------------------------------------------------------- */

export const aiDraftRequestSchema = z.object({
  topic: z.enum(CODING_TOPICS),
  difficulty: z.enum(DIFFICULTIES),
  language: z.enum(CODE_LANGUAGES),
  count: z.number().int().min(1).max(10).default(5),
  focus: z.string().trim().max(300).default(""),
});
export type AiDraftRequest = z.infer<typeof aiDraftRequestSchema>;

const draftSchema = z.object({
  question: z.string().trim().min(5).max(2000),
  code: z.string().max(6000).default(""),
  options: z.array(z.string().trim().min(1).max(500)).length(4),
  correct_option: z.number().int().min(1).max(4),
  explanation: z.string().trim().max(4000).default(""),
});
const draftResponseSchema = z.object({ questions: z.array(z.unknown()).max(20) });

const SYSTEM = "You write multiple-choice questions for a university coding and data-structures examination. Reply with JSON only.";

function buildPrompt(r: AiDraftRequest, seed: number) {
  return [
    `Write ${r.count} original multiple-choice questions.`,
    `Topic: ${r.topic}. Difficulty: ${r.difficulty}. Programming language for any code: ${CODE_LANGUAGE_LABELS[r.language as CodeLanguage]}.`,
    r.focus ? `Focus: ${r.focus}` : "",
    "Each question must have exactly four distinct options and exactly one correct answer. Prefer 'what does this program print' questions whose answer can be checked by running the code.",
    'Reply with JSON of the form {"questions":[{"question": "...", "code": "complete runnable program or empty string", "options": ["","","",""], "correct_option": 1, "explanation": "..."}]}.',
    `COUNT=${r.count} LANGUAGE=${r.language} SEED=${seed}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const raw = (fenced ? fenced[1] : text).trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < start) throw new AiUnavailableError("The AI provider did not return JSON.");
  return JSON.parse(raw.slice(start, end + 1));
}

/**
 * Asks the configured AI provider for draft questions and stores them as "AI draft" questions
 * pending review. Drafts are never used in an exam until an admin verifies them, and their
 * answers are not trusted: the note on each draft says so.
 */
export async function createAiDrafts(r: AiDraftRequest, adminId: string) {
  const provider = getAiProvider();
  const text = await provider.complete(SYSTEM, buildPrompt(r, randomInt(1, 1_000_000)), { maxTokens: 6000 });
  let parsed: unknown;
  try {
    parsed = draftResponseSchema.parse(extractJson(text));
  } catch (err) {
    if (err instanceof AiUnavailableError) throw err;
    throw new AiUnavailableError("The AI provider returned an unexpected format.");
  }
  const rejected: string[] = [];
  const docs = [];
  for (const [i, raw] of (parsed as { questions: unknown[] }).questions.entries()) {
    const d = draftSchema.safeParse(raw);
    if (!d.success) {
      rejected.push(`Draft ${i + 1}: ${d.error.issues[0]?.message ?? "invalid"}`);
      continue;
    }
    const opts = d.data.options;
    if (new Set(opts.map((o) => o.toLowerCase())).size !== 4) {
      rejected.push(`Draft ${i + 1}: options are not distinct`);
      continue;
    }
    const code = d.data.code.replace(/```/g, "").trimEnd();
    const questionText = code ? `${d.data.question}\n\n\`\`\`${r.language}\n${code}\n\`\`\`` : d.data.question;
    const base = { subject: "Coding" as const, questionType: "single_correct" as const, questionText, options: opts };
    docs.push({
      ...base,
      topic: r.topic,
      subtopic: "",
      difficulty: r.difficulty,
      correctOption: d.data.correct_option,
      explanation: d.data.explanation,
      language: r.language,
      sourceType: "ai_generated",
      sourceFile: `${provider.name}:${provider.model}`,
      originalSource: `AI draft (${provider.name} ${provider.model})`,
      contentHash: computeContentHash(base),
      verificationStatus: "pending",
      reviewRequired: true,
      curationNotes: [`AI draft from ${provider.name} (${provider.model}). The answer key has not been verified — run the code or check it before verifying.`],
      createdBy: adminId,
    });
  }
  let created = 0;
  let duplicates = 0;
  for (const doc of docs) {
    try {
      await Question.create(doc);
      created++;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) duplicates++;
      else throw err;
    }
  }
  if (!created && !duplicates && rejected.length) throw badRequest(`No usable drafts were returned. ${rejected[0]}`);
  await audit(adminId, "coding.ai_drafts", "Question", "", { ...r, created, duplicates, rejected: rejected.length, provider: provider.name });
  return { created, duplicates, rejected };
}
