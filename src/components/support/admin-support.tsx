"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, ClipboardList, Eye, Inbox, Loader, Mail, RefreshCw, Save, Search, ShieldAlert, Ticket } from "lucide-react";
import { toast } from "sonner";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { formatDateTime, cn } from "@/lib/utils";
import { StatCard } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { STATUS_TONE } from "./student-support";

interface Row { id: string; ticketId: string; studentName: string; applicationNumber: string; email: string; examination: string; slot: string; issueLabel: string; kind: string; priority: string; status: string; statusLabel: string; decisionLabel: string | null; createdAt: string }
interface Summary { total: number; open: number; inProgress: number; resolved: number; reviews: number; reattempts: number }

/** Admin → Entrance Examinations → Student Help Desk (tickets + support contact settings). */
export function HelpDesk() {
  const [tab, setTab] = useState<"tickets" | "contact">("tickets");
  return (
    <div className="space-y-5">
      <div className="flex gap-2 border-b" role="tablist" aria-label="Help desk">
        {([["tickets", "Support Requests"], ["contact", "Support Contact Details"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("-mb-px border-b-2 px-4 py-2.5 text-[15px] font-semibold", tab === k ? "border-primary text-primary dark:text-primary-soft-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{l}</button>
        ))}
      </div>
      {tab === "tickets" ? <TicketList /> : <ContactSettings />}
    </div>
  );
}

function TicketList() {
  const [f, setF] = useState({ status: "", kind: "", search: "" });
  const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useApi<{ summary: Summary; tickets: Row[] }>(`/api/admin/support/tickets${q ? `?${q}` : ""}`, { pollMs: 60_000 });
  const s = data?.summary;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total tickets" value={s?.total ?? "—"} icon={Ticket} tone="primary" />
        <StatCard label="Open" value={s?.open ?? "—"} icon={Inbox} tone="warning" />
        <StatCard label="In progress" value={s?.inProgress ?? "—"} icon={Loader} tone="sky" />
        <StatCard label="Resolved" value={s?.resolved ?? "—"} icon={CheckCircle2} tone="success" />
        <StatCard label="Examination reviews" value={s?.reviews ?? "—"} icon={ShieldAlert} tone="rose" />
        <StatCard label="Reattempt requests" value={s?.reattempts ?? "—"} icon={RefreshCw} tone="indigo" />
      </div>
      <Card>
        <CardContent className="grid gap-3 pt-5 md:grid-cols-3">
          <Field label="Search" htmlFor="hd-search">
            <div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><Input id="hd-search" className="pl-8" placeholder="Ticket ID, name, email, application no." value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} /></div>
          </Field>
          <Field label="Status" htmlFor="hd-status">
            <Select id="hd-status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <option value="">All</option><option value="open">Open</option><option value="in_progress">In progress</option><option value="waiting_for_student">Waiting for student</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option>
            </Select>
          </Field>
          <Field label="Type" htmlFor="hd-kind">
            <Select id="hd-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              <option value="">All</option><option value="support">Support</option><option value="review">Examination review</option><option value="reattempt">Reattempt request</option>
            </Select>
          </Field>
        </CardContent>
      </Card>
      <Card>
        {loading ? <Skeleton className="h-40" /> : error ? <ErrorState message={error.message} onRetry={() => reload()} /> : !data?.tickets.length ? (
          <EmptyState icon={Inbox} title="No support requests" description="Requests raised by students from the help assistant appear here." />
        ) : (
          <Table data-testid="support-table" className="table-fixed" scrollClassName="overflow-x-hidden">
            <THead>
              <TR>
                <TH className="w-[16%]">Ticket</TH>
                <TH className="w-[22%]">Student</TH>
                <TH className="w-[20%]">Examination / Slot</TH>
                <TH className="w-[18%]">Issue</TH>
                <TH className="w-[13%]">Status</TH>
                <TH className="w-[11%]"><span className="sr-only">Actions</span></TH>
              </TR>
            </THead>
            <TBody>
              {data.tickets.map((t) => (
                <TR key={t.id}>
                  <TD className="whitespace-normal"><span className="font-mono text-xs">{t.ticketId}</span><span className="block text-xs text-muted-foreground">{formatDateTime(t.createdAt)}</span></TD>
                  <TD className="whitespace-normal"><span className="font-medium">{t.studentName || "—"}</span><span className="block break-all text-xs text-muted-foreground">{t.applicationNumber ? `${t.applicationNumber} · ` : ""}{t.email}</span></TD>
                  <TD className="whitespace-normal">{t.examination || "—"}<span className="block text-xs text-muted-foreground">{t.slot}</span></TD>
                  <TD className="whitespace-normal">{t.issueLabel}<span className="mt-1 flex flex-wrap gap-1">{t.priority === "high" && <Badge variant="danger">High</Badge>}{t.kind !== "support" && <Badge variant="primary">{t.kind === "review" ? "Review" : "Reattempt"}</Badge>}</span></TD>
                  <TD className="whitespace-normal"><Badge variant={STATUS_TONE[t.status] ?? "default"}>{t.statusLabel}</Badge>{t.decisionLabel && <span className="mt-1 block text-xs text-muted-foreground">{t.decisionLabel}</span>}</TD>
                  <TD><Button asChild size="xs" variant="outline"><Link href={`/admin/support/${t.id}`}><Eye /> View</Link></Button></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

interface Detail {
  id: string; ticketId: string; issueLabel: string; kind: string; priority: string; status: string; statusLabel: string; decision: string | null; decisionLabel: string | null; decisionRemarks: string;
  studentName: string; email: string; mobile: string; applicationNumber: string; description: string; createdAt: string;
  registration: { id: string; applicationNumber: string; examination: string; course: string; slot: string; payment: string; paymentRef: string | null; loginId: string | null; status: string; reschedules: number } | null;
  account: { name: string; email: string; loginId: string | null; status: string; lastLoginAt: string | null } | null;
  attempt: { status: string; warnings: number; startedAt: string; submittedAt: string | null; reason: string | null } | null;
  events: { type: string; at: string; warning: number | boolean | null; action: string }[];
  messages: { type: string; from: string; message: string; at: string }[];
}

const DECISIONS: [string, string][] = [
  ["warning_removed", "Warning removed"],
  ["technical_issue_confirmed", "Technical issue confirmed"],
  ["examination_reinstated", "Examination reinstated"],
  ["reattempt_approved", "Reattempt approved"],
  ["reattempt_rejected", "Reattempt rejected"],
  ["more_information_required", "More information required"],
];

/** One support request: student records, warning history, conversation, reply / note / decision. */
export function TicketDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<{ ticket: Detail }>(`/api/admin/support/tickets/${id}`);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState("");
  const [decision, setDecision] = useState("");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  if (loading) return <Skeleton className="h-80" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  const t = data!.ticket;

  async function send() {
    setBusy("reply");
    try {
      const r = await api<{ emailed: boolean }>(`/api/admin/support/tickets/${id}`, { method: "POST", json: { message: reply, internal, ...(status ? { status } : {}) } });
      toast.success(internal ? "Internal note saved." : r.emailed ? "Reply sent and emailed to the student." : "Saved. The email could not be sent.");
      setReply("");
      setStatus("");
      await reload(true);
    } catch (x) {
      toast.error((x as ApiError).message);
    } finally {
      setBusy(null);
    }
  }
  async function decide() {
    setBusy("decision");
    try {
      await api(`/api/admin/support/tickets/${id}/decision`, { method: "POST", json: { decision, remarks } });
      toast.success("Decision recorded and emailed to the student.");
      setDecision("");
      setRemarks("");
      await reload(true);
    } catch (x) {
      toast.error((x as ApiError).message);
    } finally {
      setBusy(null);
    }
  }
  async function resend() {
    if (!t.registration) return;
    setBusy("resend");
    try {
      const r = await api<{ emailStatus: string }>(`/api/admin/cet/registrations/${t.registration.id}/resend`, { method: "POST" });
      toast.success(r.emailStatus === "sent" ? "New credentials emailed to the student." : "New credentials issued, but the email failed.");
    } catch (x) {
      toast.error((x as ApiError).message);
    } finally {
      setBusy(null);
    }
  }
  const rows = (r: [string, React.ReactNode][]) => (
    <dl className="grid grid-cols-[minmax(0,40%)_1fr] gap-x-3 gap-y-1.5 text-sm">{r.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}</dl>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]" data-testid="ticket-detail">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2"><span className="font-mono">{t.ticketId}</span><Badge variant={STATUS_TONE[t.status] ?? "default"}>{t.statusLabel}</Badge>{t.priority === "high" && <Badge variant="danger">High priority</Badge>}</CardTitle>
              <CardDescription>{t.issueLabel} · {formatDateTime(t.createdAt)}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {t.decisionLabel && <Alert variant="info" title={`Decision: ${t.decisionLabel}`}>{t.decisionRemarks || "—"}</Alert>}
            <ul className="space-y-2" data-testid="ticket-messages">
              {t.messages.map((m, i) => (
                <li key={i} className={cn("rounded-lg px-3 py-2 text-sm", m.type === "student" ? "bg-muted" : m.type === "internal" ? "border border-dashed border-warning bg-warning-soft/40" : "bg-primary-soft")}>
                  <span className="block text-xs font-semibold text-muted-foreground">{m.from} · {formatDateTime(m.at)}</span>
                  <span className="whitespace-pre-line">{m.message}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Reply or add a note</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Textarea aria-label="Message" rows={3} maxLength={4000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={internal ? "Internal note (never shown to the student)" : "Reply to the student (emailed). Never ask for or send passwords."} />
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal note</label>
              <Field label="Change status" htmlFor="td-status">
                <Select id="td-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">Keep “{t.statusLabel}”</option><option value="in_progress">In progress</option><option value="waiting_for_student">Waiting for student</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option>
                </Select>
              </Field>
              <Button onClick={() => void send()} loading={busy === "reply"} disabled={!reply.trim() && !status} data-testid="ticket-send"><Mail /> {internal ? "Save note" : "Send"}</Button>
            </div>
          </CardContent>
        </Card>
        {t.kind !== "support" && (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Review decision</CardTitle>
                <CardDescription>Check the warning history and logs first. Student explanations are not verified facts. A reattempt is given by rescheduling the student to a later slot.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <Field label="Decision" htmlFor="td-decision">
                <Select id="td-decision" value={decision} onChange={(e) => setDecision(e.target.value)}><option value="">Choose a decision</option>{DECISIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
              </Field>
              <Field label="Remarks for the student" htmlFor="td-remarks"><Textarea id="td-remarks" rows={2} maxLength={2000} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void decide()} loading={busy === "decision"} disabled={!decision} data-testid="ticket-decide"><Save /> Record decision</Button>
                {t.registration && <Button asChild variant="outline"><Link href={`/admin/entrance/paid?search=${encodeURIComponent(t.registration.applicationNumber)}`}><CalendarClock /> Reschedule (reattempt)</Link></Button>}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Student</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {rows([["Name", t.studentName || "—"], ["Email", t.email || "—"], ["Mobile", t.mobile || "—"], ["Application no.", t.applicationNumber || "—"], ["Account", t.account ? `${t.account.status}${t.account.lastLoginAt ? ` · last login ${formatDateTime(t.account.lastLoginAt)}` : ""}` : "Not linked"], ["Login ID", t.account?.loginId ?? t.registration?.loginId ?? "—"]])}
            {!t.registration && <p className="text-xs text-muted-foreground">Raised without signing in: details are as typed by the requester and are not verified.</p>}
            {t.registration && <Button size="sm" variant="outline" className="w-full" onClick={() => void resend()} loading={busy === "resend"}><Mail /> Resend credentials (new password)</Button>}
          </CardContent>
        </Card>
        {t.registration && (
          <Card>
            <CardHeader><CardTitle>Registration & payment</CardTitle></CardHeader>
            <CardContent>
              {rows([["Examination", t.registration.examination], ["Course", t.registration.course], ["Slot", t.registration.slot], ["Status", t.registration.status], ["Payment", `${t.registration.payment}${t.registration.paymentRef ? ` · ${t.registration.paymentRef}` : ""}`], ["Rescheduled", t.registration.reschedules ? `${t.registration.reschedules} time(s)` : "No"]])}
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ClipboardList className="size-4" /> Examination & warning history</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {t.attempt ? rows([["Status", t.attempt.status.replace(/_/g, " ")], ["Warnings", t.attempt.warnings], ["Started", formatDateTime(t.attempt.startedAt)], ["Submitted", t.attempt.submittedAt ? formatDateTime(t.attempt.submittedAt) : "—"], ["Reason", t.attempt.reason?.replace(/_/g, " ") ?? "—"]]) : <p className="text-muted-foreground">No examination attempt linked.</p>}
            {!!t.events.length && (
              <ul className="max-h-64 space-y-1 overflow-y-auto border-t pt-2" data-testid="ticket-events">
                {t.events.map((e, i) => (
                  <li key={i} className="flex justify-between gap-2 text-xs"><span>{e.type.replace(/_/g, " ")}{e.warning ? <Badge variant="warning" className="ml-1">Warning {typeof e.warning === "number" ? e.warning : ""}</Badge> : null}</span><span className="text-muted-foreground">{formatDateTime(e.at)}</span></li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type SupportSettingsValue = { supportContactName: string; officialPhoneNumber: string; officialEmail: string; workingHours: string; phoneSupportEnabled: boolean; emailSupportEnabled: boolean };

function ContactSettings() {
  const { data, error, loading } = useApi<{ settings: SupportSettingsValue }>("/api/admin/support/settings");
  const [v, setV] = useState<SupportSettingsValue | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (loading) return <Skeleton className="h-60" />;
  if (error) return <Card><ErrorState message={error.message} /></Card>;
  const cur = v ?? data!.settings;
  const set = <K extends keyof SupportSettingsValue>(k: K, val: SupportSettingsValue[K]) => setV({ ...cur, [k]: val });
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ settings: SupportSettingsValue }>("/api/admin/support/settings", { method: "PUT", json: cur });
      setV(r.settings);
      toast.success("Support contact details saved.");
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card data-testid="support-settings">
      <CardHeader>
        <div>
          <CardTitle>Support Contact Details</CardTitle>
          <CardDescription>Shown to students in the help assistant. Use only official numbers and emails approved for student support.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <Field label="Support contact name" htmlFor="ss-name"><Input id="ss-name" value={cur.supportContactName} maxLength={120} onChange={(e) => set("supportContactName", e.target.value)} /></Field>
        <Field label="Working hours" htmlFor="ss-hours"><Input id="ss-hours" value={cur.workingHours} maxLength={120} onChange={(e) => set("workingHours", e.target.value)} /></Field>
        <Field label="Official contact number" htmlFor="ss-phone"><Input id="ss-phone" value={cur.officialPhoneNumber} maxLength={30} inputMode="tel" onChange={(e) => set("officialPhoneNumber", e.target.value)} /></Field>
        <Field label="Official email address" htmlFor="ss-email"><Input id="ss-email" type="email" value={cur.officialEmail} maxLength={200} onChange={(e) => set("officialEmail", e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cur.phoneSupportEnabled} onChange={(e) => set("phoneSupportEnabled", e.target.checked)} /> Enable phone support</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cur.emailSupportEnabled} onChange={(e) => set("emailSupportEnabled", e.target.checked)} /> Enable email support</label>
        {err && <Alert variant="danger" className="sm:col-span-2">{err}</Alert>}
        <div className="sm:col-span-2"><Button onClick={() => void save()} loading={busy} data-testid="support-settings-save"><Save /> Save</Button></div>
      </CardContent>
    </Card>
  );
}