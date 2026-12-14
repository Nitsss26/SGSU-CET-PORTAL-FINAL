"use client";

import { useEffect, useId, useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { api, ApiError } from "@/lib/client-api";
import { SUBJECT_GROUPS, type Subject } from "@/lib/constants";
import { DifficultyLabel } from "@/components/shared/status";
import { cn, formatDateTime } from "@/lib/utils";
import { examDefaultsSchema, type ExamDefaultsInput } from "@/lib/validation/exam-defaults";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Switch } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, ErrorState } from "@/components/ui/states";

type Config = ExamDefaultsInput & { id: string; updatedAt?: string; settingsVersion?: number };
type Profile = NonNullable<ExamDefaultsInput["profiles"]>[number];

function Num({ id, value, onChange, min = 0, max = 500, step = 1, suffix }: { id: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  return (
    <div className="relative">
      <Input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(Number(e.target.value))} className={cn("tabular-nums", suffix && "pr-14")} />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">{suffix}</span>}
    </div>
  );
}

function Toggle({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-[14.5px] font-medium">{label}</span>
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

export function ExamDefaultsForm() {
  const { data, error, reload } = useApi<{ configuration: Config }>("/api/admin/exam-defaults");
  const [c, setC] = useState<Config | null>(null);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  useEffect(() => {
    if (!data) return;
    const t = setTimeout(() => setC(data.configuration), 0);
    return () => clearTimeout(t);
  }, [data]);

  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  if (!c) return <div className="space-y-4"><Skeleton className="h-48" /><Skeleton className="h-64" /></div>;

  const set = <K extends keyof Config>(k: K, v: Config[K]) => setC((p) => (p ? { ...p, [k]: v } : p));
  const pctSum = c.difficultyPercent.Easy + c.difficultyPercent.Medium + c.difficultyPercent.Hard;
  const preset = (name: string) => c.presets.find((p) => p.name === name);
  function setPresetCount(name: string, subjects: Subject[], subject: Subject, n: number) {
    setC((p) => {
      if (!p) return p;
      const others = p.presets.filter((x) => x.name !== name);
      const cur = p.presets.find((x) => x.name === name) ?? { name, counts: Object.fromEntries(subjects.map((s) => [s, 0])) };
      return { ...p, presets: [...others, { ...cur, counts: { ...cur.counts, [subject]: n } }] };
    });
  }

  async function save() {
    if (!c) return;
    const { id, updatedAt, settingsVersion, ...body } = c;
    void updatedAt;
    void settingsVersion;
    const parsed = examDefaultsSchema.safeParse(body);
    if (!parsed.success) {
      setProblems(parsed.error.issues.map((i) => i.message));
      return;
    }
    setProblems([]);
    setSaving(true);
    try {
      const r = await api<{ configuration: Config }>(`/api/admin/exam-defaults/${id}`, { method: "PATCH", json: parsed.data });
      setC(r.configuration);
      toast.success("Default examination settings saved. Quick Generate will use them for new exams.");
    } catch (e) {
      setProblems([(e as ApiError).message]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <Alert variant="info">Quick Generate uses these settings for every new exam. Changing them never affects exams that already exist — each exam keeps a copy of the settings it was created with.</Alert>

      <Card>
        <CardHeader><div><CardTitle>General</CardTitle><CardDescription>Title, size and timing of a generated exam.</CardDescription></div></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Exam title pattern" htmlFor="tp" className="sm:col-span-2" hint="{subjects} becomes e.g. “PCM Entrance” or “Physics”; {date} becomes today's date.">
            <Input id="tp" value={c.titlePattern} onChange={(e) => set("titlePattern", e.target.value)} />
          </Field>
          <Field label="Category" htmlFor="cat" className="sm:col-span-2"><Input id="cat" value={c.examCategory} onChange={(e) => set("examCategory", e.target.value)} /></Field>
          <Field label="Total questions" htmlFor="tq"><Num id="tq" value={c.totalQuestions} onChange={(n) => set("totalQuestions", n)} min={1} /></Field>
          <Field label="Duration" htmlFor="dur"><Num id="dur" value={c.durationMinutes} onChange={(n) => set("durationMinutes", n)} min={1} max={600} suffix="min" /></Field>
          <Field label="Exam validity" htmlFor="val" hint="How long the link and code accept new attempts."><Num id="val" value={c.defaultValidityDays} onChange={(n) => set("defaultValidityDays", n)} min={1} max={365} suffix="days" /></Field>
          <Field label="Passing percentage" htmlFor="pp"><Num id="pp" value={c.passingPercentage} onChange={(n) => set("passingPercentage", n)} max={100} suffix="%" /></Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><div><CardTitle>Question distribution</CardTitle><CardDescription>Subject counts for each subject combination, and the difficulty mix.</CardDescription></div></CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            {SUBJECT_GROUPS.map((g) => {
              const p = preset(g.name);
              const sum = g.subjects.reduce((a, s) => a + (p?.counts[s] ?? 0), 0);
              return (
                <div key={g.name} className="rounded-lg border p-4">
                  <p className="text-sm font-semibold">{g.name} default</p>
                  <p className="text-xs text-muted-foreground">Used when exactly these subjects are selected.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {g.subjects.map((s) => (
                      <Field key={s} label={s} htmlFor={`p-${g.name}-${s}`}><Num id={`p-${g.name}-${s}`} value={p?.counts[s] ?? 0} onChange={(n) => setPresetCount(g.name, g.subjects, s, n)} /></Field>
                    ))}
                  </div>
                  <p className={cn("mt-2 text-sm font-medium tabular-nums", sum === c.totalQuestions ? "text-success" : "text-warning")}>
                    Total {sum} / {c.totalQuestions}{sum !== c.totalQuestions && " — counts are scaled proportionally to the total"}
                  </p>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">Any other combination of subjects is split as evenly as possible.</p>
          <div>
            <p className="mb-2 text-sm font-semibold">Difficulty mix</p>
            <div className="grid max-w-xl gap-3 sm:grid-cols-3">
              {(["Easy", "Medium", "Hard"] as const).map((d) => (
                <Field key={d} label={<DifficultyLabel difficulty={d} />} htmlFor={`d-${d}`}><Num id={`d-${d}`} value={c.difficultyPercent[d]} onChange={(n) => set("difficultyPercent", { ...c.difficultyPercent, [d]: n })} max={100} suffix="%" /></Field>
              ))}
            </div>
            <p className={cn("mt-2 text-sm font-medium tabular-nums", pctSum === 100 ? "text-success" : "text-danger")}>Total {pctSum}%{pctSum !== 100 && " — must be 100%"}</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><div><CardTitle>Scoring</CardTitle><CardDescription>Marks per question.</CardDescription></div></CardHeader>
          <CardContent className="space-y-1">
            <div className="grid grid-cols-3 gap-3 pb-2">
              <Field label="Correct (+)" htmlFor="mc"><Num id="mc" value={c.marking.correct} onChange={(n) => set("marking", { ...c.marking, correct: n })} step={0.25} /></Field>
              <Field label="Incorrect (−)" htmlFor="mi"><Num id="mi" value={c.marking.incorrect} onChange={(n) => set("marking", { ...c.marking, incorrect: n })} step={0.25} /></Field>
              <Field label="Unanswered" htmlFor="mu"><Num id="mu" value={c.marking.unanswered} onChange={(n) => set("marking", { ...c.marking, unanswered: n })} min={-100} step={0.25} /></Field>
            </div>
            <div className="divide-y">
              <Toggle label="Shuffle question order" description="Each student sees the questions in a different order within each subject." checked={c.shuffleQuestions} onChange={(v) => set("shuffleQuestions", v)} />
              <Toggle label="Shuffle option order" description="Options A–D appear in a different order for each student." checked={c.shuffleOptions} onChange={(v) => set("shuffleOptions", v)} />
              <Toggle label="Include numerical-answer questions" description="Off: only four-option single-correct questions are used." checked={c.includeNumerical} onChange={(v) => set("includeNumerical", v)} />
            </div>
            <Field label="Repeat control (days)" htmlFor="avoid-days" hint="Quick Generate skips questions used in another paper during this many days. 0 = off.">
              <Num id="avoid-days" value={c.avoidRecentDays ?? 0} onChange={(n) => set("avoidRecentDays", n)} min={0} max={365} />
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Results</CardTitle><CardDescription>What students see after submitting.</CardDescription></div></CardHeader>
          <CardContent className="space-y-1">
            <Field label="Result visibility" htmlFor="rr">
              <Select id="rr" value={c.resultRelease} onChange={(e) => set("resultRelease", e.target.value as Config["resultRelease"])}>
                <option value="immediate">Immediately after submission</option>
                <option value="after_end">After the exam closes</option>
                <option value="manual">When I release them</option>
              </Select>
            </Field>
            <div className="divide-y">
              <Toggle label="Show answer key to students" description="Off by default. Students see correct answers and explanations once results are released." checked={c.allowAnswerReview} onChange={(v) => set("allowAnswerReview", v)} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><div><CardTitle>Question banks and security profile for new exams</CardTitle><CardDescription>Quick Generate uses the default profile; Custom Generate lets you pick any saved profile.</CardDescription></div></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Default security profile" htmlFor="dp">
            <Select id="dp" value={c.defaultProfile ?? "proctored"} onChange={(e) => set("defaultProfile", e.target.value as Config["defaultProfile"])}>
              {(c.profiles ?? []).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </Select>
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Question banks for Quick Generate</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              {([["database", "Core Question Bank"], ["training_placement", "TNP Custom Question Bank"]] as const).map(([k, label]) => {
                const cur = c.defaultBanks ?? ["database"];
                return <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={cur.includes(k)} onChange={() => set("defaultBanks", cur.includes(k) ? (cur.length > 1 ? cur.filter((x) => x !== k) : cur) : [...cur, k])} /> {label}</label>;
              })}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      {(c.profiles ?? []).map((p, i) => (
        <ProfileEditor key={p.key} profile={p} isDefault={(c.defaultProfile ?? "proctored") === p.key} onChange={(next) => setC((prev) => (prev ? { ...prev, profiles: (prev.profiles ?? []).map((x, j) => (j === i ? next : x)) } : prev))} />
      ))}

      {problems.length > 0 && <Alert variant="danger" title="Please fix these before saving"><ul className="list-disc pl-4">{problems.map((p) => <li key={p}>{p}</li>)}</ul></Alert>}
      <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-3 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <p className="text-xs text-muted-foreground">{c.updatedAt ? `Last saved ${formatDateTime(c.updatedAt)} · settings version ${(c as { settingsVersion?: number }).settingsVersion ?? 1}` : "Not saved yet — these are the starting values."}</p>
        <Button onClick={save} loading={saving} size="lg"><Save /> Save as default</Button>
      </div>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-[14.5px] font-semibold">{title}</p>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
      <div className="mt-1 divide-y">{children}</div>
    </div>
  );
}

function NumRow({ label, hint, value, onChange, min, max, suffix }: { label: string; hint?: string; value: number; onChange: (n: number) => void; min: number; max: number; suffix?: string }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <label htmlFor={id}><span className="block text-[14.5px] font-medium">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</label>
      <div className="w-28"><Num id={id} value={value} onChange={onChange} min={min} max={max} suffix={suffix} /></div>
    </div>
  );
}

/** One saved security profile, grouped the way an CET Entrance Cell thinks about it. */
function ProfileEditor({ profile: p, isDefault, onChange }: { profile: Profile; isDefault: boolean; onChange: (p: Profile) => void }) {
  const s = p.security;
  const cm = p.cameraMonitoring;
  const sec = (patch: Partial<Profile["security"]>) => onChange({ ...p, security: { ...s, ...patch } });
  const cam = (patch: Partial<Profile["cameraMonitoring"]>) => onChange({ ...p, cameraMonitoring: { ...cm, ...patch } });
  return (
    <Card data-testid={`profile-editor-${p.key}`}>
      <CardHeader>
        <div>
          <CardTitle>{p.name} {isDefault && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-soft-foreground">Default</span>}</CardTitle>
          <CardDescription>{p.description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 lg:grid-cols-2">
        <Section title="Camera monitoring" description="Face presence and head direction are checked on the student's device. No video is recorded or uploaded, and no face recognition is done.">
          <Toggle label="Enable camera monitoring" description="The student allows the camera before starting." checked={cm.enabled} onChange={(v) => { cam({ enabled: v }); sec({ camera: v }); }} />
          <Toggle label="Face presence detection" description="Reminder when no face is seen." checked={cm.facePresenceDetection} onChange={(v) => cam({ facePresenceDetection: v })} />
          <Toggle label="Head direction (left/right) notes" description="Informational only, never a warning." checked={cm.headOrientationMonitoring} onChange={(v) => cam({ headOrientationMonitoring: v })} />
          <NumRow label="Initial alert after" value={cm.initialReminderSeconds} onChange={(n) => cam({ initialReminderSeconds: n })} min={1} max={30} suffix="sec" />
          <NumRow label="Sustained activity alert after" hint="Keeps the alert visible and logs an informational event." value={cm.sustainedAlertSeconds ?? 3} onChange={(n) => cam({ sustainedAlertSeconds: n, headTurnSeconds: Math.max(2, Math.min(cm.headTurnSeconds, n)) })} min={2} max={60} suffix="sec" />
          <NumRow label="Camera turned off: grace period" value={s.cameraGraceSeconds ?? 10} onChange={(n) => sec({ cameraGraceSeconds: n })} min={5} max={600} suffix="sec" />
          <Toggle label="Submit if the camera stays off" description="After the grace period the exam is submitted with saved answers (admin can restore it)." checked={s.cameraDisconnectPolicy === "auto_submit"} onChange={(v) => sec({ cameraDisconnectPolicy: v ? "auto_submit" : "warn" })} />
        </Section>
        <Section title="Microphone monitoring" description="Relative sound level only. Nothing is recorded, transcribed or uploaded, and noise is never treated as cheating.">
          <Toggle label="Enable microphone monitoring" checked={s.microphone && s.soundMonitoring} onChange={(v) => sec({ microphone: v, soundMonitoring: v })} />
          <NumRow label="“Background audio detected” after" value={s.audioAlertSeconds ?? 2} onChange={(n) => sec({ audioAlertSeconds: n })} min={1} max={30} suffix="sec" />
          <NumRow label="“Please reduce background noise” after" value={s.audioSustainSeconds ?? 3} onChange={(n) => sec({ audioSustainSeconds: n })} min={2} max={60} suffix="sec" />
          <NumRow label="Microphone turned off: grace period" value={s.microphoneGraceSeconds ?? 10} onChange={(n) => sec({ microphoneGraceSeconds: n })} min={5} max={600} suffix="sec" />
          <Toggle label="Submit if the microphone stays off" checked={s.microphoneDisconnectPolicy === "auto_submit"} onChange={(v) => sec({ microphoneDisconnectPolicy: v ? "auto_submit" : "warn" })} />
        </Section>
        <Section title="Browser rules (count as warnings)">
          <Toggle label="Require fullscreen" checked={s.fullscreen} onChange={(v) => sec({ fullscreen: v, fullscreenExitWarnings: v ? s.fullscreenExitWarnings : false })} />
          <Toggle label="Warn on leaving fullscreen" checked={s.fullscreenExitWarnings} onChange={(v) => sec({ fullscreenExitWarnings: v })} />
          <Toggle label="Warn on tab switching" checked={s.tabSwitchWarnings} onChange={(v) => sec({ tabSwitchWarnings: v })} />
          <Toggle label="Warn on window focus loss" checked={!!s.focusLossWarnings} onChange={(v) => sec({ focusLossWarnings: v })} />
          <NumRow label="Maximum confirmed warnings" value={s.maxWarnings} onChange={(n) => sec({ maxWarnings: n })} min={1} max={20} />
          <Toggle label="Submit at the warning limit" checked={s.terminateOnMaxWarnings} onChange={(v) => sec({ terminateOnMaxWarnings: v })} />
          <Toggle label="Camera warnings count in the same limit" description="A face not visible beyond the camera warning time adds to the same warning count. Head turns and background sound are never counted." checked={!!cm.countTowardSharedLimit} onChange={(v) => cam({ countTowardSharedLimit: v })} />
        </Section>
        <Section title="Network, attempts and students">
          <Toggle label="Submit after a long network loss" description="Short interruptions never submit; answers saved on the server are kept." checked={s.networkPolicy === "auto_submit"} onChange={(v) => sec({ networkPolicy: v ? "auto_submit" : "resume" })} />
          <NumRow label="Network grace period" value={s.networkGraceSeconds} onChange={(n) => sec({ networkGraceSeconds: n })} min={30} max={3600} suffix="sec" />
          <Toggle label="One attempt per student" checked={s.oneAttempt} onChange={(v) => sec({ oneAttempt: v })} />
          <Toggle label="Student-specific watermark" description="Enrollment number and exam code repeated behind the questions." checked={s.watermark !== false} onChange={(v) => sec({ watermark: v })} />
          <Toggle label="Only verified students" description="Off: any signed-in student who matches the exam's branch/year/semester may take it." checked={!!s.requireVerifiedStudent} onChange={(v) => sec({ requireVerifiedStudent: v })} />
        </Section>
      </CardContent>
    </Card>
  );
}
