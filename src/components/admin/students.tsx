"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ban, CheckCircle2, Copy, Download, FileSpreadsheet, FileText, KeyRound, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { useDebounce } from "@/hooks/use-debounce";
import { api, ApiError, qs } from "@/lib/client-api";
import { cn, formatDate, formatDateTime, formatPercent } from "@/lib/utils";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { SortableTH, Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { AttemptStatusBadge, PassBadge } from "@/components/shared/status";
import { AcademicProfileForm, useBranches } from "@/components/shared/academic";
import { Checkbox } from "@/components/ui/misc";

interface StudentRow { id: string; studentId: string; fullName: string; email: string; mobile: string; academicLevel: string; institutionName: string; createdAt: string; examsAttempted: number; averagePercentage: number | null; latestActivity: string | null; status: string; enrollmentNumber?: string; academicCategory?: string | null; passingYear12?: number | null; academicProfile?: { branchId: string | null; academicYear?: number | null; semester: number | null; section?: string; verified?: boolean } | null; cet?: { applicationNumber: string; date: string; slot: string; examStatus: string } | null }
interface ListData { items: StudentRow[]; total: number; page: number; totalPages: number; segments: Record<string, number>; report: { students: number; attempted: number; attempts: number; average: number | null } }

const SEGMENTS = [
  ["all", "All students"],
  ["12th", "12th Passed"],
  ["y1", "1st Year"],
  ["y2", "2nd Year"],
  ["y3", "3rd Year"],
  ["y4", "4th Year"],
  ["missing", "Details missing"],
] as const;
const YEAR = ["", "1st Year", "2nd Year", "3rd Year", "4th Year"];

export function StudentsList() {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<string>("all");
  const [branchId, setBranchId] = useState("");
  const [passingYear12, setPassingYear12] = useState("");
  const [profile, setProfile] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const { branches } = useBranches();
  const branchById = new Map(branches.map((b) => [b.id, b]));
  const [sort, setSort] = useState("-createdAt");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const q = useDebounce(search, 300);
  const college = segment.startsWith("y");
  const params = { search: q, segment: segment === "all" ? "" : segment, branchId: segment === "12th" ? "" : branchId, passingYear12: segment === "12th" ? passingYear12 : "", profile: segment === "12th" ? "" : profile, sort };
  const { data, error, loading, reload } = useApi<ListData>(`/api/admin/students${qs({ ...params, page, pageSize })}`);
  const onSort = (s: string) => { setSort(s); setPage(1); };
  const exportUrl = (format: string) => `/api/admin/students/export${qs({ ...params, format })}`;
  const pick = (seg: string) => { setSegment(seg); setPage(1); setSelected(new Set()); if (seg === "12th") setBranchId(""); };
  const thisYear = new Date().getFullYear();
  const label = SEGMENTS.find(([k]) => k === segment)?.[1] ?? "All students";

  async function bulkVerify(verified: boolean) {
    setBulkBusy(true);
    try {
      const r = await api<{ updated: number; skipped: number }>("/api/admin/students/verify-profiles", { method: "POST", json: { ids: [...selected], verified } });
      toast.success(verified ? `${r.updated} profile(s) confirmed${r.skipped ? `, ${r.skipped} skipped (incomplete or unchanged)` : ""}.` : `${r.updated} confirmation(s) withdrawn.`);
      setSelected(new Set());
      await reload(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBulkBusy(false);
    }
  }
  async function doDelete(ids: string[]) {
    setBulkBusy(true);
    try {
      const r = await api<{ deleted: number; skippedInProgress: number }>("/api/admin/students/delete", { method: "POST", json: { ids } });
      toast.success(`${r.deleted} student(s) deleted.${r.skippedInProgress ? ` ${r.skippedInProgress} skipped: taking an exam right now.` : ""}`);
      setSelected(new Set());
      setConfirmDelete(null);
      await reload(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Students"
        description="Every registered student, grouped by 12th Passed and college year. Pick a group to see its list and report."
        breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Students" }]}
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" data-testid="students-export"><Download /> Export {segment === "all" ? "" : label}</Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem asChild><a href={exportUrl("xlsx")}><FileSpreadsheet /> Excel (.xlsx)</a></DropdownMenuItem>
              <DropdownMenuItem asChild><a href={exportUrl("csv")}><FileText /> CSV</a></DropdownMenuItem>
              <DropdownMenuItem asChild><a href={exportUrl("pdf")}><FileText /> PDF report</a></DropdownMenuItem>
              <DropdownMenuItem asChild><a href={exportUrl("docx")}><FileText /> Word (.docx)</a></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      {/* Group tabs with counts */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Student groups" data-testid="student-segments">
        {SEGMENTS.map(([k, name]) => (
          <button key={k} type="button" role="tab" aria-selected={segment === k} data-testid={`segment-${k}`} onClick={() => pick(k)}
            className={cn("flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors", segment === k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted/60")}>
            {name}
            <span className={cn("rounded-full px-2 py-0.5 text-xs tabular-nums", segment === k ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground")}>{data?.segments?.[k] ?? "–"}</span>
          </button>
        ))}
      </div>

      {/* Report for the chosen group / filters */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="students-report">
        {[
          ["Students", data?.report.students ?? "–"],
          ["Took at least one exam", data?.report.attempted ?? "–"],
          ["Exam attempts", data?.report.attempts ?? "–"],
          ["Average score", data ? formatPercent(data.report.average) : "–"],
        ].map(([k, v]) => (
          <Card key={k as string}><CardContent className="py-4"><p className="text-xs text-muted-foreground">{k} · {label}</p><p className="text-2xl font-semibold tabular-nums">{v}</p></CardContent></Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1"><Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name, roll / enrollment no., email, student ID or mobile" className="pl-8" aria-label="Search students" /></div>
          {segment !== "12th" && (
            <Select value={branchId} onChange={(e) => { setBranchId(e.target.value); setPage(1); }} className="w-56" aria-label="Branch"><option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}</Select>
          )}
          {segment === "12th" && (
            <Select value={passingYear12} onChange={(e) => { setPassingYear12(e.target.value); setPage(1); }} className="w-48" aria-label="12th passing year"><option value="">All passing years</option>{Array.from({ length: 12 }, (_, i) => thisYear + 1 - i).map((y) => <option key={y} value={y}>{y}</option>)}</Select>
          )}
          {segment !== "12th" && (
            <Select value={profile} onChange={(e) => { setProfile(e.target.value); setPage(1); }} className="w-52" aria-label="Academic details" data-testid="students-profile-filter"><option value="">Any confirmation</option><option value="unverified">Awaiting confirmation</option><option value="verified">Confirmed</option><option value="missing">Branch not filled in</option></Select>
          )}
          <Select value={sort} onChange={(e) => onSort(e.target.value)} className="w-48" aria-label="Sort"><option value="-createdAt">Newest first</option><option value="name">Name A–Z</option><option value="enrollment">Roll / Enrollment no.</option><option value="year">Category & year</option><option value="-exams">Most exams</option><option value="-average">Highest average</option></Select>
        </div>
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            {(college || segment === "all") && <Button size="sm" onClick={() => bulkVerify(true)} loading={bulkBusy} data-testid="students-confirm-profiles"><CheckCircle2 /> Confirm academic details</Button>}
            {(college || segment === "all") && <Button size="sm" variant="outline" onClick={() => bulkVerify(false)} disabled={bulkBusy}>Withdraw confirmation</Button>}
            <Button size="sm" variant="destructive" onClick={() => setConfirmDelete([...selected])} disabled={bulkBusy} data-testid="students-delete-selected"><Trash2 /> Delete selected</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
          </div>
        )}
        {loading && !data ? <TableSkeleton rows={8} cols={8} /> : error ? <ErrorState message={error.message} onRetry={() => reload()} /> : !data?.items.length ? <EmptyState icon={Users} title={q || segment !== "all" ? "No students in this group" : "No students registered yet"} description="Students appear here after they sign up." /> : (
          <div className={cn(loading && "opacity-60")}>
            <Table>
              <THead>
                <TR>
                  <TH className="w-8"><Checkbox aria-label="Select all on this page" checked={data.items.length > 0 && data.items.every((x) => selected.has(x.id))} onCheckedChange={(c) => setSelected(c ? new Set(data.items.map((x) => x.id)) : new Set())} /></TH>
                  <TH>Student ID</TH>
                  <SortableTH label="Name" field="name" sort={sort} onSort={onSort} />
                  <TH>Roll / Enrollment</TH>
                  <TH>Category</TH>
                  <TH>{segment === "12th" ? "12th passing year" : "Branch · Year"}</TH>
                  <TH>Email</TH><TH>Mobile</TH>
                  <TH>CET slot · Exam</TH>
                  <SortableTH label="Exams" field="exams" sort={sort === "-exams" ? "-exams" : ""} onSort={() => onSort("-exams")} className="text-right" />
                  <SortableTH label="Average" field="average" sort={sort === "-average" ? "-average" : ""} onSort={() => onSort("-average")} className="text-right" />
                  <SortableTH label="Registered" field="createdAt" sort={sort} onSort={onSort} />
                  <TH className="w-10" />
                </TR>
              </THead>
              <TBody>
                {data.items.map((s) => {
                  const br = s.academicProfile?.branchId ? branchById.get(String(s.academicProfile.branchId)) : undefined;
                  return (
                    <TR key={s.id} data-testid="student-row">
                      <TD><Checkbox aria-label={`Select ${s.fullName}`} checked={selected.has(s.id)} onCheckedChange={(c) => setSelected((p) => { const n = new Set(p); if (c) n.add(s.id); else n.delete(s.id); return n; })} /></TD>
                      <TD className="whitespace-nowrap font-mono text-xs">{s.studentId}</TD>
                      <TD className="min-w-36"><Link href={`/admin/students/${s.id}`} className="font-medium hover:text-primary dark:hover:text-primary-soft-foreground">{s.fullName}</Link>{s.status === "disabled" && <Badge variant="danger" className="ml-2">Disabled</Badge>}</TD>
                      <TD className="whitespace-nowrap font-mono text-xs">{s.enrollmentNumber || "—"}</TD>
                      <TD className="whitespace-nowrap">{s.academicCategory === "12th_passed" ? <Badge variant="outline">12th Passed</Badge> : s.academicCategory === "college" ? <Badge variant="outline">College</Badge> : <Badge variant="warning">Not set</Badge>}</TD>
                      <TD className="whitespace-nowrap text-xs">
                        {s.academicCategory === "12th_passed" ? (s.passingYear12 ?? "—") : br ? (
                          <><span className="font-medium">{br.code}</span>{s.academicProfile?.academicYear ? <span className="text-muted-foreground"> · {YEAR[s.academicProfile.academicYear]}</span> : null}</>
                        ) : "—"}
                      </TD>
                      <TD className="text-muted-foreground">{s.email}</TD>
                      <TD className="whitespace-nowrap text-muted-foreground">{s.mobile}</TD>
                      <TD className="whitespace-nowrap text-xs" data-testid="student-cet">
                        {s.cet ? (
                          <><span className="font-medium">{s.cet.date}</span><span className="text-muted-foreground"> · {s.cet.slot}</span><span className="block"><Badge variant={s.cet.examStatus.startsWith("Given") ? "success" : s.cet.examStatus === "In progress" ? "info" : "default"}>{s.cet.examStatus}</Badge></span></>
                        ) : "—"}
                      </TD>
                      <TD className="text-right tabular-nums">{s.examsAttempted}</TD>
                      <TD className="text-right tabular-nums">{formatPercent(s.averagePercentage)}</TD>
                      <TD className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(s.createdAt)}</TD>
                      <TD><Button size="xs" variant="ghost" aria-label={`Delete ${s.fullName}`} onClick={() => setConfirmDelete([s.id])} data-testid="student-delete"><Trash2 className="text-danger" /></Button></TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={pageSize} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1); }} />
          </div>
        )}
      </Card>
      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={confirmDelete?.length === 1 ? "Delete this student?" : `Delete ${confirmDelete?.length ?? 0} students?`}
        description="The account and all of its exam attempts, results and records are removed permanently. Students taking an exam right now are skipped. This cannot be undone."
        confirmLabel="Delete permanently"
        destructive
        loading={bulkBusy}
        onConfirm={() => confirmDelete && void doDelete(confirmDelete)}
      />
    </div>
  );
}

interface StudentDetailData {
  student: { id: string; studentId: string; fullName: string; email: string; mobile: string; academicLevel: string; institutionName: string; createdAt: string; lastLoginAt: string | null; status: string; enrollmentNumber?: string; academicCategory?: string | null; passingYear12?: number | null; academicProfile?: { branchId?: string | null; academicYear?: number | null } | null };
  history: { attemptId: string; examId: string; examTitle: string; status: string; startedAt: string; submittedAt: string | null; finalizationReason: string | null; result: { totalScore: number; maxScore: number; percentage: number; passed: boolean } | null }[];
}

export function StudentDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<StudentDetailData>(`/api/admin/students/${id}`);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const router = useRouter();
  const { branches } = useBranches();
  if (loading && !data) return <Skeleton className="h-96" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  if (!data) return null;
  const s = data.student;
  async function resetLink() {
    setBusy(true);
    try {
      const r = await api<{ link: string }>(`/api/admin/students/${id}/reset-link`, { method: "POST" });
      setLink(r.link);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    try {
      await api(`/api/admin/students/${id}`, { method: "DELETE" });
      toast.success("Student deleted.");
      router.replace("/admin/students");
    } catch (e) {
      toast.error((e as ApiError).message);
      setBusy(false);
      setConfirmDel(false);
    }
  }
  async function toggleStatus() {
    setBusy(true);
    try {
      await api(`/api/admin/students/${id}`, { method: "PATCH", json: { status: s.status === "active" ? "disabled" : "active" } });
      toast.success(s.status === "active" ? "Account disabled and signed out." : "Account enabled.");
      setConfirmStatus(false);
      await reload(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex items-center gap-3">{s.fullName}{s.status === "disabled" && <Badge variant="danger">Disabled</Badge>}</span>}
        description={<span className="font-mono">{s.studentId}</span>}
        breadcrumbs={[{ label: "Students", href: "/admin/students" }, { label: s.fullName }]}
        actions={
          <>
            <Button variant="outline" onClick={resetLink} loading={busy && !confirmStatus}><KeyRound /> Generate reset link</Button>
            <Button variant="ghost" onClick={() => setConfirmStatus(true)}>{s.status === "active" ? <><Ban /> Disable account</> : <><CheckCircle2 /> Enable account</>}</Button>
            <Button variant="ghost" className="text-danger" onClick={() => setConfirmDel(true)} data-testid="student-detail-delete"><Trash2 /> Delete student</Button>
          </>
        }
      />
      {link && (
        <Alert variant="info" title="Password reset link (valid for 60 minutes)">
          <div className="mt-1 flex gap-2"><Input readOnly value={link} className="font-mono text-xs" /><Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(link); toast.success("Link copied."); }}><Copy /> Copy</Button></div>
          <p className="mt-1">Share it with the student through a verified channel.</p>
        </Alert>
      )}
      <StudentCetCard id={id} />
      <Card>
        <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-[14.5px] sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Category", s.academicCategory === "12th_passed" ? "12th Passed" : s.academicCategory === "college" ? "College Student" : "Not set"],
              ["Roll / Enrollment no.", s.enrollmentNumber],
              ...(s.academicCategory === "12th_passed"
                ? [["12th passing year", s.passingYear12]]
                : [["Branch", (() => { const b = branches.find((x) => x.id === String(s.academicProfile?.branchId ?? "")); return b ? `${b.name} (${b.code})` : ""; })()], ["Year", ["", "1st Year", "2nd Year", "3rd Year", "4th Year"][s.academicProfile?.academicYear ?? 0]]]),
              ["Email", s.email], ["Mobile", s.mobile], ["School / College", s.institutionName], ["Registered", formatDateTime(s.createdAt)], ["Last sign-in", formatDateTime(s.lastLoginAt)], ["Exams attempted", data.history.length],
            ].map(([k, v]) => <div key={k as string}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium">{v || "—"}</dd></div>)}
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Academic profile</CardTitle></CardHeader>
        <CardContent>
          <AcademicProfileForm endpoint={`/api/admin/students/${id}/academic`} admin />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Exam history & results</CardTitle></CardHeader>
        {!data.history.length ? <EmptyState title="No exam attempts yet" /> : (
          <Table>
            <THead><TR><TH>Exam</TH><TH>Started</TH><TH>Submitted</TH><TH>Status</TH><TH className="text-right">Score</TH><TH className="text-right">%</TH><TH>Result</TH><TH /></TR></THead>
            <TBody>
              {data.history.map((h) => (
                <TR key={h.attemptId}>
                  <TD className="font-medium">{h.examTitle}</TD>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(h.startedAt)}</TD>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(h.submittedAt)}</TD>
                  <TD><AttemptStatusBadge status={h.status} /></TD>
                  <TD className="text-right tabular-nums">{h.result ? `${h.result.totalScore}/${h.result.maxScore}` : "—"}</TD>
                  <TD className="text-right tabular-nums">{h.result ? formatPercent(h.result.percentage) : "—"}</TD>
                  <TD><PassBadge passed={h.result?.passed} /></TD>
                  <TD className="text-right"><Button asChild size="xs" variant="ghost"><Link href={`/admin/exams/${h.examId}/results`}>Exam results</Link></Button></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      <ConfirmDialog open={confirmDel} onOpenChange={setConfirmDel} title="Delete this student?" description="The account and all of its exam attempts, results and records are removed permanently. This cannot be undone." confirmLabel="Delete permanently" destructive loading={busy} onConfirm={remove} />
      <ConfirmDialog open={confirmStatus} onOpenChange={setConfirmStatus} title={s.status === "active" ? "Disable this account?" : "Enable this account?"} description={s.status === "active" ? "The student is signed out and cannot sign in until re-enabled. Their history is kept." : "The student can sign in again."} confirmLabel={s.status === "active" ? "Disable" : "Enable"} destructive={s.status === "active"} loading={busy} onConfirm={toggleStatus} />
    </div>
  );
}

interface CetDetail {
  id: string; applicationNumber: string; course: string; branch: string; category: string; examination: string; date: string; slot: string; registrationStatus: string; loginId: string | null;
  personal: Record<string, string>; address: Record<string, string>; academic: Record<string, string>;
  payment: { status: string; reference: string | null; amount: number | null; test: boolean | null; at: string | null };
  lastLoginAt: string | null; passwordChanged: boolean;
  documents: { id: string; kind: string; documentType: string; status: string; remarks: string; uploadedAt: string; mimeType: string }[];
  exam: { status: string; startedAt: string | null; submittedAt: string | null; warnings: number; attemptId: string | null };
  result: { score: number; max: number; percentage: number } | null; registeredAt: string;
}

function CetSection({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-primary dark:text-primary-soft-foreground">{title}</p>
      <dl className="grid gap-x-6 gap-y-1.5 text-[14px] sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-dashed py-1"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v || "—"}</dd></div>
        ))}
      </dl>
    </div>
  );
}

/** SGSU CET application of this student: everything filled in at registration, slot, payment and exam status. */
function StudentCetCard({ id }: { id: string }) {
  const { data } = useApi<{ registrations: CetDetail[] }>(`/api/admin/students/${id}/cet`);
  const regs = data?.registrations ?? [];
  if (!regs.length) return null;
  const when = (v: string | null) => (v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "—");
  return (
    <>
      {regs.map((r) => (
        <Card key={r.id} data-testid="student-cet-card">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              SGSU CET Application · {r.applicationNumber}
              <Badge variant={r.registrationStatus === "confirmed" ? "success" : "warning"}>{r.registrationStatus === "confirmed" ? "Confirmed" : r.registrationStatus.replace(/_/g, " ")}</Badge>
              <Badge variant={r.exam.status.startsWith("Given") ? "success" : r.exam.status === "In progress" ? "info" : "default"}>Exam: {r.exam.status}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-2">
            <CetSection title="Examination & slot" rows={[["Examination", r.examination], ["Category", r.category], ["Date", r.date], ["Slot", r.slot], ["Login ID", <span key="l" className="font-mono">{r.loginId ?? "Not issued"}</span>], ["Last login", when(r.lastLoginAt)], ["Password changed", r.passwordChanged ? "Yes" : "No"]]} />
            <CetSection title="Exam status" rows={[["Status", r.exam.status], ["Started", when(r.exam.startedAt)], ["Submitted", when(r.exam.submittedAt)], ["Warnings", String(r.exam.warnings)], ["Score", r.result ? `${r.result.score} / ${r.result.max} (${r.result.percentage.toFixed(1)}%)` : "—"]]} />
            <CetSection title="Personal details" rows={[["Full name", r.personal.fullName], ["Father's name", r.personal.fatherName], ["Mother's name", r.personal.motherName], ["Date of birth", r.personal.dateOfBirth], ["Gender", r.personal.gender], ["Email", r.personal.email], ["Mobile", r.personal.mobile], ["Guardian mobile", r.personal.guardianMobile]]} />
            <CetSection title="Address" rows={[["Address", r.address.line], ["City", r.address.city], ["District", r.address.district], ["State", r.address.state], ["PIN code", r.address.pin]]} />
            <CetSection title="Academic details" rows={[["Qualification", r.academic.qualification === "12th_passed" ? "12th Passed" : r.academic.qualification], ["School", r.academic.schoolName], ["Board", r.academic.board], ["Stream", r.academic.stream], ["Passing year", r.academic.passingYear], ["Percentage / CGPA", r.academic.percentage]]} />
            <CetSection title="Course & payment" rows={[["Course applied for", r.course], ["Branch", r.branch], ["Payment", r.payment.status === "successful" ? "Successful" : r.payment.status], ["Amount", r.payment.amount != null ? `₹${r.payment.amount}${r.payment.test ? " (test)" : ""}` : "—"], ["Reference", r.payment.reference ?? "—"], ["Registered on", when(r.registeredAt)]]} />
            <StudentDocsSection docs={r.documents ?? []} when={when} />
          </CardContent>
        </Card>
      ))}
    </>
  );
}

const DOC_STATUS_LABEL: Record<string, string> = { uploaded: "Not verified yet", verified: "Verified", rejected: "Rejected", reupload_requested: "Re-upload requested" };

/** Live photograph and Aadhaar card saved with the student (opened only by signed-in admins). */
function StudentDocsSection({ docs, when }: { docs: CetDetail["documents"]; when: (v: string | null) => string }) {
  const photo = docs.find((d) => d.kind === "photo");
  const aadhaar = docs.find((d) => d.kind === "identity");
  const badge = (s: string) => <Badge variant={s === "verified" ? "success" : s === "uploaded" ? "info" : "danger"}>{DOC_STATUS_LABEL[s] ?? s}</Badge>;
  return (
    <div className="lg:col-span-2" data-testid="student-documents">
      <p className="mb-2 text-sm font-semibold text-primary dark:text-primary-soft-foreground">Live photograph &amp; Aadhaar card</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded-lg border p-3">
          <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">Live photograph (camera){photo && badge(photo.status)}</p>
          {photo ? (
            <>
              <a href={`/api/documents/${photo.id}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/documents/${photo.id}`} alt="Student live photograph" className="aspect-[4/3] w-full max-w-[220px] rounded-md border object-cover" data-testid="student-live-photo" />
              </a>
              <p className="text-xs text-muted-foreground">Captured {when(photo.uploadedAt)}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Not captured yet.</p>
          )}
        </div>
        <div className="space-y-2 rounded-lg border p-3">
          <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">Aadhaar card{aadhaar && badge(aadhaar.status)}</p>
          {aadhaar ? (
            <>
              {aadhaar.mimeType.startsWith("image/") && (
                <a href={`/api/documents/${aadhaar.id}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/documents/${aadhaar.id}`} alt="Student Aadhaar card" className="w-full max-w-[260px] rounded-md border object-contain" />
                </a>
              )}
              <Button asChild variant="outline" size="sm"><a href={`/api/documents/${aadhaar.id}`} target="_blank" rel="noreferrer" data-testid="student-aadhaar">View Aadhaar card</a></Button>
              <p className="text-xs text-muted-foreground">Uploaded {when(aadhaar.uploadedAt)}{aadhaar.remarks ? ` · ${aadhaar.remarks}` : ""}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Not uploaded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}