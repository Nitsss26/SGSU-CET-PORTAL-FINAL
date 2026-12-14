"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/client-api";
import { DIFFICULTY_VALUES, QUESTION_BANK_LABELS, SUBJECTS, TNP_SUBJECTS, LOCKED_ENTRANCE_SUBJECTS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { QuestionEditable } from "@/lib/validation/questions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert } from "@/components/ui/states";
import { QuestionPreview } from "./question-preview";
import { ImageUploadField } from "@/components/question/image-upload";
import { MathKeyboardDialog, MathToolbar } from "@/components/question/math-tools";

type FormValues = Omit<QuestionEditable, "questionImages" | "solutionImages" | "correctOption" | "correctOptions" | "numericalTolerance" | "marks" | "negativeMarks"> & {
  questionImagesText: string;
  solutionImagesText: string;
  correctOption: string;
  correctOptions: string[];
  optionCount: "3" | "4";
  numericalTolerance: string;
  marks: string;
  negativeMarks: string;
};

const toList = (s: string) => s.split(/\n|,/).map((x) => x.trim()).filter(Boolean);

export function QuestionEditor({
  initial,
  id,
  apiBase = "/api/admin/questions",
  backHref = "/admin/questions",
  canVerify = true,
}: {
  initial?: Partial<QuestionEditable>;
  id?: string;
  /** Contributors use /api/contributor/questions (their questions only, submitted for review). */
  apiBase?: string;
  backHref?: string;
  canVerify?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [addAnother, setAddAnother] = useState(false);
  // Math tools insert at the caret of the last focused math-capable field.
  const target = useRef<{ field: string; start: number; end: number }>({ field: "questionText", start: -1, end: -1 });
  const [mathOpen, setMathOpen] = useState(false);
  // New questions: Core Question Bank or TNP Custom Question Bank (Technical / Non-Technical). The bank never changes on edit.
  const [bank, setBank] = useState<"database" | "training_placement">(initial?.bank ?? "database");
  const [tnpCat, setTnpCat] = useState<"technical" | "non_technical" | "">(initial?.placementCategory ?? "");
  const onTrack = (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    target.current = { field: el.dataset.mathField ?? "questionText", start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length };
  };
  const insertMath = (snippet: string) => {
    const { field, start, end } = target.current;
    const key = field as Parameters<typeof form.setValue>[0];
    const cur = String(form.getValues(key) ?? "");
    const a = start < 0 ? cur.length : start;
    const b = end < 0 ? cur.length : end;
    const pad = a > 0 && !/\s$/.test(cur.slice(0, a)) ? " " : "";
    form.setValue(key, (cur.slice(0, a) + pad + snippet + cur.slice(b)) as never, { shouldDirty: true });
    target.current = { field, start: a + pad.length + snippet.length, end: a + pad.length + snippet.length };
  };
  const form = useForm<FormValues>({
    defaultValues: {
      subject: initial?.subject ?? "Physics",
      chapter: initial?.chapter ?? "",
      topic: initial?.topic ?? "",
      subtopic: initial?.subtopic ?? "",
      academicLevel: initial?.academicLevel ?? "",
      difficulty: initial?.difficulty ?? "Medium",
      questionType: initial?.questionType ?? "single_correct",
      questionText: initial?.questionText ?? "",
      options: [0, 1, 2, 3].map((i) => initial?.options?.[i] ?? ""),
      optionCount: initial?.options?.length === 3 ? "3" : "4",
      correctOption: initial?.correctOption ? String(initial.correctOption) : "",
      correctOptions: (initial?.correctOptions ?? []).map(String),
      title: initial?.title ?? "",
      marks: initial?.marks != null ? String(initial.marks) : "",
      negativeMarks: initial?.negativeMarks != null ? String(initial.negativeMarks) : "",
      passageId: initial?.passageId ?? null,
      language: initial?.language ?? "",
      numericalAnswer: initial?.numericalAnswer ?? "",
      numericalTolerance: String(initial?.numericalTolerance ?? 0),
      explanation: initial?.explanation ?? "",
      questionImagesText: (initial?.questionImages ?? []).join("\n"),
      solutionImagesText: (initial?.solutionImages ?? []).join("\n"),
      originalQuestionId: initial?.originalQuestionId ?? "",
      originalSource: initial?.originalSource ?? "",
      sourceLicense: initial?.sourceLicense ?? "",
    },
  });
  const v = useWatch({ control: form.control });
  const type = v.questionType;

  const isMcq = type === "single_correct" || type === "multiple_correct";
  const count = v.optionCount === "3" ? 3 : 4;
  const num = (x: string) => (x.trim() === "" || !Number.isFinite(Number(x)) ? null : Number(x));
  const submit = (intent: "draft" | "save" | "verify") => form.handleSubmit(async (f) => {
    setError(null);
    const mcq = f.questionType === "single_correct" || f.questionType === "multiple_correct";
    const n = f.optionCount === "3" ? 3 : 4;
    const data: QuestionEditable = {
      subject: f.subject,
      chapter: f.chapter,
      topic: f.topic,
      subtopic: f.subtopic,
      academicLevel: f.academicLevel,
      difficulty: f.difficulty,
      questionType: f.questionType,
      questionText: f.questionText,
      options: mcq ? f.options.slice(0, n) : [],
      correctOption: f.questionType === "single_correct" && f.correctOption && Number(f.correctOption) <= n ? Number(f.correctOption) : null,
      correctOptions: f.questionType === "multiple_correct" ? (f.correctOptions ?? []).map(Number).filter((x) => x <= n).sort((a, b) => a - b) : [],
      title: f.title,
      marks: num(f.marks),
      negativeMarks: num(f.negativeMarks),
      passageId: f.passageId ?? null,
      language: f.language ?? "",
      numericalAnswer: f.questionType === "numerical" ? f.numericalAnswer || null : null,
      numericalTolerance: Number(f.numericalTolerance) || 0,
      explanation: f.explanation,
      questionImages: toList(f.questionImagesText),
      solutionImages: toList(f.solutionImagesText),
      originalQuestionId: f.originalQuestionId,
      originalSource: f.originalSource,
      sourceLicense: f.sourceLicense,
      ...(!id ? { bank, ...(bank === "training_placement" && tnpCat ? { placementCategory: tnpCat } : {}) } : {}),
    };
    if (!id && bank === "training_placement" && !tnpCat) return setError("Choose Technical or Non-Technical for the TNP Custom Question Bank.");
    try {
      if (id) {
        await api(`${apiBase}/${id}`, { method: "PATCH", json: { action: "update", data, intent } });
        toast.success(intent === "draft" ? "Saved as draft." : intent === "verify" ? "Question saved and verified." : "Question saved.");
      } else {
        await api(apiBase, { method: "POST", json: { ...data, intent } });
        toast.success(intent === "draft" ? "Saved as draft (not used in exams)." : intent === "verify" ? "Question created and verified." : "Question created and added to the bank.");
      }
      if (addAnother && !id) {
        form.reset({ ...form.getValues(), questionText: "", options: ["", "", "", ""], correctOption: "", correctOptions: [], numericalAnswer: "", explanation: "", title: "", questionImagesText: "", solutionImagesText: "", originalQuestionId: "" });
        setAddAnother(false);
        return;
      }
      router.push(!id && bank === "training_placement" && backHref === "/admin/questions" ? "/admin/placement" : backHref);
      router.refresh();
    } catch (e) {
      setError((e as ApiError).message);
    }
  });

  return (
    <form onSubmit={submit("save")} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]" noValidate>
      <Card>
        <CardHeader><div><CardTitle>New question in 4 steps</CardTitle><CardDescription>Fill the steps from top to bottom. The preview on the right shows exactly what students will see.</CardDescription></div></CardHeader>
        <CardContent className="space-y-4">
          {error && <Alert variant="danger">{error}</Alert>}
          <SectionTitle n={1} title="Where does it belong?" hint="Choose the question bank, then the subject and topic." />
          {!id && (
            <div className="space-y-3" data-testid="question-bank-choice">
              <p className="text-sm font-medium">Question bank <span className="text-danger">*</span></p>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Question bank">
                {(["database", "training_placement"] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={bank === k} data-testid={`qbank-${k}`}
                    onClick={() => {
                      setBank(k);
                      if (k === "database") setTnpCat("");
                    }}
                    className={cn("rounded-lg border p-3 text-left", bank === k ? "border-primary bg-primary-soft ring-1 ring-primary" : "hover:bg-muted/50")}>
                    <span className="block text-sm font-semibold">{QUESTION_BANK_LABELS[k]}</span>
                    <span className="block text-xs text-muted-foreground">{k === "database" ? "PCM, aptitude, coding and computer science questions." : "Training & placement questions: Technical or Non-Technical."}</span>
                  </button>
                ))}
              </div>
              {bank === "training_placement" && (
                <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="TNP type">
                  <span className="text-sm font-medium">Type <span className="text-danger">*</span></span>
                  {(["technical", "non_technical"] as const).map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={tnpCat === k} data-testid={`qtnp-${k}`}
                      onClick={() => {
                        setTnpCat(k);
                        if (!TNP_SUBJECTS[k].includes(form.getValues("subject"))) form.setValue("subject", TNP_SUBJECTS[k][0]);
                      }}
                      className={cn("rounded-md border px-3 py-1.5 text-sm", tnpCat === k ? "border-primary bg-primary-soft font-semibold" : "hover:bg-muted/50")}>
                      {k === "technical" ? "Technical" : "Non-Technical"}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Subject" htmlFor="subject"><Select id="subject" disabled={!id && bank === "training_placement" && !tnpCat} {...form.register("subject")}>{(!id && bank === "training_placement" && tnpCat ? TNP_SUBJECTS[tnpCat] : SUBJECTS.filter((x) => !(LOCKED_ENTRANCE_SUBJECTS as string[]).includes(x))).map((s) => <option key={s}>{s}</option>)}</Select></Field>
            <Field label="Topic" htmlFor="topic" hint="e.g. Kinematics, Arrays"><Input id="topic" {...form.register("topic")} /></Field>
            <Field label="How hard is it?" htmlFor="difficulty"><Select id="difficulty" {...form.register("difficulty")}>{DIFFICULTY_VALUES.map((s) => <option key={s}>{s}</option>)}</Select></Field>
          </div>
          <SectionTitle n={2} title="Write the question" hint="Type the question. Add a diagram if the question needs one." />
          <Field label="Answer type" htmlFor="questionType"><Select id="questionType" className="max-w-sm" {...form.register("questionType")}><option value="single_correct">Multiple choice, one correct answer</option><option value="multiple_correct">Multiple choice, more than one correct answer</option><option value="numerical">Number answer (student types a number)</option></Select></Field>
          <div className="space-y-1.5">
            <MathToolbar onKeyboard={() => setMathOpen(true)} />
            <Field label="Question text" htmlFor="questionText" required hint="For maths, click where the formula should go, then press “Math keyboard”."><Textarea id="questionText" rows={5} className="font-mono text-[14.5px]" data-math-field="questionText" onSelect={onTrack} onFocus={onTrack} onInput={onTrack} onKeyUp={onTrack} onClick={onTrack} {...form.register("questionText", { required: true })} /></Field>
          </div>
          <ImageUploadField id="qimg" label="Question diagram (optional)" help="Shown below the question. To put it inside the text, type [IMAGE] where it should appear." value={v.questionImagesText ?? ""} onChange={(x) => form.setValue("questionImagesText", x, { shouldDirty: true })} />
          <SectionTitle n={3} title="Answer" hint="Fill the options and mark the correct one." />
          {isMcq ? (
            <div className="space-y-3">
              <Field label="How many options?" htmlFor="optionCount">
                <Select id="optionCount" className="max-w-40" {...form.register("optionCount")}><option value="4">4 options</option><option value="3">3 options</option></Select>
              </Field>
              {Array.from({ length: count }, (_, i) => (
                <Field key={i} label={`Option ${"ABCD"[i]}`} htmlFor={`opt-${i}`}><Input id={`opt-${i}`} className="font-mono text-[14.5px]" data-math-field={`options.${i}`} onSelect={onTrack} onFocus={onTrack} onInput={onTrack} onKeyUp={onTrack} onClick={onTrack} {...form.register(`options.${i}` as const)} /></Field>
              ))}
              {type === "single_correct" ? (
                <Field label="Which option is correct?" htmlFor="correctOption">
                  <Select id="correctOption" {...form.register("correctOption")}><option value="">Not set</option>{Array.from({ length: count }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{"ABCD"[n - 1]}</option>)}</Select>
                </Field>
              ) : (
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium">Correct options (select all that are correct)</legend>
                  <div className="flex flex-wrap gap-3">
                    {Array.from({ length: count }, (_, i) => (
                      <label key={i} className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
                        <input type="checkbox" value={String(i + 1)} {...form.register("correctOptions")} /> {"ABCD"[i]}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Correct answer (number)" htmlFor="numericalAnswer" hint="Decimals and negatives work, e.g. 9.8 or -2.5"><Input id="numericalAnswer" inputMode="decimal" {...form.register("numericalAnswer")} /></Field>
              <Field label="Accept answers within ±" htmlFor="numericalTolerance" hint="0 means the answer must match exactly"><Input id="numericalTolerance" inputMode="decimal" {...form.register("numericalTolerance")} /></Field>
            </div>
          )}
          <SectionTitle n={4} title="Solution" hint="Explain the answer. Add a diagram if it helps." />
          <Field label="Solution" htmlFor="explanation" hint="Explain how to get the answer. Students see this after the exam if review is allowed."><Textarea id="explanation" rows={4} className="font-mono text-[14.5px]" data-math-field="explanation" onSelect={onTrack} onFocus={onTrack} onInput={onTrack} onKeyUp={onTrack} onClick={onTrack} {...form.register("explanation")} /></Field>
          <ImageUploadField id="simg" label="Solution diagram (optional)" help="Shown below the solution." value={v.solutionImagesText ?? ""} onChange={(x) => form.setValue("solutionImagesText", x, { shouldDirty: true })} />
          <details className="rounded-md border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground">More details (optional)</summary>
            <div className="mt-3 space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Chapter" htmlFor="chapter"><Input id="chapter" {...form.register("chapter")} /></Field>
                <Field label="Subtopic" htmlFor="subtopic"><Input id="subtopic" {...form.register("subtopic")} /></Field>
                <Field label="Short title" htmlFor="qtitle"><Input id="qtitle" maxLength={200} {...form.register("title")} /></Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Marks" htmlFor="qmarks" hint="For reference; each exam sets its own marking"><Input id="qmarks" inputMode="decimal" {...form.register("marks")} /></Field>
                <Field label="Negative marks" htmlFor="qneg"><Input id="qneg" inputMode="decimal" {...form.register("negativeMarks")} /></Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Original question ID" htmlFor="oqid"><Input id="oqid" {...form.register("originalQuestionId")} /></Field>
                <Field label="Original source" htmlFor="osrc"><Input id="osrc" {...form.register("originalSource")} /></Field>
                <Field label="License / attribution" htmlFor="lic"><Input id="lic" {...form.register("sourceLicense")} /></Field>
              </div>
            </div>
          </details>
        </CardContent>
        <MathKeyboardDialog open={mathOpen} onOpenChange={setMathOpen} onInsert={insertMath} />
        <CardFooter>
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
          <Button type="button" variant="outline" disabled={form.formState.isSubmitting} onClick={submit("draft")}>Save as draft</Button>
          {!id && <Button type="button" variant="outline" disabled={form.formState.isSubmitting} onClick={() => { setAddAnother(true); void submit("save")(); }}>Save &amp; add another</Button>}
          {canVerify && <Button type="button" variant="outline" disabled={form.formState.isSubmitting} onClick={submit("verify")}>Save &amp; verify</Button>}
          <Button type="submit" loading={form.formState.isSubmitting} data-testid="question-submit">{canVerify ? (id ? "Save changes" : "Create question") : "Submit for verification"}</Button>
        </CardFooter>
      </Card>
      <div className="xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader><CardTitle>Live preview</CardTitle></CardHeader>
          <CardContent>
            {v.questionText ? (
              <QuestionPreview
                questionText={v.questionText ?? ""}
                questionImages={toList(v.questionImagesText ?? "")}
                options={(v.options ?? []).slice(0, count).map((o) => o ?? "")}
                questionType={v.questionType ?? "single_correct"}
                correctOption={v.correctOption ? Number(v.correctOption) : null}
                correctOptions={(v.correctOptions ?? []).map(Number)}
                numericalAnswer={v.numericalAnswer ?? null}
                explanation={v.explanation}
                solutionImages={toList(v.solutionImagesText ?? "")}
              />
            ) : <p className="text-sm text-muted-foreground">Start typing the question to see how students will see it.</p>}
          </CardContent>
        </Card>
      </div>
    </form>
  );
}

function SectionTitle({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <div className="flex items-start gap-2.5 border-t pt-4 first:border-t-0 first:pt-0">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{n}</span>
      <div>
        <p className="text-[15px] font-semibold leading-6">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}
