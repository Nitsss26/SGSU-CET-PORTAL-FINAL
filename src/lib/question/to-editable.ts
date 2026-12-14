/* eslint-disable @typescript-eslint/no-explicit-any */
import type { QuestionEditable } from "@/lib/validation/questions";

/** Converts a stored question into editor values. */
export function toEditable(q: Record<string, unknown> & { [k: string]: any }): Partial<QuestionEditable> {
  return {
    subject: q.subject as QuestionEditable["subject"],
    chapter: q.chapter ?? "",
    topic: q.topic ?? "",
    subtopic: q.subtopic ?? "",
    academicLevel: q.academicLevel ?? "",
    difficulty: q.difficulty as QuestionEditable["difficulty"],
    questionType: q.questionType as QuestionEditable["questionType"],
    questionText: q.questionText ?? "",
    options: [...((q.options as string[]) ?? [])],
    correctOption: q.correctOption ?? null,
    correctOptions: [...((q.correctOptions as number[]) ?? [])],
    numericalAnswer: q.numericalAnswer ?? null,
    numericalTolerance: q.numericalTolerance ?? 0,
    explanation: q.explanation ?? "",
    questionImages: [...((q.questionImages as string[]) ?? [])],
    solutionImages: [...((q.solutionImages as string[]) ?? [])],
    originalQuestionId: q.originalQuestionId ?? "",
    originalSource: q.originalSource ?? "",
    sourceLicense: q.sourceLicense ?? "",
    title: q.title ?? "",
    marks: q.marks ?? null,
    negativeMarks: q.negativeMarks ?? null,
    passageId: q.passageId ? String(q.passageId) : null,
    language: (q.language ?? "") as QuestionEditable["language"],
  };
}
