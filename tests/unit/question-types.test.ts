import { describe, expect, it } from "vitest";
import { evaluate, type KeyedQuestion } from "@/lib/exam/scoring";
import { LOCAL_DATASET_MAPPING, applyMapping, normalizeQuestion } from "@/lib/dataset/normalize";

const mk = (over: Partial<KeyedQuestion>): KeyedQuestion => ({ id: "q", subject: "Physics", difficulty: "Easy", questionType: "multiple_correct", correctOption: null, correctOptions: [1, 3], numericalAnswer: null, ...over });

describe("multiple-correct scoring", () => {
  const exact = { correct: 4, incorrect: 2, unanswered: 0 };
  const partial = { ...exact, multipleCorrect: "partial" as const };
  const one = (sel: number[], m = exact) => evaluate([mk({})], new Map([["q", { selectedOptions: sel }]]), m, 0).questionResults[0];
  it("exact: full marks only for exactly the correct set", () => {
    expect(one([3, 1])).toMatchObject({ isCorrect: true, marks: 4 });
    expect(one([1])).toMatchObject({ isCorrect: false, marks: -2 });
    expect(one([1, 2, 3])).toMatchObject({ isCorrect: false, marks: -2 });
    expect(one([])).toMatchObject({ isCorrect: null, marks: 0 });
  });
  it("partial: proportional credit without wrong choices", () => {
    expect(one([1], partial)).toMatchObject({ isCorrect: false, partial: true, marks: 2 });
    expect(one([1, 2], partial)).toMatchObject({ isCorrect: false, marks: -2 });
    expect(one([1, 3], partial)).toMatchObject({ isCorrect: true, marks: 4 });
  });
  it("numerical answers accept scientific notation and tolerance", () => {
    const q = mk({ questionType: "numerical", numericalAnswer: "6.02e23", numericalTolerance: 1e21 });
    expect(evaluate([q], new Map([["q", { numericalValue: "6.021e23" }]]), exact, 0).questionResults[0].isCorrect).toBe(true);
    const neg = mk({ questionType: "numerical", numericalAnswer: "-2.5" });
    expect(evaluate([neg], new Map([["q", { numericalValue: "-2.50" }]]), exact, 0).questionResults[0].isCorrect).toBe(true);
  });
});

describe("importing new question types", () => {
  const norm = (rec: Record<string, unknown>) => normalizeQuestion(applyMapping(rec, LOCAL_DATASET_MAPPING), () => true);
  it("reads multiple-correct questions from zero-based correctAnswers", () => {
    const r = norm({ question: "Which are prime?", options: ["2", "4", "5", "9"], correctAnswers: [0, 2], subject: "Mathematics", topic: "Numbers", difficulty: "Easy" });
    expect(r.ok && r.question).toMatchObject({ questionType: "multiple_correct", correctOptions: [1, 3], issues: [] });
  });
  it("accepts three-option questions only when declared", () => {
    const r = norm({ question: "Pick one", options: ["a", "b", "c"], correctAnswers: [1], subject: "Physics", topic: "T", difficulty: "Easy" });
    expect(r.ok && r.question).toMatchObject({ questionType: "single_correct", correctOption: 2, options: ["a", "b", "c"], issues: [] });
    const four = norm({ question: "Pick one", option_1: "a", option_2: "b", option_3: "c", correct_option: 1, subject: "Physics", topic: "T", difficulty: "Easy" });
    expect(four.ok && four.question.issues).toContain("incomplete_options");
  });
  it("rejects out-of-range answers", () => {
    const r = norm({ question: "Q", options: ["a", "b", "c", "d"], correctAnswers: [0, 7], question_type: "multiple_correct", subject: "Physics", topic: "T", difficulty: "Easy" });
    expect(r.ok && r.question.issues).toContain("invalid_answer_key");
  });
});
