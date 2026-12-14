"use client";

import { CodingBankBanner } from "./coding-bank-import";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Bot, CheckCircle2, Code2, Download, FlaskConical, Search, ShieldCheck, Sparkles, XCircle, Zap } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { useDebounce } from "@/hooks/use-debounce";
import { api, ApiError, qs } from "@/lib/client-api";
import { CODE_LANGUAGE_LABELS, CODE_LANGUAGES, CODING_TOPICS, DIFFICULTIES, type CodeLanguage } from "@/lib/constants";
import { DIFFICULTY_CLASSES } from "@/lib/difficulty";
import { cn } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/label";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { Sheet } from "@/components/ui/dialog";
import { DifficultyBadge } from "@/components/shared/status";
import { previewText, MathText } from "@/components/question/math-text";
import { QuestionPreview } from "./question-preview";

type Diff = (typeof DIFFICULTIES)[number];
interface CodingStats {
  total: number;
  byStatus: Record<string, number>;
  byLanguage: Record<string, number>;
  byMethod: Record<string, number>;
  bySource: Record<string, number>;
  usedInPapers: number;
  topics: { topic: string; target: number; counts: Record<Diff, number>; targets: Record<Diff, number>; total: number }[];
  ai: { enabled: boolean; provider: string | null; model: string };
}
interface Row {
  id: string;
  originalQuestionId: string;
  topic: string;
  subtopic: string;
  difficulty: string;
  questionText: string;
  sourceType: string;
  verificationStatus: string;
  language?: string;
  codeVerification?: { method?: string } | null;
}
interface ListResponse {
  items: Row[];
  total: number;
  page: number;
  totalPages: number;
}
interface FullQuestion extends Row {
  options: string[];
  correctOption: number | null;
  numericalAnswer: string | null;
  explanation: string;
  questionImages: string[];
  solutionImages: string[];
  questionType: string;
  subject: string;
  curationNotes?: string[];
}

const METHOD_LABEL: Record<string, string> = {
  code_execution: "Output verified by running the code",
  empirical_growth: "Complexity measured empirically",
  fix_check: "Fix verified against test cases",
};

function MethodBadge({ row }: { row: Pick<Row, "codeVerification" | "sourceType" | "verificationStatus"> }) {
  const m = row.codeVerification?.method;
  if (row.verificationStatus === "rejected") return <Badge variant="danger"><XCircle /> Rejected</Badge>;
  if (m) return <Badge variant="success" title={METHOD_LABEL[m]}><ShieldCheck /> Execution-verified</Badge>;
  if (row.sourceType === "ai_generated") return <Badge variant="warning" title="Not used in exams until verified"><Bot /> AI draft · review</Badge>;
  if (row.verificationStatus === "verified") return <Badge variant="success"><CheckCircle2 /> Verified</Badge>;
  return <Badge>Pending review</Badge>;
}

