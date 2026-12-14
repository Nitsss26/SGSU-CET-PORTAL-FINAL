"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, CalendarClock, Download, Eye, GraduationCap, Mail, Pencil, Percent, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, qs, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { CATEGORY_LABEL, dateLabel } from "@/lib/cet";
import { formatInZone } from "@/lib/timezone";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SlotTable, type CourseRow, type EntranceData } from "./entrance-setup";

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** Permanently deletes an entrance examination (for test examinations). The admin types DELETE to confirm. */
function DeleteEntrance({ id, title, onDeleted, compact }: { id: string; title: string; onDeleted: () => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    try {
      const r = await api<{ registrations: number; removedStudents: number }>(`/api/admin/cet/entrance/${id}`, { method: "DELETE" });
      toast.success(`"${title}" deleted with ${r.registrations} registration(s).`);
      setOpen(false);
      onDeleted();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button size="sm" variant="outline" className="text-danger hover:text-danger" onClick={() => { setText(""); setOpen(true); }} data-testid="delete-entrance" aria-label={`Delete ${title}`}>
        <Trash2 />{compact ? null : " Delete examination"}
      </Button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete &quot;{title}&quot;?</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <Alert variant="danger" title="This cannot be undone">
              All slot papers, registrations, payments, emails, attempts and results of this examination are deleted permanently. Student accounts made only for this examination are removed too.
            </Alert>
            <Field label='Type DELETE to confirm' htmlFor="del-confirm">
              <Input id="del-confirm" value={text} onChange={(ev) => setText(ev.target.value)} autoComplete="off" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="destructive" disabled={text.trim() !== "DELETE"} loading={busy} onClick={() => void remove()} data-testid="confirm-delete-entrance">
              <Trash2 /> Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Admin → Entrance Examinations → All Entrance Examinations (totals and charts are on the main Dashboard). */
export function CetDashboard() {
  const { data, error, loading, reload } = useApi<{ entrances: EntranceData[] }>("/api/admin/cet/entrance");
  if (loading) return <Skeleton className="h-64" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  const list = data?.entrances ?? [];
  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button asChild><Link href="/admin/exams/new"><Plus /> Create Entrance Examination</Link></Button>
      </div>
      {!list.length ? (
        <Card><EmptyState icon={GraduationCap} title="No entrance examinations yet" description="Create Examination → Entrance Examination, then add courses, dates and slots on its page." /></Card>
      ) : (
        <Card>
          <Table data-testid="entrance-list">
            <THead>
              <TR>
                <TH>Examination</TH>
                <TH>Category</TH>
                <TH>Courses</TH>
                <TH>Dates</TH>
                <TH className="text-right">Slots</TH>
                <TH className="text-right">Registered</TH>
                <TH>Status</TH>
                <TH><span className="sr-only">Actions</span></TH>
              </TR>
            </THead>
            <TBody>
              {list.map((e) => (
                <TR key={e.id}>
                  <TD><Link className="font-medium text-primary hover:underline" href={`/admin/entrance/${e.id}`}>{e.title}</Link></TD>
                  <TD>{CATEGORY_LABEL[e.category]}</TD>
                  <TD className="max-w-60 truncate">{e.courses.join(", ")}</TD>
                  <TD>{e.dateMode === "specific" && e.examDates?.length ? e.examDates.map((d) => dateLabel(d)).join(", ") : `${dateLabel(e.startDate)} – ${dateLabel(e.endDate)}`}</TD>
                  <TD className="text-right">{e.slotRecords.length}</TD>
                  <TD className="text-right">{e.slotRecords.reduce((a, s) => a + s.registrations.confirmed, 0)}</TD>
                  <TD><Badge variant={e.status === "published" ? "success" : "warning"}>{e.status === "published" ? "Published" : "Draft"}</Badge></TD>
                  <TD><DeleteEntrance id={e.id} title={e.title} compact onDeleted={() => void reload(true)} /></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

export function EntranceDetail({ id }: { id: string }) {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<{ entrance: EntranceData }>(`/api/admin/cet/entrance/${id}`, { pollMs: 30_000 });
  if (loading) return <Skeleton className="h-64" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  const e = data!.entrance;
  const s = e.slotRecords;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Slots" value={s.length} />
        <Stat label="Confirmed" value={s.reduce((a, x) => a + x.registrations.confirmed, 0)} />
        <Stat label="Payment pending" value={s.reduce((a, x) => a + x.registrations.pending, 0)} />
        <Stat label="Attempting now" value={s.reduce((a, x) => a + x.attempts.inProgress, 0)} />
        <Stat label="Submitted" value={s.reduce((a, x) => a + x.attempts.submitted, 0)} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{e.title}</CardTitle>
          <CardDescription>
            {CATEGORY_LABEL[e.category]} · {e.courses.join(", ")} · {e.dateMode === "specific" && e.examDates?.length ? e.examDates.map((d) => dateLabel(d)).join(", ") : `${dateLabel(e.startDate)} – ${dateLabel(e.endDate)}`} · Registration {formatInZone(e.registrationStart)} – {formatInZone(e.registrationEnd)} IST · Fee ₹{e.fee} · {e.warningsAllowed} warnings (no freeze)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><Link href={`/admin/exams/${e.baseExamId}`}><Pencil /> Setup &amp; blueprint</Link></Button>
            <Button asChild variant="outline" size="sm"><Link href={`/admin/entrance/registrations?entranceExamId=${e.id}`}>Student registrations</Link></Button>
            <Button asChild variant="outline" size="sm"><a href="#ranking">Ranking</a></Button>
            {e.status === "published" && <Button asChild variant="outline" size="sm"><Link href="/cet/register" target="_blank">Open registration page</Link></Button>}
            <span className="ml-auto"><DeleteEntrance id={e.id} title={e.title} onDeleted={() => router.replace("/admin/entrance")} /></span>
          </div>
          {s.length ? <SlotTable slots={s} /> : <Alert variant="info">Slot-wise papers have not been generated yet. Open the setup to generate them.</Alert>}
        </CardContent>
      </Card>
      {s.length > 0 && <EntranceRanking id={id} />}
    </div>
  );
}

type RegRow = {
  id: string; applicationNumber: string; fullName: string; email: string; mobile: string; qualification: string; qualificationLabel: string; course: string; branch: string; category: string; examination: string;
  bookingStatus: string; discountPercent: number; fee: { originalAmount: number; discountPercent: number; discountAmount: number; finalAmount: number } | null; paidAmount: number | null; paymentRef: string | null; paidAt: string | null; courseChanges: number; createdAt: string;
  date: string; slot: string; registrationStatus: string; payment: string; account: string; loginId: string | null; credentialsEmail: string; firstLoginAt: string | null; passwordChanged: boolean;
  examStatus: string; startedAt: string | null; submittedAt: string | null; warnings: number; admitCard: boolean; reschedules: number;
  emails: { type: string; status: string; subject: string; at: string; failureReason: string | null }[];
  livePhoto: { id: string; status: string } | null; aadhaar: { id: string; status: string } | null;
};

const EXAM_TONE: Record<string, "success" | "warning" | "danger" | "info" | "default"> = { submitted: "success", auto_submitted: "warning", terminated: "danger", in_progress: "info", scheduled: "default", pending: "warning", slot_pending: "warning", not_booked: "default" };

/** Move a confirmed student to a later slot (e.g. after a technical problem). */
function RescheduleDialog({ reg, onClose, onDone }: { reg: RegRow; onClose: () => void; onDone: () => void }) {
  const { data, error, loading } = useApi<{ slots: { id: string; dateLabel: string; label: string; available: number | null; ready: boolean }[] }>(`/api/admin/cet/registrations/${reg.id}/reschedule`);
  const [slotId, setSlotId] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const slots = data?.slots ?? [];
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ slot: string; emailStatus: string; failureReason: string | null }>(`/api/admin/cet/registrations/${reg.id}/reschedule`, { method: "POST", json: { slotId, reason } });
      if (r.emailStatus === "sent") toast.success(`${reg.fullName} moved to ${r.slot}. Email sent.`);
      else toast.error(`Moved to ${r.slot}, but the email failed: ${r.failureReason ?? "unknown error"}`);
      onDone();
      onClose();
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Reschedule {reg.fullName}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">Current slot: <span className="font-medium text-foreground">{reg.date ? dateLabel(reg.date) : "—"} · {reg.slot}</span> · Exam status: {reg.examStatus.replace(/_/g, " ")}</p>
          {loading ? <Skeleton className="h-10" /> : error ? <Alert variant="danger">{error.message}</Alert> : !slots.length ? (
            <Alert variant="warning">No later slot is available. Add a slot (or a date) in the entrance setup and publish its paper first.</Alert>
          ) : (
            <Field label="New slot" htmlFor="rs-slot">
              <Select id="rs-slot" value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                <option value="">Choose a later slot</option>
                {slots.map((s) => (
                  <option key={s.id} value={s.id} disabled={!s.ready}>
                    {s.dateLabel} · {s.label} · {s.available == null ? "No seat limit" : `${s.available} seat(s) free`}{s.ready ? "" : " (not available)"}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Reason (optional)" htmlFor="rs-reason"><Input id="rs-reason" value={reason} maxLength={300} placeholder="e.g. Camera stopped working" onChange={(e) => setReason(e.target.value)} /></Field>
          <Alert variant="info">The student gets the new slot&apos;s question paper and a new examination link by email (password unchanged). The earlier attempt and score are kept on record but no longer count in the ranking.</Alert>
          {err && <Alert variant="danger">{err}</Alert>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button disabled={!slotId} loading={busy} onClick={() => void save()} data-testid="confirm-reschedule"><CalendarClock /> Reschedule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


/** Admin → Entrance Examinations → Student Registrations (registration, payment, Login ID, emails, exam entry). */
/**
 * Admin → Entrance Examinations → Registered Students (view="registered": signed up, payment pending) or
 * Payment Successful Students (view="paid", with an exception section for paid-but-slot-pending records).
 */
export function CetRegistrations({ initialEntrance, initialSearch, view = "all" }: { initialEntrance?: string; initialSearch?: string; view?: "registered" | "paid" | "all" }) {
  const [f, setF] = useState({ entranceExamId: initialEntrance ?? "", category: "", courseId: "", date: "", credentials: "", search: initialSearch ?? "" });
  const courses = useApi<{ courses: CourseRow[] }>("/api/admin/cet/courses");
  const params = { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), ...(view !== "all" ? { view } : {}) };
  const { data, error, loading, reload } = useApi<{ registrations: RegRow[] }>(`/api/admin/cet/registrations${qs(params)}`);
  const [detail, setDetail] = useState<RegRow | null>(null);
  const [move, setMove] = useState<RegRow | null>(null);
  const [discount, setDiscount] = useState<RegRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const rows = data?.registrations ?? [];
  const exceptions = view === "paid" ? rows.filter((r) => r.registrationStatus === "paid_slot_pending") : [];
  const main = view === "paid" ? rows.filter((r) => r.registrationStatus !== "paid_slot_pending") : rows;

  async function post(r: RegRow, path: "resend" | "reminder", ok: string) {
    setBusy(`${path}:${r.id}`);
    try {
      const res = await api<{ emailStatus: string; failureReason?: string | null }>(`/api/admin/cet/registrations/${r.id}/${path}`, { method: "POST" });
      if (res.emailStatus === "sent") toast.success(ok);
      else toast.error(`Done, but the email failed: ${res.failureReason ?? "unknown error"}`);
      await reload(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }
  const set = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: ev.target.value }));
  const actions = (r: RegRow) => (
    <>
      <Button size="xs" variant="outline" onClick={() => setDetail(r)} data-testid="view-details"><Eye /> View details</Button>
      {r.payment !== "successful" && (
        <>
          <Button size="xs" variant="outline" onClick={() => setDiscount(r)} data-testid="assign-discount"><Percent /> Discount</Button>
          <Button size="xs" variant="outline" loading={busy === `reminder:${r.id}`} onClick={() => void post(r, "reminder", `Payment reminder emailed to ${r.email}.`)} data-testid="payment-reminder"><BellRing /> Reminder</Button>
        </>
      )}
      {(r.registrationStatus === "confirmed" || r.registrationStatus === "paid_slot_pending") && (
        <Button size="xs" variant="outline" onClick={() => setMove(r)} data-testid="reschedule"><CalendarClock /> {r.registrationStatus === "paid_slot_pending" ? "Confirm slot" : "Reschedule"}</Button>
      )}
      {r.loginId && <Button size="xs" variant="outline" loading={busy === `resend:${r.id}`} onClick={() => void post(r, "resend", `New credentials emailed to ${r.email}.`)} data-testid="resend-credentials"><Mail /> Resend credentials</Button>}
    </>
  );
  const statusBadges = (r: RegRow) => (
    <span className="flex flex-col items-start gap-1">
      <Badge variant={r.payment === "successful" ? "success" : r.payment === "pending" ? "warning" : "danger"}>{r.payment === "successful" ? `Paid ₹${r.paidAmount ?? r.fee?.finalAmount ?? ""}` : r.payment === "pending" ? "Payment pending" : `Payment ${r.payment}`}</Badge>
      <Badge variant={r.registrationStatus === "confirmed" ? "success" : r.registrationStatus === "paid_slot_pending" ? "warning" : "default"}>{r.bookingStatus}</Badge>
      {view === "paid" && <Badge variant={EXAM_TONE[r.examStatus] ?? "default"}>{r.examStatus.replace(/_/g, " ")}</Badge>}
      {view !== "paid" && <Badge variant={r.credentialsEmail === "sent" ? "success" : r.credentialsEmail === "not_sent" ? "default" : "danger"}>Credentials {r.credentialsEmail === "sent" ? "sent" : r.credentialsEmail === "not_sent" ? "not sent" : "failed"}</Badge>}
      {r.discountPercent > 0 && r.payment !== "successful" && <Badge variant="info">{r.discountPercent}% discount</Badge>}
    </span>
  );
  const table = (list: RegRow[], testid: string) => (
    <>
      {/* Desktop: compact table (no horizontal scrolling). */}
      <div className="max-md:hidden">
        <Table data-testid={testid} className="table-fixed" scrollClassName="max-h-[75vh] overflow-x-hidden">
          <THead className="sticky top-0 z-10">
            <TR>
              <TH className="w-[22%]">Student</TH>
              <TH className="w-[18%]">Qualification / Course</TH>
              <TH className="w-[17%]">{view === "registered" ? "Registered / Login" : "Examination / Slot"}</TH>
              <TH className="w-[11%]">{view === "registered" ? "Fee" : "Fee / Paid"}</TH>
              <TH className="w-[15%]">Status</TH>
              <TH className="w-[17%]">Actions</TH>
            </TR>
          </THead>
          <TBody>
            {list.map((r) => (
              <TR key={r.id}>
                <TD className="whitespace-normal break-words">
                  <div className="flex items-start gap-2">
                    {r.livePhoto ? (
                      <a href={`/api/documents/${r.livePhoto.id}`} target="_blank" rel="noreferrer" className="shrink-0" title="Live photograph">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/api/documents/${r.livePhoto.id}`} alt={`${r.fullName} live photograph`} loading="lazy" className="size-10 rounded-full border object-cover" />
                      </a>
                    ) : (
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground" title="No live photograph yet">{r.fullName.slice(0, 1)}</span>
                    )}
                    <div className="min-w-0">
                      <span className="font-medium">{r.fullName}</span>
                      <span className="block text-xs text-muted-foreground">{r.applicationNumber}</span>
                      <span className="block break-all text-xs text-muted-foreground">{r.email} · {r.mobile}</span>
                      {r.aadhaar ? (
                        <a href={`/api/documents/${r.aadhaar.id}`} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary underline dark:text-primary-soft-foreground">Aadhaar · {r.aadhaar.status === "verified" ? "Verified" : r.aadhaar.status === "uploaded" ? "Not verified" : "Re-upload"}</a>
                      ) : (
                        view !== "registered" && <span className="block text-xs text-muted-foreground">Aadhaar not uploaded</span>
                      )}
                    </div>
                  </div>
                </TD>
                <TD className="whitespace-normal">
                  <span className="block text-xs text-muted-foreground">{r.qualificationLabel}</span>
                  {r.course}<span className="block text-xs text-muted-foreground">{r.branch ? `${r.branch} · ` : ""}{r.category}</span>
                  {r.courseChanges > 0 && <Badge variant="outline" className="mt-1">Course changed ×{r.courseChanges}</Badge>}
                </TD>
                <TD className="whitespace-normal">
                  {view === "registered" ? (
                    <>
                      {formatInZone(r.createdAt)}
                      <span className="block break-all font-mono text-xs">{r.loginId ?? "—"}</span>
                    </>
                  ) : (
                    <>
                      {r.examination || "—"}
                      <span className="block text-xs text-muted-foreground">{r.date ? `${dateLabel(r.date)} · ${r.slot}` : "No slot yet"}</span>
                      <span className="block break-all font-mono text-xs">{r.loginId ?? "—"}</span>
                      {r.reschedules > 0 && <Badge variant="info" className="mt-1">Rescheduled</Badge>}
                    </>
                  )}
                </TD>
                <TD className="whitespace-normal text-sm">
                  {r.fee ? (
                    <>
                      {r.fee.discountPercent ? <span className="block text-xs text-muted-foreground line-through">₹{r.fee.originalAmount}</span> : null}
                      <span className="font-semibold">₹{r.fee.finalAmount}</span>
                      {r.fee.discountPercent ? <span className="block text-xs text-muted-foreground">−{r.fee.discountPercent}% (₹{r.fee.discountAmount})</span> : null}
                      {r.paymentRef && <span className="block break-all font-mono text-[11px] text-muted-foreground">{r.paymentRef}</span>}
                    </>
                  ) : r.discountPercent ? `${r.discountPercent}% discount` : "—"}
                </TD>
                <TD className="whitespace-normal">{statusBadges(r)}</TD>
                <TD><span className="flex flex-col gap-1.5 [&>button]:w-full [&>button]:justify-start [&>button]:whitespace-nowrap">{actions(r)}</span></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      {/* Mobile: record cards. */}
      <div className="space-y-3 p-3 md:hidden" data-testid={`${testid}-cards`}>
        {list.map((r) => (
          <div key={r.id} className="space-y-2 rounded-lg border p-3 text-sm">
            <div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{r.fullName}</p><p className="text-xs text-muted-foreground">{r.applicationNumber} · {r.loginId ?? "—"}</p></div>{statusBadges(r)}</div>
            <p className="break-all text-xs text-muted-foreground">{r.email} · {r.mobile}</p>
            <p>{r.course}{r.branch ? ` · ${r.branch}` : ""} <span className="text-muted-foreground">({r.category})</span></p>
            {r.date && <p className="text-muted-foreground">{dateLabel(r.date)} · {r.slot}</p>}
            <div className="flex flex-wrap gap-1.5">{actions(r)}</div>
          </div>
        ))}
      </div>
    </>
  );
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Search" htmlFor="reg-search">
            <div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><Input id="reg-search" className="pl-8" placeholder="Name, email, app no., Login ID" value={f.search} onChange={set("search")} /></div>
          </Field>
          <Field label="Exam category" htmlFor="reg-cat">
            <Select id="reg-cat" value={f.category} onChange={set("category")}><option value="">All</option><option value="technical">Technical</option><option value="non_technical">Non-Technical</option></Select>
          </Field>
          <Field label="Course" htmlFor="reg-course">
            <Select id="reg-course" value={f.courseId} onChange={set("courseId")}><option value="">All courses</option>{(courses.data?.courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
          {view !== "registered" && <Field label="Examination date" htmlFor="reg-date"><Input id="reg-date" type="date" value={f.date} onChange={set("date")} /></Field>}
          <Field label="Credentials email" htmlFor="reg-cred">
            <Select id="reg-cred" value={f.credentials} onChange={set("credentials")}><option value="">All</option><option value="sent">Sent</option><option value="not_sent">Not sent / failed</option></Select>
          </Field>
        </CardContent>
      </Card>
      {exceptions.length > 0 && (
        <Card className="border-warning/50" data-testid="slot-pending-exceptions">
          <CardHeader><CardTitle className="text-warning">Payment Successful – Slot Confirmation Pending ({exceptions.length})</CardTitle><CardDescription>These students paid but their slot could not be confirmed. Use “Confirm slot” to give them a slot – the payment is kept.</CardDescription></CardHeader>
          {table(exceptions, "exceptions-table")}
        </Card>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{main.length} {view === "registered" ? "registered student(s) – payment pending" : view === "paid" ? "student(s) – payment successful, slot confirmed" : "registration(s)"}</p>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm"><a href={`/api/admin/cet/registrations${qs({ ...params, format: "csv" })}`}><Download /> CSV</a></Button>
          <Button asChild variant="outline" size="sm"><a href={`/api/admin/cet/registrations${qs({ ...params, format: "xlsx" })}`}><Download /> Excel</a></Button>
        </div>
      </div>
      <Card>
        {loading ? (
          <Skeleton className="h-40" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => reload()} />
        ) : !main.length ? (
          <EmptyState title={view === "paid" ? "No paid students yet" : "No registrations"} description={view === "paid" ? "Students appear here after a successful payment." : "Registrations appear here as soon as students register on the CET registration page."} />
        ) : (
          table(main, "registrations-table")
        )}
      </Card>
      {move && <RescheduleDialog reg={move} onClose={() => setMove(null)} onDone={() => void reload(true)} />}
      {discount && <DiscountDialog reg={discount} onClose={() => setDiscount(null)} onDone={() => void reload(true)} />}
      {detail && <StudentDetails id={detail.id} title={`${detail.fullName} · ${detail.applicationNumber}`} onClose={() => setDetail(null)} />}
    </div>
  );
}

function DiscountDialog({ reg, onClose, onDone }: { reg: RegRow; onClose: () => void; onDone: () => void }) {
  const [percent, setPercent] = useState(String(reg.discountPercent || ""));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fee = reg.fee?.originalAmount ?? null;
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/admin/cet/registrations/${reg.id}/discount`, { method: "POST", json: { percent: Number(percent) || 0, reason } });
      toast.success(`Discount saved for ${reg.fullName}.`);
      onDone();
      onClose();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Assign discount · {reg.fullName}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label="Discount (%)" htmlFor="disc-pct" hint={fee !== null ? `Fee ₹${fee} → ₹${Math.max(0, fee - Math.round((fee * (Number(percent) || 0)) / 100))}` : "Applied to the examination fee when the student pays."}>
            <Input id="disc-pct" type="number" min={0} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} />
          </Field>
          <Field label="Reason (internal)" htmlFor="disc-reason"><Input id="disc-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Merit scholarship" /></Field>
          {err && <Alert variant="danger">{err}</Alert>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => void save()} loading={busy} data-testid="save-discount">Save discount</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface Details {
  id: string; applicationNumber: string; status: string;
  personal: Record<string, string>;
  academic: Record<string, string>;
  courseChanges: { from: string; fromCategory: string; to: string; toCategory: string; by: string; at: string }[];
  payment: { status: string; discountPercent: number; discountReason: string; fee: { originalAmount: number; discountPercent: number; discountAmount: number; finalAmount: number } | null; reference: string | null; provider: string | null; test: boolean | null; paidAt: string | null; history: { status: string; amount: number; provider: string; reference: string; at: string }[] };
  examination: { examination: string; category: string; date: string; slot: string; bookingStatus: string; linkStatus: string; admitCard: boolean; reschedules: number };
  login: { loginId: string | null; account: string; credentialsIssuedAt: string | null; credentialsEmail: string; lastLoginAt: string | null };
  documents: { id: string; kind: string; documentType: string; status: string; remarks: string; uploadedAt: string; reviewedAt: string | null; mimeType: string; size: number }[];
  activity: { status: string; startedAt: string; submittedAt: string | null; warnings: number; reason: string | null; result: { score: number; max: number; percentage: number } | null } | null;
  emails: { type: string; status: string; subject: string; at: string }[];
}
function Section({ t, rows }: { t: string; rows: [string, React.ReactNode][] }) {
  return (
    <section className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-primary-soft-foreground">{t}</p>
      <dl className="grid gap-x-4 sm:grid-cols-2">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b py-1 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="break-words text-right font-medium">{v || "—"}</dd></div>)}
      </dl>
    </section>
  );
}

const DOC_LABEL: Record<string, string> = { uploaded: "Uploaded – not verified", verified: "Verified", rejected: "Rejected", reupload_requested: "Re-upload requested" };

/** Complete student details (sections A–H) with identity-document review. Never shows a password. */
export function StudentDetails({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const { data, error, loading, reload } = useApi<{ details: Details }>(`/api/admin/cet/registrations/${id}`);
  const [busy, setBusy] = useState<string | null>(null);
  const d = data?.details;
  async function review(docId: string, action: "verify" | "reject" | "reupload") {
    let remarks = "";
    if (action !== "verify") {
      remarks = window.prompt(action === "reject" ? "Reason for rejecting (sent to the student):" : "What should the student fix? (sent to the student)") ?? "";
      if (!remarks.trim()) return;
    }
    setBusy(docId + action);
    try {
      await api(`/api/admin/cet/documents/${docId}/review`, { method: "POST", json: { action, remarks } });
      toast.success(action === "verify" ? "Document verified." : "The student was asked to upload again.");
      await reload(true);
    } catch (x) {
      toast.error((x as ApiError).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="max-h-[70vh] space-y-5 overflow-y-auto px-1 text-sm" data-testid="student-details">
          {loading ? <Skeleton className="h-60" /> : error ? <Alert variant="danger">{error.message}</Alert> : d && (
            <>
              <Section t="A. Personal details" rows={[["Full name", d.personal.fullName], ["Father's name", d.personal.fatherName], ["Mother's name", d.personal.motherName], ["Date of birth", d.personal.dateOfBirth], ["Email", d.personal.email], ["Mobile", d.personal.mobile], ["Address", d.personal.address]]} />
              <Section t="B. Academic details" rows={[["Qualification", d.academic.qualification], ["School / college", d.academic.schoolName || d.academic.collegeName], ["Board", d.academic.board], ["Stream", d.academic.stream], [d.academic.qualification?.startsWith("12th Appearing") ? "Appearing year" : "Passing year", d.academic.passingYear], ["Percentage", d.academic.percentage], ["Preferred course", d.academic.course], ["Preferred branch", d.academic.branch], ["Category", d.academic.category]]} />
              <section className="space-y-1" data-testid="course-history">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-primary-soft-foreground">C. Course change history</p>
                {d.courseChanges.length ? (
                  <ul className="space-y-1">{d.courseChanges.map((c, i) => <li key={i} className="rounded border px-2 py-1"><span className="font-medium">Preferred Course Updated:</span> {c.from} ({c.fromCategory}) → {c.to} ({c.toCategory}) · by {c.by} · {formatInZone(c.at)}</li>)}</ul>
                ) : <p className="text-muted-foreground">No changes.</p>}
              </section>
              <Section t="D. Payment details" rows={[["Original fee", d.payment.fee ? `₹${d.payment.fee.originalAmount}` : ""], ["Discount", d.payment.fee?.discountPercent ? `${d.payment.fee.discountPercent}% (₹${d.payment.fee.discountAmount})${d.payment.discountReason ? ` – ${d.payment.discountReason}` : ""}` : "None"], ["Final amount", d.payment.fee ? `₹${d.payment.fee.finalAmount}` : ""], ["Payment status", d.payment.status === "successful" ? "Successful" : d.payment.status], ["Transaction reference", d.payment.reference ? `${d.payment.reference}${d.payment.test ? " (test)" : ""}` : ""], ["Payment date", d.payment.paidAt ? formatInZone(d.payment.paidAt) : ""]]} />
              <Section t="E. Examination details" rows={[["Examination", d.examination.examination], ["Category", d.examination.category], ["Date", d.examination.date], ["Slot", d.examination.slot], ["Booking status", d.examination.bookingStatus], ["Examination link", d.examination.linkStatus], ["Rescheduled", d.examination.reschedules ? `${d.examination.reschedules} time(s)` : "No"]]} />
              <Section t="F. Login details" rows={[["Login ID", d.login.loginId ?? ""], ["Account status", d.login.account], ["Credentials issued", d.login.credentialsIssuedAt ? formatInZone(d.login.credentialsIssuedAt) : ""], ["Credentials email", d.login.credentialsEmail], ["Last login", d.login.lastLoginAt ? formatInZone(d.login.lastLoginAt) : "Never"]]} />
              <section className="space-y-2" data-testid="identity-verification">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-primary-soft-foreground">G. Identity verification</p>
                {!d.documents.length && <p className="text-muted-foreground">No photograph or identity document uploaded yet.</p>}
                {d.documents.map((doc) => (
                  <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2">
                    {doc.kind === "photo" && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/documents/${doc.id}`} alt="Live photograph" className="size-16 rounded border object-cover" />
                    )}
                    <div className="mr-auto">
                      <p className="font-medium">{doc.kind === "photo" ? "Live photograph (camera)" : doc.documentType === "masked_aadhaar" ? "Aadhaar card" : `Identity document · ${doc.documentType.replace(/_/g, " ")}`}</p>
                      <p className="text-xs text-muted-foreground">Uploaded {formatInZone(doc.uploadedAt)} · <Badge variant={doc.status === "verified" ? "success" : doc.status === "uploaded" ? "info" : "danger"}>{DOC_LABEL[doc.status]}</Badge>{doc.remarks ? ` · ${doc.remarks}` : ""}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="xs" variant="outline" asChild><a href={`/api/documents/${doc.id}`} target="_blank" rel="noreferrer" data-testid="view-document"><Eye /> View</a></Button>
                      {doc.status !== "verified" && <Button size="xs" variant="outline" loading={busy === doc.id + "verify"} onClick={() => void review(doc.id, "verify")} data-testid="verify-document">Mark verified</Button>}
                      <Button size="xs" variant="outline" loading={busy === doc.id + "reject"} onClick={() => void review(doc.id, "reject")}>Reject</Button>
                      <Button size="xs" variant="outline" loading={busy === doc.id + "reupload"} onClick={() => void review(doc.id, "reupload")}>Request re-upload</Button>
                    </div>
                  </div>
                ))}
              </section>
              <Section t="H. Examination activity" rows={d.activity ? [["Started", formatInZone(d.activity.startedAt)], ["Warnings", String(d.activity.warnings)], ["Submitted", d.activity.submittedAt ? formatInZone(d.activity.submittedAt) : "—"], ["Status", d.activity.status.replace(/_/g, " ")], ["Result", d.activity.result ? `${d.activity.result.score} / ${d.activity.result.max} (${d.activity.result.percentage.toFixed(1)}%)` : "—"]] : [["Status", "Not attempted yet"]]} />
              <section className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary dark:text-primary-soft-foreground">Email log</p>
                <ul className="space-y-1">{d.emails.map((m, i) => <li key={i} className="flex justify-between gap-2 rounded border px-2 py-1"><span>{m.subject}</span><span className={m.status === "sent" ? "text-success" : "text-danger"}>{m.status}</span></li>)}</ul>
              </section>
              <p className="text-xs text-muted-foreground">Passwords are never stored in readable form or shown. “Resend credentials” emails a new password to the student.</p>
            </>
          )}
        </div>
        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const EMPTY_COURSE = { name: "", code: "", category: "technical" as "technical" | "non_technical", degreeLevel: "UG", branches: "", eligibleQualifications: ["12th_appearing", "12th_passed"] as string[], isActive: true };

/** Admin → Entrance Examinations → Course Management. The category decides the examination track. */
export function CourseManagement() {
  const { data, error, loading, reload } = useApi<{ courses: CourseRow[] }>("/api/admin/cet/courses");
  const [edit, setEdit] = useState<{ id?: string; v: typeof EMPTY_COURSE } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!edit) return;
    setBusy(true);
    setErr(null);
    try {
      const body = { ...edit.v, branches: edit.v.branches.split(/\n|,/).map((b) => b.trim()).filter(Boolean) };
      await api(edit.id ? `/api/admin/cet/courses/${edit.id}` : "/api/admin/cet/courses", { method: edit.id ? "PATCH" : "POST", json: body });
      toast.success("Course saved.");
      setEdit(null);
      await reload(true);
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Skeleton className="h-64" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setEdit({ v: { ...EMPTY_COURSE } })} data-testid="add-course"><Plus /> Add course</Button></div>
      <Card>
        <Table data-testid="course-table">
          <THead><TR><TH>Course</TH><TH>Code</TH><TH>Category</TH><TH>Open to</TH><TH>Branches / specializations</TH><TH>Status</TH><TH /></TR></THead>
          <TBody>
            {(data?.courses ?? []).map((c) => (
              <TR key={c.id}>
                <TD className="font-medium">{c.name}</TD>
                <TD>{c.code}</TD>
                <TD><Badge variant={c.category === "technical" ? "info" : "accent"}>{CATEGORY_LABEL[c.category]}</Badge></TD>
                <TD className="text-xs">{c.eligibleQualifications.map((q) => (q === "12th_appearing" ? "12th Appearing" : q === "12th_passed" ? "12th Passed" : q)).join(", ")}</TD>
                <TD className="max-w-72 text-sm">{c.branches.join(", ") || "—"}</TD>
                <TD>{c.isActive ? <Badge variant="success">Active</Badge> : <Badge>Inactive</Badge>}</TD>
                <TD><Button size="sm" variant="ghost" onClick={() => setEdit({ id: c.id, v: { ...c, branches: c.branches.join("\n") } })}><Pencil /> Edit</Button></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Edit course" : "Add course"}</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3 px-6">
              {err && <Alert variant="danger">{err}</Alert>}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Course name" htmlFor="c-name"><Input id="c-name" value={edit.v.name} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, name: e.target.value } })} /></Field>
                <Field label="Course code" htmlFor="c-code"><Input id="c-code" value={edit.v.code} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, code: e.target.value } })} /></Field>
                <Field label="Examination category" htmlFor="c-cat">
                  <Select id="c-cat" value={edit.v.category} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, category: e.target.value as "technical" | "non_technical" } })}><option value="technical">Technical</option><option value="non_technical">Non-Technical</option></Select>
                </Field>
                <Field label="Degree level" htmlFor="c-level">
                  <Select id="c-level" value={edit.v.degreeLevel} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, degreeLevel: e.target.value } })}><option value="UG">UG</option><option value="PG">PG</option></Select>
                </Field>
              </div>
              <Field label="Branches / specializations (one per line)" htmlFor="c-branches">
                <textarea id="c-branches" rows={4} className="rounded-md border border-input bg-card p-2 text-sm" value={edit.v.branches} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, branches: e.target.value } })} />
              </Field>
              <fieldset className="space-y-1">
                <legend className="text-sm font-medium">Open to</legend>
                {([["12th_appearing", "12th Appearing / Appeared"], ["12th_passed", "12th Passed"]] as const).map(([q, l]) => (
                  <label key={q} className="mr-4 inline-flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={edit.v.eligibleQualifications.includes(q)} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, eligibleQualifications: e.target.checked ? [...new Set([...edit.v.eligibleQualifications, q])] : edit.v.eligibleQualifications.filter((x) => x !== q) } })} /> {l}
                  </label>
                ))}
              </fieldset>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.v.isActive} onChange={(e) => setEdit({ ...edit, v: { ...edit.v, isActive: e.target.checked } })} /> Active</label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={() => void save()} loading={busy}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type RankRow = { overallRank: number; slotRank: number; attemptId: string; name: string; applicationNumber: string; course: string; branch: string; slotId: string; slot: string; score: number; maxScore: number; percentage: number; passed: boolean };

/** Entrance ranking: overall (all slots together) or one slot, with downloads. */
export function EntranceRanking({ id }: { id: string }) {
  const [slotId, setSlotId] = useState("");
  const [search, setSearch] = useState("");
  const q = qs(Object.fromEntries(Object.entries({ slotId, search }).filter(([, v]) => v)));
  const { data, loading } = useApi<{ title: string; slots: { id: string; label: string }[]; rows: RankRow[]; total: number }>(`/api/admin/cet/entrance/${id}/ranking${q}`);
  const rows = data?.rows ?? [];
  const medal = (r: number) => (r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : "");
  return (
    <Card id="ranking" data-testid="entrance-ranking">
      <CardHeader>
        <CardTitle>Ranking</CardTitle>
        <CardDescription>Overall ranking across all slots (same marks in every slot), or the ranking of one slot. Higher score first; on a tie, earlier submission.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="View" htmlFor="rank-slot">
            <Select id="rank-slot" value={slotId} onChange={(e) => setSlotId(e.target.value)} className="min-w-72">
              <option value="">Overall (all slots)</option>
              {(data?.slots ?? []).map((s) => <option key={s.id} value={s.id}>Slot: {s.label}</option>)}
            </Select>
          </Field>
          <Field label="Search" htmlFor="rank-search"><Input id="rank-search" placeholder="Name, email or application no." value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
          <span className="ml-auto flex gap-2">
            <Button asChild variant="outline" size="sm"><a href={`/api/admin/cet/entrance/${id}/ranking${qs({ ...(slotId ? { slotId } : {}), format: "csv" })}`}><Download /> CSV</a></Button>
            <Button asChild variant="outline" size="sm"><a href={`/api/admin/cet/entrance/${id}/ranking${qs({ ...(slotId ? { slotId } : {}), format: "xlsx" })}`}><Download /> Excel</a></Button>
          </span>
        </div>
        {loading && !data ? (
          <Skeleton className="h-40" />
        ) : !rows.length ? (
          <EmptyState title="No results yet" description="Ranks appear as soon as students submit their examination." />
        ) : (
          <Table data-testid="ranking-table" scrollClassName="max-h-[60vh]">
            <THead className="sticky top-0 z-10">
              <TR>
                <TH className="w-24">{slotId ? "Slot rank" : "Overall rank"}</TH>
                <TH className="w-24">{slotId ? "Overall rank" : "Slot rank"}</TH>
                <TH>Student</TH>
                <TH>Course / Branch</TH>
                <TH>Slot</TH>
                <TH className="text-right">Score</TH>
                <TH className="text-right">%</TH>
                <TH>Result</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => {
                const main = slotId ? r.slotRank : r.overallRank;
                return (
                  <TR key={r.attemptId}>
                    <TD className="font-semibold tabular-nums">{medal(main)} {main}</TD>
                    <TD className="tabular-nums text-muted-foreground">{slotId ? r.overallRank : r.slotRank}</TD>
                    <TD><span className="font-medium">{r.name}</span><span className="block text-xs text-muted-foreground">{r.applicationNumber}</span></TD>
                    <TD>{r.course}{r.branch ? ` · ${r.branch}` : ""}</TD>
                    <TD className="whitespace-nowrap text-sm">{r.slot}</TD>
                    <TD className="text-right tabular-nums">{r.score} / {r.maxScore}</TD>
                    <TD className="text-right tabular-nums">{r.percentage}</TD>
                    <TD><Badge variant={r.passed ? "success" : "danger"}>{r.passed ? "Pass" : "Fail"}</Badge></TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}