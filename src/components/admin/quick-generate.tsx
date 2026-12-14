"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, RefreshCw, Settings2, SlidersHorizontal, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { api, ApiError } from "@/lib/client-api";
import { LOCKED_ENTRANCE_SUBJECTS, LOCKED_MESSAGE, QUESTION_BANK_LABELS, SUBJECT_GROUPS, SUBJECTS, TNP_SUBJECTS, type Subject } from "@/lib/constants";
import { formatTitle, planDifficulty, planSubjects, type QuickPreset } from "@/lib/exam/quick";
import { cn, formatDuration } from "@/lib/utils";
import type { ExamDefaultsInput } from "@/lib/validation/exam-defaults";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, ErrorState } from "@/components/ui/states";
import { useExamType } from "./exam-type-context";
import { ExamForPicker, examForIssues } from "@/components/shared/academic";
import { OPEN_AUDIENCE, type ExamAudience } from "@/lib/academic";
import { Badge } from "@/components/ui/badge";

type Config = ExamDefaultsInput & { id: string };
interface Stats { eligible: { subject: string; difficulty: string; type: string; count: number }[] }

const RESULT_LABEL = { immediate: "Shown after submission", after_end: "After the exam closes", manual: "When released by the cell" } as const;

export function QuickGenerate({ onSwitchToCustom }: { onSwitchToCustom: () => void }) {
  const examType = useExamType();
  const router = useRouter();
  const cfg = useApi<{ configuration: Config }>("/api/admin/exam-defaults");
  const stats = useApi<Stats>("/api/admin/questions/stats");
  const sp = useSearchParams();
  // ?subjects=Coding (or a comma list) preselects subjects, e.g. from the Coding Questions page.
  const [selected, setSelected] = useState<Subject[]>(() => (sp.get("subjects") ?? "").split(",").filter((x): x is Subject => (SUBJECTS as readonly string[]).includes(x)));
  const [busy, setBusy] = useState(false);
  const [audienceSel, setAudience] = useState<ExamAudience>({ ...OPEN_AUDIENCE });
  // Entrance examinations are always for 12th-passed students: no "Examination For" question.
  const audience: ExamAudience = examType === "entrance" ? { ...OPEN_AUDIENCE, category: "12th_passed" } : audienceSel;
  const n = (k: number) => (examType === "entrance" && k > 1 ? k - 1 : k);
  const [failure, setFailure] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [passPct, setPassPct] = useState("");
  const [minSubmit, setMinSubmit] = useState("0");
  /** Entrance: paper duration asked right here (hours + minutes); slots are then sized from it. */
  const [durH, setDurH] = useState(2);
  const [durM, setDurM] = useState(0);
  const durationMinutes = durH * 60 + durM;
  const [counts, setCounts] = useState<Partial<Record<Subject, number>>>({});
  const [diff, setDiff] = useState<{ Easy: number; Medium: number; Hard: number } | null>(null);
  const [banks, setBanks] = useState<("database" | "training_placement")[]>(["database"]);
  const [cats, setCats] = useState<("technical" | "non_technical")[]>([]);
  const [showKey, setShowKey] = useState(false);
  const [keyWhen, setKeyWhen] = useState<"after_end" | "immediate" | "manual">("after_end");
  const [showRanking, setShowRanking] = useState(false);
  const [bankAvail, setBankAvail] = useState<Record<string, Record<string, number>> | null>(null);

  // Only the TNP bank chosen: show the subjects of the chosen TNP type(s).
  const allowedSubjects: readonly Subject[] = banks.includes("database") ? SUBJECTS : (cats.length ? cats : (["technical", "non_technical"] as const)).flatMap((k) => TNP_SUBJECTS[k]);
  useEffect(() => {
    const t = setTimeout(() => setSelected((p) => (p.every((x) => allowedSubjects.includes(x)) ? p : p.filter((x) => allowedSubjects.includes(x)))), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowedSubjects.join("|")]);
  const c = cfg.data?.configuration;
  const profiles = (c as { profiles?: { key: string; name: string }[]; defaultProfile?: string } | undefined)?.profiles ?? [];
  const profileName = profiles.find((p) => p.key === (c as { defaultProfile?: string } | undefined)?.defaultProfile)?.name ?? "Proctored Examination";
  // Default question banks come from Settings; the admin can change them here.
  const defaultBanks = (c as { defaultBanks?: ("database" | "training_placement")[] } | undefined)?.defaultBanks;
  useEffect(() => {
    if (!defaultBanks?.length) return;
    const t = setTimeout(() => setBanks(defaultBanks), 0);
    return () => clearTimeout(t);
  }, [defaultBanks]);
  // Availability for the chosen banks (same rules as generation).
  useEffect(() => {
    let cancel = false;
    api<{ availability: Record<string, Record<string, number>> }>("/api/admin/exams/availability", {
      method: "POST",
      json: { subjectDistribution: SUBJECTS.map((x) => ({ subject: x, count: 0, topics: [] })), selection: { mode: "random", sources: [], includeNumerical: !!c?.includeNumerical, includeMultipleCorrect: false, manualQuestionIds: [], avoidRecentDays: 0, reuseScope: "all", banks, placementCategories: cats } },
    })
      .then((r) => !cancel && setBankAvail(r.availability))
      .catch(() => !cancel && setBankAvail(null));
    return () => {
      cancel = true;
    };
  }, [banks, cats, c?.includeNumerical]);
  const available = useMemo(() => {
    const m: Record<string, number> = {};
    if (bankAvail) for (const [subj, d] of Object.entries(bankAvail)) m[subj] = Object.values(d).reduce((a, n) => a + n, 0);
    else for (const e of stats.data?.eligible ?? []) if (e.type === "single_correct" || c?.includeNumerical) m[e.subject] = (m[e.subject] ?? 0) + e.count;
    return m;
  }, [bankAvail, stats.data, c?.includeNumerical]);

  // Suggested counts from the saved defaults; the admin can change every number.
  const suggested = useMemo(() => {
    if (!c || !selected.length) return null;
    const { counts, preset } = planSubjects(c.totalQuestions, selected, c.presets as QuickPreset[]);
    return { counts, preset, difficulty: planDifficulty(c.totalQuestions, c.difficultyPercent), title: formatTitle(c.titlePattern, selected, new Date()) };
  }, [c, selected]);
  const effective = useMemo(() => {
    if (!suggested) return null;
    const cs = Object.fromEntries(selected.map((s) => [s, counts[s] ?? suggested.counts[s] ?? 0])) as Record<string, number>;
    const total = Object.values(cs).reduce((a, n) => a + (Number(n) || 0), 0);
    // Easy / Medium / Hard are chosen by the admin (they start at 0).
    const d = diff ?? { Easy: 0, Medium: 0, Hard: 0 };
    return { counts: cs, total, difficulty: d, preset: Object.keys(counts).length ? null : suggested.preset };
  }, [suggested, selected, counts, diff, c]);
  const plan = effective ? { ...effective, title: title.trim() } : null;
  const diffTotal = plan ? plan.difficulty.Easy + plan.difficulty.Medium + plan.difficulty.Hard : 0;
  const mismatch = !!plan && diffTotal !== plan.total;
  const shortfalls = plan ? Object.entries(plan.counts).filter(([s, n]) => (available[s] ?? 0) < n) : [];

  const toggle = (s: Subject) => {
    if (examType === "entrance" && LOCKED_ENTRANCE_SUBJECTS.includes(s)) {
      toast.error(LOCKED_MESSAGE);
      return;
    }
    setFailure(null);
    setSelected((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));
  };

  async function generate() {
    setBusy(true);
    setFailure(null);
    try {
      const r = await api<{ id: string; title: string }>("/api/admin/exams/quick-generate", {
        method: "POST",
        json: { subjects: selected, title: title.trim(), ...(passPct.trim() !== "" ? { passingPercentage: Number(passPct) } : {}), minSubmitMinutes: Number(minSubmit) || 0, subjectCounts: plan?.counts, difficultyCounts: plan?.difficulty, banks, placementCategories: cats, audience, ...(examType === "entrance" ? { examinationType: "entrance", durationMinutes } : {}), showAnswerKey: showKey, ...(showKey ? { answerKeyWhen: keyWhen } : {}), showRanking },
      });
      toast.success(`“${r.title}” generated as a draft. Review the paper, then publish.`);
      router.push(`/admin/exams/${r.id}`);
    } catch (e) {
      setFailure((e as ApiError).message);
      setBusy(false);
    }
  }

  // Subjects render straight away; the settings panel loads on its own and never stays blank.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (c || cfg.error) return;
    const t = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(t);
  }, [c, cfg.error]);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Quick Generate</CardTitle>
            <CardDescription>Enter a name, pick subjects and how many questions. Duration, marking and all security settings come from Settings → Examination Defaults.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="qg-title" className="text-sm font-semibold">1. Examination name <span className="text-danger">*</span></label>
            <input id="qg-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={suggested?.title ? `e.g. ${suggested.title}` : "e.g. HCSO Technical Placement Test 2026"} className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="qg-pass" className="text-sm font-semibold">Passing percentage</label>
              <input id="qg-pass" type="number" min={0} max={100} value={passPct} onChange={(e) => setPassPct(e.target.value)} placeholder={`Default ${cfg.data?.configuration?.passingPercentage ?? 60}%`} className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              <p className="text-xs text-muted-foreground">Leave empty to use the default from Settings.</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="qg-minsub" className="text-sm font-semibold">Earliest submission (minutes after start)</label>
              <input id="qg-minsub" type="number" min={0} max={600} value={minSubmit} onChange={(e) => setMinSubmit(e.target.value)} className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              <p className="text-xs text-muted-foreground">Students cannot submit before this. 0 = any time. Automatic submission is not affected.</p>
            </div>
          </div>
          {examType !== "entrance" && <ExamForPicker value={audience} onChange={setAudience} number={2} />}
          {examType === "entrance" && (
            <div className="space-y-1.5" data-testid="qg-duration">
              <p className="text-sm font-semibold">Paper duration <span className="text-danger">*</span> <span className="font-normal text-muted-foreground">(how long the paper is; slot end times are filled from it)</span></p>
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="qg-dur-h">Hours</label>
                <select id="qg-dur-h" value={durH} onChange={(e) => setDurH(Number(e.target.value))} className="h-10 rounded-md border border-input bg-card px-3 text-[15px]">
                  {[0, 1, 2, 3, 4, 5, 6].map((h) => <option key={h} value={h}>{h} hour{h === 1 ? "" : "s"}</option>)}
                </select>
                <label className="sr-only" htmlFor="qg-dur-m">Minutes</label>
                <select id="qg-dur-m" value={durM} onChange={(e) => setDurM(Number(e.target.value))} className="h-10 rounded-md border border-input bg-card px-3 text-[15px]">
                  {[0, 15, 30, 45].map((m) => <option key={m} value={m}>{m} minutes</option>)}
                </select>
                <span className="text-sm text-muted-foreground">= {durationMinutes} minutes</span>
              </div>
            </div>
          )}
          <fieldset className="space-y-2" data-testid="quick-banks">
            <legend className="text-sm font-semibold">{n(3)}. Question bank <span className="text-danger">*</span></legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["database", "training_placement"] as const).map((k) => {
                const on = banks.includes(k);
                return (
                  <button key={k} type="button" role="checkbox" aria-checked={on} data-testid={`quick-bank-${k}`}
                    onClick={() => setBanks((b) => (b.includes(k) ? (b.length > 1 ? b.filter((x) => x !== k) : b) : [...b, k]))}
                    className={cn("flex items-center gap-3 rounded-lg border p-3 text-left text-sm", on ? "border-primary bg-primary-soft" : "hover:bg-muted/60")}>
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded border", on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card")}>{on && <Check className="size-3.5" />}</span>
                    <span className="font-medium">{QUESTION_BANK_LABELS[k]}</span>
                  </button>
                );
              })}
            </div>
            {banks.includes("training_placement") && (
              <div className="flex flex-wrap items-center gap-4 rounded-md border px-3 py-2 text-sm">
                <span className="text-muted-foreground">TNP questions:</span>
                {(["technical", "non_technical"] as const).map((k) => (
                  <label key={k} className="flex items-center gap-2"><input type="checkbox" data-testid={`quick-tnp-${k}`} checked={!cats.length || cats.includes(k)} onChange={() => setCats((p) => { const cur = p.length ? p : ["technical", "non_technical"] as ("technical" | "non_technical")[]; const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]; return next.length === 2 || !next.length ? [] : next; })} /> {k === "technical" ? "Technical" : "Non-Technical"}</label>
                ))}
              </div>
            )}
          </fieldset>
          <p className="text-sm font-semibold">{n(4)}. Subjects</p>
          {SUBJECT_GROUPS.map((g) => ({ ...g, subjects: g.subjects.filter((x) => allowedSubjects.includes(x) && !(examType === "entrance" && LOCKED_ENTRANCE_SUBJECTS.includes(x))) })).filter((g) => g.subjects.length).map((g) => (
            <fieldset key={g.name}>
              <legend className="mb-2 flex w-full items-center justify-between text-sm font-semibold">
                <span className="flex items-center gap-2">
                  {g.name === "PCM" ? "Entrance (PCM)" : g.name === "Aptitude" ? "Aptitude" : "Coding & Computer Science"}
                  {examType === "entrance" && g.subjects.every((x) => LOCKED_ENTRANCE_SUBJECTS.includes(x)) && <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold" data-testid="coding-locked">🔒 Locked</span>}
                </span>
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline dark:text-primary-soft-foreground"
                  onClick={() => (examType === "entrance" && g.subjects.some((x) => LOCKED_ENTRANCE_SUBJECTS.includes(x)) ? toast.error(LOCKED_MESSAGE) : setSelected((p) => (g.subjects.every((s) => p.includes(s)) ? p.filter((s) => !g.subjects.includes(s)) : [...new Set([...p, ...g.subjects])])))}
                >
                  {g.subjects.every((s) => selected.includes(s)) ? "Clear" : "Select all"}
                </button>
              </legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {g.subjects.map((s) => {
                  const on = selected.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(s)}
                      className={cn("flex items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring", on ? "border-primary bg-primary-soft" : "hover:bg-muted/60", examType === "entrance" && LOCKED_ENTRANCE_SUBJECTS.includes(s) && "opacity-60")}
                    >
                      <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded border", on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card")}>{on && <Check className="size-3.5" />}</span>
                      <span>
                        <span className="block text-[14.5px] font-medium">{s}</span>
                        <span className="block text-xs text-muted-foreground">{stats.data ? `${(available[s] ?? 0).toLocaleString("en-IN")} questions available` : "Counting…"}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {plan && (
            <fieldset className="space-y-3 border-t pt-4" data-testid="quick-counts">
              <legend className="text-sm font-semibold">{n(5)}. Number of questions</legend>
              <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(12rem,1fr))]">
                {selected.map((s) => (
                  <label key={s} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                    <span className="whitespace-nowrap">{s}</span>
                    <input type="number" min={0} max={500} value={plan.counts[s] ?? 0} onChange={(e) => setCounts((p) => ({ ...p, [s]: Math.max(0, Number(e.target.value) || 0) }))} className="h-8 w-20 shrink-0 rounded border border-input bg-card px-2 text-right tabular-nums" aria-label={`${s} questions`} />
                  </label>
                ))}
              </div>
              <p className="text-sm font-semibold">{n(6)}. Difficulty <span className="text-danger">*</span> <span className="font-normal text-muted-foreground">(you choose Easy, Medium and Hard)</span></p>
              <div className="grid grid-cols-3 gap-2">
                {(["Easy", "Medium", "Hard"] as const).map((d) => (
                  <label key={d} className="grid grid-cols-[minmax(0,1fr)_4.25rem] items-center gap-2 rounded-md border px-3 py-2 text-sm">
                    <span className={d === "Easy" ? "text-diff-easy-foreground" : d === "Medium" ? "text-diff-medium-foreground" : "text-diff-hard-foreground"}>{d}</span>
                    <input type="number" min={0} max={500} value={plan.difficulty[d]} onChange={(e) => setDiff({ ...plan.difficulty, [d]: Math.max(0, Number(e.target.value) || 0) })} className="h-8 w-full min-w-0 rounded border border-input bg-card px-2 text-right tabular-nums" aria-label={`${d} questions`} />
                  </label>
                ))}
              </div>
              <div className="space-y-2 border-t pt-4" data-testid="quick-answer-key">
                <p className="text-sm font-semibold">{n(7)}. Answer key</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span className="block text-muted-foreground">Show answer key to students?</span>
                    <select id="qg-show-key" aria-label="Show answer key to students" value={showKey ? "yes" : "no"} onChange={(e) => setShowKey(e.target.value === "yes")} className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px]">
                      <option value="no">No (default)</option>
                      <option value="yes">Yes</option>
                    </select>
                  </label>
                  {showKey && (
                    <label className="space-y-1 text-sm">
                      <span className="block text-muted-foreground">When?</span>
                      <select id="qg-key-when" aria-label="When to show the answer key" value={keyWhen} onChange={(e) => setKeyWhen(e.target.value as typeof keyWhen)} className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px]">
                        <option value="after_end">After the exam closes</option>
                        <option value="immediate">Right after the student submits</option>
                        <option value="manual">When the admin releases results</option>
                      </select>
                    </label>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{showKey ? "Students see their result with the correct answers and explanations at the chosen time." : "Students see only their score; correct answers and explanations stay hidden."}</p>
              </div>
              <div className="space-y-2 border-t pt-4" data-testid="quick-ranking">
                <p className="text-sm font-semibold">{n(8)}. Ranking</p>
                <label className="block max-w-sm space-y-1 text-sm">
                  <span className="block text-muted-foreground">Show ranking to students?</span>
                  <select aria-label="Show ranking to students" value={showRanking ? "yes" : "no"} onChange={(e) => setShowRanking(e.target.value === "yes")} className="h-10 w-full rounded-md border border-input bg-card px-3 text-[15px]">
                    <option value="no">No (default)</option>
                    <option value="yes">Yes, after the exam closes</option>
                  </select>
                </label>
                <p className="text-xs text-muted-foreground">{showRanking ? "After the exam closes, each student sees their rank and the ranking list (rank, name, marks)." : "Only you (the admin) see the ranking."}</p>
              </div>
              {mismatch && <Alert variant="warning">Choose how many Easy, Medium and Hard questions you want. They must add up to {plan.total} (now {diffTotal}).</Alert>}
            </fieldset>
          )}
        </CardContent>
      </Card>

      {!c ? (
        <Card className="xl:sticky xl:top-20 xl:self-start">
          <CardHeader><div><CardTitle>Step 2 · Default configuration</CardTitle><CardDescription>Applied automatically.</CardDescription></div></CardHeader>
          <CardContent className="space-y-3">
            {cfg.error ? (
              <ErrorState message={`Default settings could not be loaded: ${cfg.error.message}`} onRetry={() => cfg.reload()} />
            ) : (
              <>
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="size-4 animate-spin" /> Loading your default settings…</p>
                <Skeleton className="h-40" />
                {slow && (
                  <Alert variant="warning">
                    This is taking longer than usual. The development server may still be compiling, or the database may be slow to respond.
                    <Button size="sm" variant="outline" className="mt-2" onClick={() => { setSlow(false); void cfg.reload(); }}><RefreshCw /> Retry</Button>
                  </Alert>
                )}
              </>
            )}
          </CardContent>
        </Card>
      ) : (
      <Card className="xl:sticky xl:top-20 xl:self-start">
        <CardHeader>
          <div>
            <CardTitle>Step 2 · Default configuration</CardTitle>
            <CardDescription>
              Applied automatically. <Link href="/admin/settings/exam-defaults" className="font-medium text-primary hover:underline dark:text-primary-soft-foreground">View default settings</Link>
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <div><dt className="text-xs text-muted-foreground">Total questions</dt><dd className="font-medium tabular-nums">{plan?.total ?? c.totalQuestions}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Duration</dt><dd className="font-medium">{formatDuration(c.durationMinutes)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Difficulty</dt><dd className="font-medium">E {c.difficultyPercent.Easy}% · M {c.difficultyPercent.Medium}% · H {c.difficultyPercent.Hard}%</dd></div>
            <div><dt className="text-xs text-muted-foreground">Marking</dt><dd className="font-medium">+{c.marking.correct} / −{c.marking.incorrect} / {c.marking.unanswered}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Security profile</dt><dd className="font-medium">{profileName}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Validity</dt><dd className="font-medium">{c.defaultValidityDays} days · pass {c.passingPercentage}%</dd></div>
            <div className="col-span-2"><dt className="text-xs text-muted-foreground">Results</dt><dd className="font-medium">{showKey ? `${RESULT_LABEL[keyWhen]} · with answer key` : `${RESULT_LABEL[c.resultRelease]} · no answer key`}</dd></div>
          </dl>
          {plan && (
            <div className="rounded-lg border border-accent/30 bg-accent-soft/50 p-3" data-testid="quick-plan">
              <p className="text-xs text-muted-foreground">Exam to be generated</p>
              <p className="mt-0.5 font-semibold">{plan.title || <span className="text-muted-foreground">Enter the examination name</span>}</p>
              <ul className="mt-2 space-y-1">
                {Object.entries(plan.counts).map(([s, n]) => (
                  <li key={s} className="flex justify-between gap-2 tabular-nums">
                    <span>{s}</span>
                    <span className={cn((available[s] ?? 0) < n && "font-semibold text-danger")}>{n}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 border-t pt-2 text-xs tabular-nums text-muted-foreground">
                Easy {plan.difficulty.Easy} · Medium {plan.difficulty.Medium} · Hard {plan.difficulty.Hard} {plan.preset && <Badge variant="outline" className="ml-1">{plan.preset} preset</Badge>}
              </p>
            </div>
          )}
          {shortfalls.length > 0 && (
            <Alert variant="warning">Not enough questions in the bank: {shortfalls.map(([s, n]) => `${s} needs ${n}, ${available[s] ?? 0} available`).join("; ")}.</Alert>
          )}
          {failure && (
            <Alert variant="danger" title="The examination could not be generated">
              <p>{failure}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={onSwitchToCustom}><SlidersHorizontal /> Switch to Custom Generate</Button>
                <Button size="sm" variant="outline" asChild><Link href="/admin/settings/exam-defaults"><Settings2 /> Revise default counts</Link></Button>
              </div>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="flex-col items-stretch gap-2">
          <Button size="lg" onClick={generate} loading={busy} disabled={!selected.length || title.trim().length < 3 || (examType === "entrance" && durationMinutes < 10) || mismatch || !plan?.total || examForIssues(audience).length > 0}><Sparkles /> Generate examination</Button>
          <p className="text-center text-xs text-muted-foreground">{title.trim().length < 3 ? "Enter the examination name to continue." : examForIssues(audience).length ? examForIssues(audience)[0] : selected.length ? "Creates a draft and opens its preview. Nothing is published until you confirm." : "Select at least one subject to continue."}</p>
        </CardFooter>
      </Card>
      )}
    </div>
  );
}
