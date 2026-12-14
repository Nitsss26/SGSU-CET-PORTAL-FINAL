"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarRange, Eye, Plus, Radio, Rocket, Sparkles, Trash2, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { CATEGORY_LABEL, QUALIFICATIONS, dateLabel, datesBetween, endsNextDay, minutesBetween, slotLabel } from "@/lib/cet";
import { utcToZonedInput, zonedInputToUtc } from "@/lib/timezone";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface CourseRow { id: string; name: string; code: string; category: "technical" | "non_technical"; degreeLevel: string; branches: string[]; eligibleQualifications: string[]; isActive: boolean }
export interface SlotRecord {
  id: string; date: string; dateLabel: string; label: string; capacity: number | null; reserved: number; confirmed: number; available: number | null; status: string;
  examId: string | null; paperStatus: string; questions: number; overlap: { questions: number; sharedWithEarlierSlots: number; reused: boolean } | null;
  registrations: { pending: number; confirmed: number }; attempts: { inProgress: number; submitted: number };
}
export interface EntranceData {
  id: string; title: string; category: string; courseIds: string[]; courses: string[]; targetCategories: string[]; startDate: string; endDate: string; dateMode?: "range" | "specific"; examDates?: string[];
  registrationStart: string; registrationEnd: string; slots: { start: string; end: string; capacity: number | null }[]; fee: number; reminderHour: number;
  warningsAllowed: number; requireDocuments: boolean; resultNotice: string; baseExamId: string; status: string;
  generationReport: { shortage?: string | null; generated?: number; slots?: number; uniqueQuestions?: number; reuseApproved?: boolean; skippedStarted?: number } | null; slotRecords: SlotRecord[];
}

const DEFAULT_SLOTS: { start: string; end: string; capacity: number | null }[] = [
  { start: "10:00", end: "12:00", capacity: 100 },
  { start: "14:00", end: "16:00", capacity: 100 },
  { start: "18:00", end: "20:00", capacity: 100 },
];