export function CodingQuestions() {
  const stats = useApi<CodingStats>("/api/admin/coding/stats");
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 300);
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [language, setLanguage] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  const filters = { search: q || undefined, topic: topic || undefined, difficulty: difficulty || undefined, language: language || undefined, verificationStatus: status === "ai" ? undefined : status || undefined, sourceType: status === "ai" ? "ai_generated" : undefined };
  const listUrl = `/api/admin/questions${qs({ subject: "Coding", page, pageSize: 20, sort: "originalQuestionId", ...filters })}`;
  const list = useApi<ListResponse>(listUrl);
  const exportUrl = (format: "jsonl" | "csv") => `/api/admin/coding/export${qs({ format, ...filters })}`;

  const reloadAll = () => {
    void list.reload();
    void stats.reload();
  };

  return (
    <div>
      <PageHeader
        title="Coding & DSA questions"
        description="These questions are part of the Question Bank (subject: Coding). Every answer in the ready-made set was checked by running the program. AI drafts are not used in exams until someone reviews them."
        breadcrumbs={[{ label: "Question Bank", href: "/admin/questions?subject=Coding" }, { label: "Coding & DSA" }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild><a href={exportUrl("jsonl")} data-testid="coding-export-jsonl"><Download /> Export JSONL</a></Button>
            <Button variant="outline" asChild><a href={exportUrl("csv")}><Download /> Export CSV</a></Button>
            <Button variant="outline" asChild><Link href="/admin/exams/new?subjects=Coding"><Zap /> Generate coding exam</Link></Button>
            <Button onClick={() => setAiOpen(true)} data-testid="coding-ai-open"><Sparkles /> AI drafts</Button>
          </div>
        }
      />

      {stats.error ? (
        <ErrorState message={stats.error.message} onRetry={() => void stats.reload()} />
      ) : !stats.data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <>
          {stats.data.total === 0 && <div className="mb-4"><CodingBankBanner onDone={reloadAll} /></div>}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="coding-stats">
            <StatCard label="Coding questions" value={stats.data.total.toLocaleString("en-IN")} icon={Code2} tone="accent" hint={`${stats.data.topics.filter((t) => t.total > 0).length} topics`} />
            <StatCard label="Execution-verified" value={Object.values(stats.data.byMethod).reduce((a, n) => a + (n ?? 0), 0) - (stats.data.byMethod[""] ?? 0)} icon={ShieldCheck} tone="success" hint="Answer keys checked by running code" />
            <StatCard label="AI drafts to review" value={stats.data.bySource.ai_generated ?? 0} icon={Bot} tone="warning" hint={stats.data.ai.enabled ? `Provider: ${stats.data.ai.provider}` : "AI provider not configured"} />
            <StatCard label="Used in papers" value={stats.data.usedInPapers} icon={FlaskConical} tone="primary" hint="Distinct questions in any exam paper" />
          </div>

          <Card className="mt-4">
            <CardHeader>
              <div>
                <CardTitle>Coverage by topic and difficulty</CardTitle>
                <CardDescription>Count / target. Targets follow the 30 % Easy · 40 % Medium · 30 % Hard split.</CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {CODE_LANGUAGES.map((l) => (
                  <Badge key={l} variant="outline">{CODE_LANGUAGE_LABELS[l]} {stats.data!.byLanguage[l] ?? 0}</Badge>
                ))}
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table data-testid="coding-coverage">
                <THead>
                  <TR>
                    <TH>Topic</TH>
                    {DIFFICULTIES.map((d) => <TH key={d} className={cn("text-right", DIFFICULTY_CLASSES[d].text)}>{d}</TH>)}
                    <TH className="text-right">Total</TH>
                  </TR>
                </THead>
                <TBody>
                  {stats.data.topics.map((t) => (
                    <TR key={t.topic} className="cursor-pointer" onClick={() => { setTopic(t.topic); setPage(1); }}>
                      <TD className="font-medium">{t.topic}</TD>
                      {DIFFICULTIES.map((d) => (
                        <TD key={d} className="text-right tabular-nums">
                          <span className={cn(t.target && t.counts[d] < t.targets[d] && "text-danger font-semibold")}>{t.counts[d]}</span>
                          {t.target > 0 && <span className="text-muted-foreground"> / {t.targets[d]}</span>}
                        </TD>
                      ))}
                      <TD className="text-right font-semibold tabular-nums">{t.total}{t.target > 0 && <span className="font-normal text-muted-foreground"> / {t.target}</span>}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}

      <Card className="mt-4">
        <CardContent className="space-y-3 pt-4">
          <div className="grid gap-2 md:grid-cols-[1fr_repeat(4,minmax(0,170px))]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Search coding questions" placeholder="Search text, ID or subtopic" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="pl-8" />
            </div>
            <Select aria-label="Topic" value={topic} onChange={(e) => { setTopic(e.target.value); setPage(1); }}>
              <option value="">All topics</option>
              {CODING_TOPICS.map((t) => <option key={t}>{t}</option>)}
            </Select>
            <Select aria-label="Difficulty" value={difficulty} onChange={(e) => { setDifficulty(e.target.value); setPage(1); }}>
              <option value="">All difficulties</option>
              {DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}
            </Select>
            <Select aria-label="Language" value={language} onChange={(e) => { setLanguage(e.target.value); setPage(1); }} data-testid="coding-language-filter">
              <option value="">All languages</option>
              {CODE_LANGUAGES.map((l) => <option key={l} value={l}>{CODE_LANGUAGE_LABELS[l]}</option>)}
            </Select>
            <Select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Any status</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
              <option value="ai">AI drafts</option>
            </Select>
          </div>
          {list.error ? (
            <ErrorState message={list.error.message} onRetry={() => void list.reload()} />
          ) : !list.data ? (
            <TableSkeleton rows={8} />
          ) : list.data.items.length === 0 ? (
            <EmptyState icon={Code2} title="No coding questions match" description="No coding questions match these filters." action={<Button variant="outline" asChild><Link href="/admin/import/upload">Import questions</Link></Button>} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table data-testid="coding-list">
                  <THead>
                    <TR>
                      <TH className="w-28">ID</TH>
                      <TH>Question</TH>
                      <TH className="w-44">Topic</TH>
                      <TH className="w-24">Difficulty</TH>
                      <TH className="w-20">Language</TH>
                      <TH className="w-44">Verification</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {list.data.items.map((r) => (
                      <TR key={r.id} className="cursor-pointer" onClick={() => setOpenId(r.id)} data-testid="coding-row">
                        <TD className="font-mono text-xs">{r.originalQuestionId || r.id.slice(-6)}</TD>
                        <TD className="max-w-md"><MathText text={previewText(r.questionText, 110)} className="line-clamp-1 whitespace-normal" /></TD>
                        <TD className="text-sm">{r.topic}<span className="block text-xs text-muted-foreground">{r.subtopic}</span></TD>
                        <TD><DifficultyBadge difficulty={r.difficulty} /></TD>
                        <TD className="text-sm">{CODE_LANGUAGE_LABELS[r.language as CodeLanguage] ?? "—"}</TD>
                        <TD><MethodBadge row={r} /></TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
              <Pagination page={list.data.page} totalPages={list.data.totalPages} onPage={setPage} total={list.data.total} pageSize={20} />
            </>
          )}
        </CardContent>
      </Card>

      <QuestionSheet id={openId} onClose={() => setOpenId(null)} onChanged={reloadAll} />
      <AiDraftSheet open={aiOpen} onOpenChange={setAiOpen} enabled={!!stats.data?.ai.enabled} onCreated={reloadAll} />
    </div>
  );
}

function QuestionSheet({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const q = useApi<{ question: FullQuestion } | FullQuestion>(id ? `/api/admin/questions/${id}` : null);
  const data = q.data ? ("question" in q.data ? q.data.question : q.data) : null;
  const [busy, setBusy] = useState(false);
  const act = async (action: "verify" | "reject" | "reset_review" | "archive", reason?: string) => {
    if (!id) return;
    setBusy(true);
    try {
      await api(`/api/admin/questions/${id}`, { method: "PATCH", json: { action, ...(reason ? { reason } : {}) } });
      toast.success(action === "verify" ? "Question verified" : action === "reject" ? "Question rejected" : action === "archive" ? "Question archived" : "Review reset");
      onChanged();
      if (action === "archive") onClose();
      else void q.reload();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={!!id}
      onOpenChange={(o) => !o && onClose()}
      title={data ? data.originalQuestionId || "Coding question" : "Coding question"}
      description={data ? `${data.topic}${data.subtopic ? ` · ${data.subtopic}` : ""}` : undefined}
      width="max-w-3xl"
      footer={
        data && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" asChild><Link href={`/admin/questions/${data.id}/edit`}>Edit</Link></Button>
            <Button variant="outline" disabled={busy} onClick={() => act("archive")}>Archive</Button>
            {data.verificationStatus !== "rejected" && <Button variant="outline" disabled={busy} onClick={() => act("reject", "Rejected from Coding Questions")}>Reject</Button>}
            {data.verificationStatus !== "verified" && <Button disabled={busy} onClick={() => act("verify")} data-testid="coding-verify">Verify</Button>}
            {data.verificationStatus === "rejected" && <Button variant="outline" disabled={busy} onClick={() => act("reset_review")}>Reset review</Button>}
          </div>
        )
      }
    >
      {!data ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <DifficultyBadge difficulty={data.difficulty} />
            {data.language && <Badge variant="outline">{CODE_LANGUAGE_LABELS[data.language as CodeLanguage]}</Badge>}
            <MethodBadge row={data} />
          </div>
          {data.codeVerification?.method && <Alert variant="success" icon={ShieldCheck}>{METHOD_LABEL[data.codeVerification.method]}.</Alert>}
          {data.sourceType === "ai_generated" && data.verificationStatus !== "verified" && (
            <Alert variant="warning" icon={Bot} title="AI draft">The answer key was produced by an AI model and has not been checked. It is not used in any exam until you verify it.</Alert>
          )}
          <QuestionPreview {...data} />
          {!!data.curationNotes?.length && <ul className="list-disc pl-5 text-xs text-muted-foreground">{data.curationNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </div>
      )}
    </Sheet>
  );
}

function AiDraftSheet({ open, onOpenChange, enabled, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; enabled: boolean; onCreated: () => void }) {
  const [form, setForm] = useState({ topic: CODING_TOPICS[0] as string, difficulty: "Medium" as Diff, language: "python" as CodeLanguage, count: 5, focus: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ created: number; duplicates: number; rejected: string[] } | null>(null);
  const valid = useMemo(() => form.count >= 1 && form.count <= 10, [form.count]);
  const submit = async () => {
    setBusy(true);
    setResult(null);
    try {
      const r = await api<{ created: number; duplicates: number; rejected: string[] }>("/api/admin/coding/ai-drafts", { method: "POST", json: form });
      setResult(r);
      toast.success(`${r.created} AI draft(s) added for review`);
      onCreated();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Generate AI drafts"
      description="Drafts are saved as pending questions. They never appear in an exam until an admin verifies them."
      footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button><Button disabled={!enabled || busy || !valid} onClick={submit} data-testid="coding-ai-generate"><Sparkles /> {busy ? "Generating…" : "Generate drafts"}</Button></div>}
    >
      <div className="space-y-4">
        {!enabled && <Alert variant="warning" title="AI provider not configured">Set <code>AI_PROVIDER</code> (anthropic or openai) and <code>AI_API_KEY</code> on the server to enable drafts. Keys are used only on the server.</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Topic" htmlFor="ai-topic"><Select id="ai-topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>{CODING_TOPICS.map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Difficulty" htmlFor="ai-diff"><Select id="ai-diff" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as Diff })}>{DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}</Select></Field>
          <Field label="Language" htmlFor="ai-lang"><Select id="ai-lang" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as CodeLanguage })}>{CODE_LANGUAGES.map((l) => <option key={l} value={l}>{CODE_LANGUAGE_LABELS[l]}</option>)}</Select></Field>
          <Field label="How many (1–10)" htmlFor="ai-count"><Input id="ai-count" type="number" min={1} max={10} value={form.count} onChange={(e) => setForm({ ...form, count: Math.round(Number(e.target.value) || 1) })} /></Field>
        </div>
        <Field label="Focus (optional)" htmlFor="ai-focus"><Input id="ai-focus" maxLength={300} placeholder="e.g. off-by-one errors in loops" value={form.focus} onChange={(e) => setForm({ ...form, focus: e.target.value })} /></Field>
        {result && (
          <Alert variant={result.created ? "success" : "warning"} title={`${result.created} draft(s) created`}>
            {result.duplicates > 0 && <p>{result.duplicates} duplicate(s) of existing questions were skipped.</p>}
            {result.rejected.length > 0 && <ul className="list-disc pl-5">{result.rejected.map((r) => <li key={r}>{r}</li>)}</ul>}
          </Alert>
        )}
      </div>
    </Sheet>
  );
}
