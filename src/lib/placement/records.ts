/**
 * Turns rows from JSON / JSONL / CSV / Excel uploads into the same shape the Word parser produces,
 * so every format goes through one classification and storage pipeline. Pure.
 */
import type { ParsedQuestion } from "./docx";

const pick = (o: Record<string, unknown>, ...keys: string[]) => {
  const lower = new Map(Object.keys(o).map((k) => [k.toLowerCase().replace(/[\s_-]+/g, ""), k]));
  for (const k of keys) {
    const real = lower.get(k.toLowerCase().replace(/[\s_-]+/g, ""));
    if (real !== undefined && o[real] !== undefined && o[real] !== null && String(o[real]).trim() !== "") return o[real];
  }
  return undefined;
};

export interface RecordExtras {
  topic?: string;
  subject?: string;
  chapter?: string;
  subtopic?: string;
  difficulty?: string;
  category?: string;
}

/** Correct answer as a 1-based option number, from "B", "2", "(b)", the option text, or a 0-based index field. */
export function answerFrom(o: Record<string, unknown>, options: string[]): number | null {
  const zeroBased = pick(o, "correctAnswers", "correct_index", "answerIndex");
  if (zeroBased !== undefined) {
    const n = Array.isArray(zeroBased) ? Number(zeroBased[0]) : Number(zeroBased);
    if (Number.isInteger(n) && n >= 0 && n < options.length) return n + 1;
  }
  const raw = pick(o, "correctOption", "correct_option", "answer", "correct", "correctAnswer", "ans", "key", "answer_key");
  if (raw === undefined) return null;
  const s = String(Array.isArray(raw) ? raw[0] : raw).trim();
  const letter = s.match(/^\(?([A-Da-d])\)?\.?$/)?.[1] ?? s.match(/^option\s*([A-Da-d])$/i)?.[1];
  if (letter) return "ABCD".indexOf(letter.toUpperCase()) + 1;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n >= 1 && n <= options.length ? n : null;
  }
  const byText = options.findIndex((x) => x.trim().toLowerCase() === s.toLowerCase());
  return byText >= 0 ? byText + 1 : null;
}

export function optionsFrom(o: Record<string, unknown>): string[] {
  const arr = pick(o, "options", "choices");
  if (Array.isArray(arr)) return arr.map((x) => (typeof x === "object" && x ? String((x as { text?: unknown }).text ?? "") : String(x))).slice(0, 4);
  if (typeof arr === "string" && arr.includes("|")) return arr.split("|").map((x) => x.trim()).slice(0, 4);
  const out: string[] = [];
  for (const [a, n] of [["A", 1], ["B", 2], ["C", 3], ["D", 4]] as const) {
    const v = pick(o, `option${a}`, `option_${a}`, `opt${a}`, a, `option${n}`, `option_${n}`);
    if (v !== undefined) out.push(String(v));
  }
  return out;
}

export function recordToQuestion(o: Record<string, unknown>, index: number): (ParsedQuestion & { extras: RecordExtras }) | null {
  const text = pick(o, "question", "questionText", "question_text", "statement", "prompt");
  if (text === undefined) return null;
  const options = optionsFrom(o);
  const answer = answerFrom(o, options);
  const str = (v: unknown) => (v === undefined ? undefined : String(v).trim());
  return {
    number: Number(pick(o, "number", "no", "qno", "id")) || index + 1,
    index,
    text: String(text).trim(),
    options,
    images: [],
    section: str(pick(o, "section")) ?? "",
    passage: null,
    answer,
    explanation: str(pick(o, "explanation", "solution", "reason")) ?? "",
    extras: {
      topic: str(pick(o, "topic")),
      subject: str(pick(o, "subject")),
      chapter: str(pick(o, "chapter")),
      subtopic: str(pick(o, "subtopic", "sub_topic")),
      difficulty: str(pick(o, "difficulty", "level")),
      category: str(pick(o, "category", "type")),
    },
  };
}