/** Entrance-specific setup on top of the exam made with Create Examination: courses, dates, slots, slot-wise papers. */
export function EntranceSetupCard({ examId }: { examId: string }) {
  const { data, reload } = useApi<{ base: { durationMinutes: number; totalQuestions: number; version: number }; entrance: EntranceData | null }>(`/api/admin/exams/${examId}/entrance`);
  const courses = useApi<{ courses: CourseRow[] }>("/api/admin/cet/courses");
  const e = data?.entrance ?? null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [f, setF] = useState(() => ({
    category: "technical" as "technical" | "non_technical",
    courseIds: [] as string[],
    targetCategories: ["12th_appearing", "12th_passed"] as string[],
    startDate: today,
    endDate: today,
    dateMode: "range" as "range" | "specific",
    examDates: [] as string[],
    registrationStart: utcToZonedInput(new Date()),
    registrationEnd: utcToZonedInput(new Date(Date.now() + 7 * 86_400_000)),
    slots: DEFAULT_SLOTS,
    fee: 500,
    reminderHour: 8,
    warningsAllowed: 10,
    requireDocuments: true,
    resultNotice: "Your personal interview will commence soon.",
  }));
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "save" | "generate" | "publish">(null);
  const [err, setErr] = useState<string | null>(null);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [allowReuse, setAllowReuse] = useState(false);

  useEffect(() => {
    if (!e || loadedFor === e.id) return;
    queueMicrotask(() => {
      setLoadedFor(e.id);
      setF({
        category: e.category as "technical" | "non_technical",
        courseIds: e.courseIds,
        targetCategories: e.targetCategories.length ? e.targetCategories : ["12th_appearing", "12th_passed"],
        startDate: e.startDate,
        endDate: e.endDate,
        dateMode: e.dateMode ?? "range",
        examDates: e.examDates ?? [],
        registrationStart: utcToZonedInput(e.registrationStart),
        registrationEnd: utcToZonedInput(e.registrationEnd),
        slots: e.slots,
        fee: e.fee,
        reminderHour: e.reminderHour,
        warningsAllowed: e.warningsAllowed ?? 10,
        requireDocuments: e.requireDocuments !== false,
        resultNotice: e.resultNotice ?? "Your personal interview will commence soon.",
      });
    });
  }, [e, loadedFor]);

  const locked = !!e && e.status !== "draft";
  // Courses open to the chosen academic categories (12th Appearing / Passed) and of the chosen track.
  const catCourses = (courses.data?.courses ?? []).filter((c) => c.isActive && c.category === f.category && c.eligibleQualifications.some((q) => f.targetCategories.includes(q)));
  const preview = useMemo(
    () => (f.dateMode === "specific" ? [...f.examDates].sort() : f.startDate && f.endDate && f.endDate >= f.startDate ? datesBetween(f.startDate, f.endDate) : []),
    [f.dateMode, f.examDates, f.startDate, f.endDate],
  );
  const [pick, setPick] = useState(today);
  const addDate = () => setF((p) => (!pick || p.examDates.includes(pick) ? p : { ...p, examDates: [...p.examDates, pick].sort() }));
  const duration = data?.base.durationMinutes ?? 0;
  const issues: string[] = [];
  if (!f.courseIds.length) issues.push("Select at least one eligible course.");
  if (!f.targetCategories.length) issues.push("Select the academic category (12th Passed).");
  if (!preview.length) issues.push(f.dateMode === "specific" ? "Add at least one examination date." : "Choose a valid examination date range.");
  f.slots.forEach((s, i) => {
    const m = minutesBetween(s.start, s.end);
    if (m <= 0) issues.push(`Slot ${i + 1}: start and end time cannot be the same.`);
    if (s.capacity !== null && !(s.capacity >= 1)) issues.push(`Slot ${i + 1}: enter the number of seats or tick “No seat limit”.`);
    else if (m < duration) issues.push(`Slot ${i + 1} is ${m} minutes; the examination needs ${duration} minutes.`);
  });

  /** HH:MM + minutes (same day, capped at 23:59). */
  const addMinutes = (t: string, m: number) => {
    const [h, mm] = t.split(":").map(Number);
    const total = (h * 60 + mm + m) % (24 * 60); // past midnight → next day
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };
  // Changing the start time fills the end time from the examination duration (it can still be edited).
  const setSlot = (i: number, patch: Partial<(typeof f.slots)[number]>) =>
    setF((p) => ({ ...p, slots: p.slots.map((s, j) => (j === i ? { ...s, ...patch, ...(patch.start && duration ? { end: addMinutes(patch.start, duration) } : {}) } : s)) }));

  async function save(): Promise<boolean> {
    setErr(null);
    setBusy("save");
    try {
      await api(`/api/admin/exams/${examId}/entrance`, { method: "PUT", json: { ...f, registrationStart: zonedInputToUtc(f.registrationStart), registrationEnd: zonedInputToUtc(f.registrationEnd) } });
      await reload(true);
      toast.success("Entrance setup saved.");
      return true;
    } catch (x) {
      setErr((x as ApiError).message);
      toast.error((x as ApiError).message);
      return false;
    } finally {
      setBusy(null);
    }
  }
  async function generate() {
    if (!(await save())) return;
    const id = (await api<{ entrance: EntranceData | null }>(`/api/admin/exams/${examId}/entrance`)).entrance?.id;
    if (!id) return;
    setBusy("generate");
    setErr(null);
    try {
      await api(`/api/admin/cet/entrance/${id}/generate`, { method: "POST", json: { allowReuse } });
      setNeedsApproval(false);
      toast.success("Slot-wise question papers generated.");
    } catch (x) {
      const a = x as ApiError;
      setErr(a.message);
      toast.error(a.message);
      if ((a.details as { needsApproval?: boolean } | undefined)?.needsApproval) setNeedsApproval(true);
    } finally {
      setBusy(null);
      await reload(true);
    }
  }
  async function publish() {
    if (!e) return;
    setBusy("publish");
    setErr(null);
    try {
      await api(`/api/admin/cet/entrance/${e.id}/publish`, { method: "POST" });
      toast.success("Entrance examination published. Registration is open in its registration window.");
      await reload(true);
    } catch (x) {
      setErr((x as ApiError).message);
      toast.error((x as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  const generated = !!e?.slotRecords.length && e.slotRecords.every((s) => s.examId && s.paperStatus !== "Not generated");
  return (
    <Card data-testid="entrance-setup">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2"><CalendarRange className="size-5 text-primary" /> Entrance setup {e && <Badge variant={e.status === "published" ? "success" : "warning"}>{e.status === "published" ? "Published" : "Draft"}</Badge>}</CardTitle>
        <CardDescription>
          Questions, marking and security come from this examination. Add the courses, dates and slots; a separate question paper is generated for every slot. Camera, fullscreen and microphone are always on for entrance examinations.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {locked && (
          <Alert variant="success" title="Published">
            Dates and slots are frozen. Manage registrations, slots, monitoring and results on the <Link className="font-medium underline" href={`/admin/entrance/${e!.id}`}>entrance examination page</Link>.
          </Alert>
        )}
        <fieldset disabled={locked || !!busy} className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-semibold">1. Academic category</p>
            <div className="flex flex-wrap gap-2" data-testid="cet-target">
              {QUALIFICATIONS.filter((q) => q.value === "12th_appearing" || q.value === "12th_passed").map((q) => {
                const on = f.targetCategories.includes(q.value);
                return (
                  <button
                    key={q.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setF((p) => ({ ...p, targetCategories: on ? p.targetCategories.filter((x) => x !== q.value) : [...p.targetCategories, q.value] }))}
                    className={`rounded-lg border-2 px-4 py-2 text-sm font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60"}`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
          </div>
          {f.targetCategories.length > 0 && (
            <>
              <Field label="2. Examination category" htmlFor="cet-category" className="max-w-xs">
                <Select id="cet-category" value={f.category} onChange={(ev) => setF((p) => ({ ...p, category: ev.target.value as "technical" | "non_technical", courseIds: [] }))}>
                  <option value="technical">Technical</option>
                  <option value="non_technical">Non-Technical</option>
                </Select>
              </Field>
              <div className="space-y-2">
                <p className="text-sm font-semibold">3. Eligible courses ({CATEGORY_LABEL[f.category]}, 12th Passed)</p>
                <div className="flex flex-wrap gap-2" data-testid="cet-courses">
                  {catCourses.map((c) => {
                    const on = f.courseIds.includes(c.id);
                    return (
                      <label key={c.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${on ? "border-primary bg-primary-soft/50" : ""}`}>
                        <input type="checkbox" checked={on} onChange={() => setF((p) => ({ ...p, courseIds: on ? p.courseIds.filter((x) => x !== c.id) : [...p.courseIds, c.id] }))} />
                        {c.name}
                      </label>
                    );
                  })}
                  {!catCourses.length && <p className="text-sm text-muted-foreground">No active {CATEGORY_LABEL[f.category]} courses for 12th Passed. <Link className="underline" href="/admin/entrance/courses">Add courses</Link></p>}
                </div>
              </div>
            </>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Registration fee (₹)" htmlFor="cet-fee">
              <Input id="cet-fee" type="number" min={0} value={f.fee} onChange={(ev) => setF((p) => ({ ...p, fee: Number(ev.target.value) }))} />
            </Field>
            <Field label="Reminder email time (IST hour)" htmlFor="cet-reminder" hint="Sent on the examination day.">
              <Input id="cet-reminder" type="number" min={0} max={23} value={f.reminderHour} onChange={(ev) => setF((p) => ({ ...p, reminderHour: Number(ev.target.value) }))} />
            </Field>
          </div>
          <div className="space-y-2" data-testid="exam-dates">
            <p className="text-sm font-semibold">Examination dates</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Examination dates">
              <Button type="button" size="sm" variant={f.dateMode === "range" ? "default" : "outline"} aria-pressed={f.dateMode === "range"} onClick={() => setF((p) => ({ ...p, dateMode: "range" }))} data-testid="date-mode-range">Continuous dates (from – to)</Button>
              <Button type="button" size="sm" variant={f.dateMode === "specific" ? "default" : "outline"} aria-pressed={f.dateMode === "specific"} onClick={() => setF((p) => ({ ...p, dateMode: "specific" }))} data-testid="date-mode-specific">Selected dates only (e.g. 3, 7, 10)</Button>
            </div>
            {f.dateMode === "range" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Examination start date" htmlFor="cet-start"><Input id="cet-start" type="date" value={f.startDate} onChange={(ev) => setF((p) => ({ ...p, startDate: ev.target.value }))} /></Field>
                <Field label="Examination end date" htmlFor="cet-end"><Input id="cet-end" type="date" value={f.endDate} onChange={(ev) => setF((p) => ({ ...p, endDate: ev.target.value }))} /></Field>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-end gap-2">
                  <Field label="Pick a date" htmlFor="cet-pick-date"><Input id="cet-pick-date" type="date" min={today} value={pick} onChange={(ev) => setPick(ev.target.value)} /></Field>
                  <Button type="button" size="sm" variant="outline" onClick={addDate} data-testid="add-exam-date"><Plus /> Add date</Button>
                </div>
                <div className="flex flex-wrap gap-2" data-testid="selected-dates">
                  {!f.examDates.length && <p className="text-sm text-muted-foreground">No dates added yet.</p>}
                  {f.examDates.map((d) => (
                    <span key={d} className="inline-flex items-center gap-1 rounded-full border bg-muted px-3 py-1 text-sm">
                      {dateLabel(d)}
                      <button type="button" aria-label={`Remove ${dateLabel(d)}`} className="text-muted-foreground hover:text-danger" onClick={() => setF((p) => ({ ...p, examDates: p.examDates.filter((x) => x !== d) }))}>×</button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Registration opens (IST)" htmlFor="cet-reg-start"><Input id="cet-reg-start" type="datetime-local" value={f.registrationStart} onChange={(ev) => setF((p) => ({ ...p, registrationStart: ev.target.value }))} /></Field>
            <Field label="Registration closes (IST)" htmlFor="cet-reg-end"><Input id="cet-reg-end" type="datetime-local" value={f.registrationEnd} onChange={(ev) => setF((p) => ({ ...p, registrationEnd: ev.target.value }))} /></Field>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Slots (applied to every examination date) · duration {duration} min</p>
              <Button type="button" size="sm" variant="outline" onClick={() => setF((p) => ({ ...p, slots: [...p.slots, { start: "09:00", end: addMinutes("09:00", duration || 120), capacity: 100 }] }))} data-testid="add-slot"><Plus /> Add slot</Button>
            </div>
            <div className="space-y-2" data-testid="slot-editor">
              {f.slots.map((s, i) => (
                <div key={i} className="flex flex-wrap items-end gap-3 rounded-lg border p-3">
                  <span className="pb-2 text-sm font-semibold">Slot {i + 1}</span>
                  <Field label="Start" htmlFor={`slot-${i}-start`}><Input id={`slot-${i}-start`} type="time" value={s.start} onChange={(ev) => setSlot(i, { start: ev.target.value })} /></Field>
                  <Field label={endsNextDay(s.start, s.end) ? "End (next day)" : "End"} htmlFor={`slot-${i}-end`}><Input id={`slot-${i}-end`} type="time" value={s.end} onChange={(ev) => setSlot(i, { end: ev.target.value })} /></Field>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input type="checkbox" checked={s.capacity === null} onChange={(ev) => setSlot(i, { capacity: ev.target.checked ? null : 100 })} data-testid={`slot-${i}-nolimit`} />
                    No seat limit
                  </label>
                  {s.capacity !== null && <Field label="Seats" htmlFor={`slot-${i}-cap`}><Input id={`slot-${i}-cap`} type="number" min={1} className="w-28" value={s.capacity} onChange={(ev) => setSlot(i, { capacity: Number(ev.target.value) })} /></Field>}
                  <Button type="button" size="sm" variant="ghost" aria-label={`Remove slot ${i + 1}`} disabled={f.slots.length <= 1} onClick={() => setF((p) => ({ ...p, slots: p.slots.filter((_, j) => j !== i) }))}><Trash2 /></Button>
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Warnings before termination" htmlFor="cet-warnings" hint="No screen freeze. After the last warning, the next confirmed violation ends the examination."><Input id="cet-warnings" type="number" min={1} max={50} value={f.warningsAllowed} onChange={(ev) => setF((p) => ({ ...p, warningsAllowed: Number(ev.target.value) }))} /></Field>
            <label className="flex items-start gap-2 pt-6 text-sm"><input type="checkbox" className="mt-1" checked={f.requireDocuments} onChange={(ev) => setF((p) => ({ ...p, requireDocuments: ev.target.checked }))} /> <span>Students must upload a photograph and their Aadhaar card (masked copy) before starting</span></label>
            <Field label="Result page notice" htmlFor="cet-notice" hint="Shown above the score (informational only)."><Input id="cet-notice" maxLength={300} value={f.resultNotice} onChange={(ev) => setF((p) => ({ ...p, resultNotice: ev.target.value }))} /></Field>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3 text-sm" data-testid="slot-preview">
            <p className="mb-1 font-semibold">Preview: {preview.length} day(s) × {f.slots.length} slot(s) = {preview.length * f.slots.length} slot-wise papers</p>
            <p className="text-muted-foreground">{preview.slice(0, 7).map((d) => dateLabel(d)).join(", ")}{preview.length > 7 ? " …" : ""} · {f.slots.map((s) => slotLabel(s)).join(", ")}</p>
          </div>
        </fieldset>
        {issues.length > 0 && !locked && (
          <Alert variant="warning" title="Fix these before generating" data-testid="setup-issues">
            <ul className="list-disc pl-5">{issues.map((i) => <li key={i}>{i}</li>)}</ul>
          </Alert>
        )}
        {err && <Alert variant="danger" title="Could not continue" data-testid="setup-error">{err}</Alert>}
        {needsApproval && !locked && (
          <label className="flex items-start gap-2 rounded-lg border border-warning/60 bg-warning-soft/50 p-3 text-sm" data-testid="approve-reuse">
            <input type="checkbox" checked={allowReuse} onChange={(ev) => setAllowReuse(ev.target.checked)} className="mt-1" />
            <span>I approve controlled reuse: slots that cannot get unused questions may repeat questions from earlier slots. The overlap is shown for each slot.</span>
          </label>
        )}
        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void save()} loading={busy === "save"} disabled={!!busy || issues.length > 0}>Save setup</Button>
            <Button onClick={() => void generate()} loading={busy === "generate"} disabled={!!busy || issues.length > 0 || (data?.base.totalQuestions ?? 0) < 1} data-testid="generate-slot-papers"><Sparkles /> Generate slot-wise papers</Button>
            <Button onClick={() => void publish()} loading={busy === "publish"} disabled={!!busy || !generated} data-testid="publish-entrance"><Rocket /> Publish entrance examination</Button>
          </div>
        )}
        {e?.generationReport && (
          <p className="text-sm text-muted-foreground" data-testid="generation-report">
            Generated {e.generationReport.generated ?? 0} of {e.generationReport.slots ?? 0} papers · {e.generationReport.uniqueQuestions ?? 0} different questions used{e.generationReport.reuseApproved ? " · controlled reuse approved" : ""}{e.generationReport.skippedStarted ? ` · ${e.generationReport.skippedStarted} slot(s) skipped because they had already started` : ""}.
          </p>
        )}
        {e && e.slotRecords.length > 0 && <SlotTable slots={e.slotRecords} />}
      </CardContent>
    </Card>
  );
}

type SlotStudent = { id: string; applicationNumber: string; fullName: string; email: string; mobile: string; course: string; branch: string; payment: string; loginId: string | null; examStatus: string; warnings: number; startedAt: string | null; submittedAt: string | null };

/** Slot-wise papers as cards. Clicking a card opens the students booked in that slot. */
export function SlotTable({ slots }: { slots: SlotRecord[] }) {
  const [open, setOpen] = useState<SlotRecord | null>(null);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="slot-table">
        {slots.map((s) => (
          <div
            key={s.id}
            role="button"
            tabIndex={0}
            data-testid="slot-card"
            onClick={() => setOpen(s)}
            onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); setOpen(s); } }}
            className="cursor-pointer space-y-3 rounded-xl border bg-card p-4 transition hover:border-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{s.label}</p>
                <p className="text-sm text-muted-foreground">{s.dateLabel}</p>
              </div>
              <Badge variant={s.paperStatus === "Published" ? "success" : s.paperStatus === "Generated" ? "info" : "warning"}>{s.paperStatus}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <SlotFact label="Questions" value={s.questions} />
              <SlotFact label="Shared with earlier" value={s.overlap ? `${s.overlap.sharedWithEarlierSlots}${s.overlap.reused ? " (reuse)" : ""}` : "—"} />
              <SlotFact label="Seats booked / held" value={`${s.confirmed} / ${s.reserved} of ${s.capacity ?? "No limit"}`} />
              <SlotFact label="Attempting / submitted" value={`${s.attempts.inProgress} / ${s.attempts.submitted}`} />
            </div>
            {s.examId && (
              <div className="grid grid-cols-3 gap-2 border-t pt-3" onClick={(ev) => ev.stopPropagation()}>
                <Button asChild size="sm" variant="outline"><Link href={`/admin/exams/${s.examId}`}><Eye /> View</Link></Button>
                <Button asChild size="sm" variant="outline"><Link href={`/admin/exams/${s.examId}/monitor`}><Radio /> Monitor</Link></Button>
                <Button asChild size="sm" variant="outline"><Link href={`/admin/exams/${s.examId}/results`}><Trophy /> Results</Link></Button>
              </div>
            )}
            <Button size="sm" className="w-full" onClick={(ev) => { ev.stopPropagation(); setOpen(s); }}><Users /> View students</Button>
          </div>
        ))}
      </div>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>{open ? `${open.dateLabel} · ${open.label}` : ""}</DialogTitle></DialogHeader>
          {open && <SlotStudents slotId={open.id} />}
          <DialogFooter><Button onClick={() => setOpen(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SlotFact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-muted/50 p-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function SlotStudents({ slotId }: { slotId: string }) {
  const { data, error, loading } = useApi<{ registrations: SlotStudent[] }>(`/api/admin/cet/registrations?slotId=${slotId}`);
  if (loading) return <p className="text-sm text-muted-foreground">Loading students…</p>;
  if (error) return <Alert variant="danger">{error.message}</Alert>;
  const rows = data?.registrations ?? [];
  if (!rows.length) return <Alert variant="info">No student has booked this slot yet.</Alert>;
  return (
    <div className="max-h-[60vh] space-y-2 overflow-y-auto" data-testid="slot-students">
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{r.fullName} <span className="font-normal text-muted-foreground">· {r.applicationNumber}</span></p>
            <Badge variant={r.payment === "successful" ? "success" : "warning"}>{r.payment === "successful" ? "Paid" : "Payment pending"}</Badge>
          </div>
          <p className="mt-1 text-muted-foreground">{r.email} · {r.mobile}</p>
          <p className="text-muted-foreground">{r.course}{r.branch ? ` · ${r.branch}` : ""}{r.loginId ? ` · Login ID ${r.loginId}` : ""}</p>
          <p className="text-muted-foreground">Examination: {r.examStatus}{r.warnings ? ` · ${r.warnings} warning(s)` : ""}</p>
        </div>
      ))}
    </div>
  );
}