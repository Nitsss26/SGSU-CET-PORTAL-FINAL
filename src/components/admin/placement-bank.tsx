"use client";

import { useMemo, useRef, useState } from "react";
import { Bot, CheckCircle2, FileUp, GraduationCap, Laptop, Search, Sparkles, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { useDebounce } from "@/hooks/use-debounce";
import { api, ApiError, qs } from "@/lib/client-api";
import { DIFFICULTY_CLASSES } from "@/lib/difficulty";
import { cn } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Pagination } from "@/components/ui/pagination";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DifficultyBadge } from "@/components/shared/status";
import { MathText } from "@/components/question/math-text";

type Category = "technical" | "non_technical";

interface Stats {
  total: number;
  byCategory: Record<string, number>;
  byDifficulty: Record<string, number>;
  answers: { status: string; source: string; count: number }[];
  breakdown: { subject: string; topic: string; difficulty: string; count: number }[];
}
interface Item {
  id: string;
  originalQuestionId: string;
  subject: string;
  chapter?: string;
  topic: string;
  difficulty: string;
  questionText: string;
  options: string[];
  correctOption: number | null;
  explanation?: string;
  answerStatus?: string;
  answerSource?: string;
  sourceFile: string;
  questionImages: string[];
  topicConfidence?: number | null;
}
interface ListResponse {
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
interface Summary {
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
  files: { name: string; category: Category; extracted: number; imported: number; duplicates: number; warnings: string[] }[];
  ai: { enabled: boolean; provider: string | null; model: string };
}

const TABS: { key: Category; label: string; icon: typeof Laptop; hint: string }[] = [
  { key: "technical", label: "Technical", icon: Laptop, hint: "Programming, DSA, DBMS/SQL, OOPs, OS, networks, web" },
  { key: "non_technical", label: "Non-Technical", icon: GraduationCap, hint: "Aptitude, reasoning, verbal, PCM" },
];

export function PlacementBank() {
  const [tab, setTab] = useState<Category>("technical");
  const [subject, setSubject] = useState<string>("");
  const [topic, setTopic] = useState<string>("");
  const [difficulty, setDifficulty] = useState<string>("");
  const [answer, setAnswer] = useState<string>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [edit, setEdit] = useState<Item | null>(null);
  const q = useDebounce(search, 300);

  const all = useApi<Stats>("/api/admin/questions/stats?bank=training_placement");
  const stats = useApi<Stats>(`/api/admin/questions/stats${qs({ bank: "training_placement", placementCategory: tab })}`);
  const list = useApi<ListResponse>(
    `/api/admin/questions${qs({ bank: "training_placement", placementCategory: tab, subject: subject || undefined, topic: topic || undefined, difficulty: difficulty || undefined, answerStatus: answer || undefined, search: q || undefined, page, pageSize })}`,
  );
  const reload = () => {
    void all.reload();
    void stats.reload();
    void list.reload();
  };

  const groups = useMemo(() => {
    const m = new Map<string, Map<string, { total: number; Easy: number; Medium: number; Hard: number }>>();
    for (const b of stats.data?.breakdown ?? []) {
      const t = b.topic || "General";
      if (!m.has(b.subject)) m.set(b.subject, new Map());
      const g = m.get(b.subject)!;
      const row = g.get(t) ?? { total: 0, Easy: 0, Medium: 0, Hard: 0 };
      row.total += b.count;
      if (b.difficulty === "Easy" || b.difficulty === "Medium" || b.difficulty === "Hard") row[b.difficulty] += b.count;
      g.set(t, row);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [stats.data]);

  const answers = all.data?.answers ?? [];
  const sum = (f: (a: { status: string; source: string }) => boolean) => answers.filter(f).reduce((n, a) => n + a.count, 0);
  const ready = sum((a) => a.status !== "incomplete");
  const unresolved = sum((a) => a.status === "incomplete");
  const aiSolved = sum((a) => a.source === "ai_generated" && a.status !== "incomplete");
  const [solving, setSolving] = useState(false);
  const solve = async () => {
    setSolving(true);
    try {
      const r = await api<{ tried: number; solved: number; remaining: number }>("/api/admin/placement/resolve", { method: "POST" });
      toast.success(`${r.solved} of ${r.tried} answers solved and cross-checked. ${r.remaining} still without an answer.`);
      reload();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not solve answers.");
    } finally {
      setSolving(false);
    }
  };

  const pick = (s: string, t: string) => {
    setSubject(s);
    setTopic(t);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="TNP Custom Question Bank"
        description="Upload question papers; every question is sorted into Technical or Non-Technical, given a subject, topic and difficulty, and its answer is taken from the paper's answer key (or solved by AI when configured). Kept separate from the database question bank."
        breadcrumbs={[{ label: "Question Banks" }, { label: "TNP Custom Question Bank" }]}
        actions={<Button onClick={() => setUploadOpen(true)} data-testid="placement-upload-open"><UploadCloud /> Upload questions</Button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total questions" value={(all.data?.total ?? 0).toLocaleString("en-IN")} hint="In this bank" tone="primary" />
        <StatCard label="Ready for exams" value={ready.toLocaleString("en-IN")} hint="Have a trusted answer" tone="success" />
        <StatCard label="Answers solved by AI" value={aiSolved.toLocaleString("en-IN")} hint="Cross-checked twice" tone="accent" />
        <StatCard label="Without an answer" value={unresolved.toLocaleString("en-IN")} hint="Not used in scored exams" tone="warning" />
      </div>
      {unresolved > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning-soft/40 p-3 text-sm" data-testid="unresolved-banner">
          <span>{unresolved} question{unresolved === 1 ? "" : "s"} have no answer in the uploaded file. They stay out of scored exams until an answer is added or solved.</span>
          <span className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { setAnswer("incomplete"); setPage(1); }}>Show them</Button>
            <Button size="sm" onClick={solve} loading={solving} data-testid="placement-solve"><Bot /> Solve with AI</Button>
          </span>
        </div>
      )}

      <Card>
        <div className="flex gap-1 border-b px-3 pt-3" role="tablist" aria-label="Category">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => { setTab(t.key); pick("", ""); }}
              className={cn("-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-[15px] font-semibold transition-colors", tab === t.key ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
              data-testid={`placement-tab-${t.key}`}
            >
              <t.icon className="size-4" />
              {t.label}
              <Badge variant="outline">{(all.data?.byCategory?.[t.key] ?? 0).toLocaleString("en-IN")}</Badge>
            </button>
          ))}
          <p className="ml-auto hidden self-center pb-2 text-xs text-muted-foreground md:block">{TABS.find((t) => t.key === tab)?.hint}</p>
        </div>

        <div className="grid lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="max-h-[70vh] overflow-y-auto border-b p-3 lg:border-b-0 lg:border-r" aria-label="Topics">
            <button onClick={() => pick("", "")} className={cn("mb-2 w-full rounded-md px-3 py-2 text-left text-sm font-medium", !subject && !topic ? "bg-accent-soft text-accent-soft-foreground" : "hover:bg-muted")}>
              All topics · {(stats.data?.total ?? 0).toLocaleString("en-IN")}
            </button>
            {stats.loading && !stats.data ? <Skeleton className="h-40" /> : groups.length === 0 ? <p className="px-2 text-sm text-muted-foreground">No questions yet. Upload a file to start.</p> : null}
            {groups.map(([s, topics]) => (
              <div key={s} className="mb-3">
                <button onClick={() => pick(s, "")} className={cn("w-full rounded px-2 py-1 text-left text-xs font-semibold uppercase tracking-wide", subject === s && !topic ? "text-accent" : "text-muted-foreground hover:text-foreground")}>{s}</button>
                {[...topics.entries()].sort((a, b) => b[1].total - a[1].total).map(([t, c]) => (
                  <button key={t} onClick={() => pick(s, t)} className={cn("mt-0.5 w-full rounded-md px-2.5 py-1.5 text-left", subject === s && topic === t ? "bg-accent-soft" : "hover:bg-muted")} data-testid="placement-topic">
                    <span className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{t}</span><span className="text-xs text-muted-foreground">{c.total}</span></span>
                    <span className="mt-0.5 flex gap-2 text-[11px] font-medium">
                      <span className={DIFFICULTY_CLASSES.Easy.text}>E {c.Easy}</span>
                      <span className={DIFFICULTY_CLASSES.Medium.text}>M {c.Medium}</span>
                      <span className={DIFFICULTY_CLASSES.Hard.text}>H {c.Hard}</span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </aside>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search question text or topic" className="pl-9" aria-label="Search" />
              </div>
              <Select value={difficulty} onChange={(e) => { setDifficulty(e.target.value); setPage(1); }} className="w-36" aria-label="Difficulty">
                <option value="">All levels</option><option>Easy</option><option>Medium</option><option>Hard</option>
              </Select>
              <Select value={answer} onChange={(e) => { setAnswer(e.target.value); setPage(1); }} className="w-44" aria-label="Answer">
                <option value="">All answers</option><option value="complete">With answer</option><option value="incomplete">Without answer</option>
              </Select>
            </div>
            {(subject || topic) && <p className="border-b px-4 py-2 text-sm"><span className="text-muted-foreground">Showing:</span> <span className="font-semibold">{subject}{topic ? ` › ${topic}` : ""}</span></p>}
            {list.error ? <ErrorState message={list.error.message} onRetry={() => void list.reload()} /> : list.loading && !list.data ? <div className="p-4"><Skeleton className="h-60" /></div> : !list.data?.items.length ? (
              <EmptyState icon={FileUp} title="No questions here" description="Upload a Word, Excel, CSV or JSON file to add questions to this tab." />
            ) : (
              <ol className="divide-y" data-testid="placement-list">
                {list.data.items.map((it, n) => (
                  <li key={it.id} className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">Q{(page - 1) * pageSize + n + 1}</span>
                      <DifficultyBadge difficulty={it.difficulty} />
                      <Badge variant="outline">{it.subject}</Badge>
                      <Badge variant="outline">{it.chapter ? `${it.chapter} › ` : ""}{it.topic}</Badge>
                      <span className="font-mono">{it.sourceFile}</span>
                      {it.answerStatus === "incomplete" ? <Badge className="bg-warning-soft text-warning">No answer yet</Badge> : it.answerSource === "ai_generated" ? <Badge className="bg-accent-soft text-accent-soft-foreground"><Sparkles className="size-3" /> AI answer</Badge> : null}
                      <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setEdit(it)} data-testid="placement-edit-answer">{it.answerStatus === "incomplete" ? "Add answer" : "Edit answer"}</Button>
                    </div>
                    <MathText text={it.questionText} className="whitespace-pre-line text-[15px] font-medium" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {it.questionImages?.map((src) => <img key={src} src={src} alt="Question figure" className="max-h-56 rounded border bg-white" />)}
                    <ul className="grid gap-1.5 sm:grid-cols-2">
                      {it.options.map((o, j) => (
                        <li key={j} className={cn("flex gap-2 rounded-md border px-3 py-1.5 text-sm", it.correctOption === j + 1 && "border-success/50 bg-success-soft/50 font-medium")}>
                          <span className="font-semibold">{"ABCD"[j]}.</span><MathText text={o} />{it.correctOption === j + 1 && <CheckCircle2 className="ml-auto size-4 shrink-0 text-success" aria-label="Correct answer" />}
                        </li>
                      ))}
                    </ul>
                    {it.explanation && <p className="rounded-md bg-muted/60 px-3 py-2 text-sm"><span className="font-semibold">Explanation: </span><MathText text={it.explanation} /></p>}
                  </li>
                ))}
              </ol>
            )}
            {list.data && list.data.total > 0 && <div className="border-t p-3"><Pagination page={page} totalPages={list.data.totalPages} total={list.data.total} pageSize={pageSize} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1); }} /></div>}
          </div>
        </div>
      </Card>

      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} tab={tab} onDone={reload} />
      {edit && <AnswerDialog item={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function UploadDialog({ open, onOpenChange, tab, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; tab: Category; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const close = (o: boolean) => {
    if (busy) return;
    onOpenChange(o);
    if (!o) {
      setFiles([]);
      setResult(null);
      setError("");
    }
  };
  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      files.forEach((f) => body.append("files", f));
      body.append("category", tab);
      const r = await fetch("/api/admin/placement/upload", { method: "POST", body });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error?.message ?? "Upload failed.");
      setResult(j as Summary);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Upload questions</DialogTitle>
          <DialogDescription>Word (.docx), Excel (.xlsx), CSV, JSON or JSONL. Several files at once is fine. Files named “Non-Tech”, “Physics”, “Chemistry”, “Maths” or “PCM” go to Non-Technical; “Tech” or “Technical” go to Technical; otherwise the current tab is used.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {!result ? (
            <>
              <input ref={input} type="file" multiple accept=".docx,.xlsx,.csv,.json,.jsonl" className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} data-testid="placement-files" />
              <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-sm text-muted-foreground hover:bg-muted/40">
                <UploadCloud className="size-7 text-accent" />
                {files.length ? <span className="font-medium text-foreground">{files.map((f) => f.name).join(", ")}</span> : "Click to choose files"}
              </button>
              {busy && <Alert>Reading the files, sorting questions into topics, estimating difficulty and checking answers… Large papers can take a minute.</Alert>}
              {error && <Alert variant="danger">{error}</Alert>}
            </>
          ) : (
            <div className="space-y-3" data-testid="placement-summary">
              <Alert variant="success">{result.imported} new question{result.imported === 1 ? "" : "s"} saved from {result.totalFiles} file{result.totalFiles === 1 ? "" : "s"}. {result.examReady} are ready for exams.</Alert>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <SummaryStat label="Questions found" value={result.extracted} />
                <SummaryStat label="Saved (new)" value={result.imported} />
                <SummaryStat label="Already in bank" value={result.duplicates} />
                <SummaryStat label="Ready for exams" value={result.examReady} tone="text-success" />
                <SummaryStat label="Technical" value={result.technical} />
                <SummaryStat label="Non-Technical" value={result.nonTechnical} />
                <SummaryStat label="Easy" value={result.easy} tone={DIFFICULTY_CLASSES.Easy.text} />
                <SummaryStat label="Medium" value={result.medium} tone={DIFFICULTY_CLASSES.Medium.text} />
                <SummaryStat label="Hard" value={result.hard} tone={DIFFICULTY_CLASSES.Hard.text} />
                <SummaryStat label="Answers from file" value={result.answersExtracted} />
                <SummaryStat label="Answers solved by AI" value={result.answersResolvedByAi} />
                <SummaryStat label="Still without answer" value={result.unresolved} tone={result.unresolved ? "text-warning" : undefined} />
              </div>
              {!result.ai.enabled && result.unresolved > 0 && <Alert>AI is not configured on the server, so missing answers were not solved. Set AI_PROVIDER and AI_API_KEY, then press “Solve with AI” — or add the answers yourself.</Alert>}
              <ul className="space-y-1 text-sm">
                {result.files.map((f) => (
                  <li key={f.name} className="rounded-md border px-3 py-2"><span className="font-medium">{f.name}</span> · {f.category === "technical" ? "Technical" : "Non-Technical"} · {f.extracted} found, {f.imported} new{f.duplicates ? `, ${f.duplicates} already present` : ""}{f.warnings.length ? <span className="block text-xs text-muted-foreground">{f.warnings.join(" ")}</span> : null}</li>
                ))}
              </ul>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          {!result ? (
            <>
              <Button variant="outline" onClick={() => close(false)} disabled={busy}>Cancel</Button>
              <Button onClick={run} disabled={!files.length} loading={busy} data-testid="placement-upload-run"><FileUp /> Upload and process</Button>
            </>
          ) : (
            <Button onClick={() => close(false)}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SummaryStat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-md border p-2.5"><p className="text-xs text-muted-foreground">{label}</p><p className={cn("text-lg font-semibold", tone)}>{value}</p></div>
  );
}

function AnswerDialog({ item, onClose, onSaved }: { item: Item; onClose: () => void; onSaved: () => void }) {
  const [correct, setCorrect] = useState(item.correctOption ?? 0);
  const [explanation, setExplanation] = useState(item.explanation ?? "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api(`/api/admin/placement/questions/${item.id}`, { method: "PATCH", json: { correctOption: correct, explanation } });
      toast.success("Answer saved. The question is ready for exams.");
      onSaved();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Correct answer</DialogTitle>
          <DialogDescription>Optional: only needed when a file had no answer or you want to correct one.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <MathText text={item.questionText} className="whitespace-pre-line font-medium" />
          <div className="grid gap-2" role="radiogroup" aria-label="Correct option">
            {item.options.map((o, j) => (
              <label key={j} className={cn("flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm", correct === j + 1 && "border-success bg-success-soft/50")}>
                <input type="radio" name="correct" checked={correct === j + 1} onChange={() => setCorrect(j + 1)} className="mt-1" />
                <span className="font-semibold">{"ABCD"[j]}.</span><MathText text={o} />
              </label>
            ))}
          </div>
          <Textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={3} placeholder="Explanation (optional)" aria-label="Explanation" />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!correct} loading={busy}>Save answer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
