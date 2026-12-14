"use client";

import { useMemo, useState } from "react";
import { Award, ClipboardCheck, Download, FileSpreadsheet, RotateCcw, Search, UserCheck, UserX, Users } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { dateLabel } from "@/lib/cet";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { StudentDetails } from "@/components/admin/cet";

interface Row {
  id: string; applicationNumber: string; loginId: string; fullName: string; mobile: string; email: string;
  qualification: string; qualificationLabel: string; course: string; branch: string; category: string;
  examination: string; date: string; slot: string; status: string; statusLabel: string; warnings: number;
  submittedAt: string | null; score: number | null; maxScore: number | null; percentage: number | null; passed: boolean | null;
  overallRank: number | null; slotRank: number | null;
  livePhoto: { id: string; status: string } | null; aadhaar: { id: string; status: string } | null;
}
interface Data {
  rows: Row[];
  summary: { booked: number; appeared: number; absent: number; upcoming: number; inProgress: number; terminated: number; passed: number; failed: number; averagePercent: number | null; highest: { name: string; score: number | null; maxScore: number | null; percentage: number | null } | null };
  options: { entrances: { id: string; title: string }[]; dates: string[]; slots: { id: string; label: string; date: string }[]; courses: { id: string; name: string }[] };
}

const EMPTY = { entranceExamId: "", date: "", slotId: "", qualification: "", courseId: "", category: "", status: "", search: "" };
type Filters = typeof EMPTY;

const STATUS_TONE: Record<string, "success" | "danger" | "warning" | "info" | "default"> = {
  submitted: "success", auto_submitted: "info", terminated: "danger", absent: "warning", in_progress: "info", upcoming: "default",
};

function Stat({ icon: Icon, label, value, sub, tone = "primary" }: { icon: typeof Users; label: string; value: React.ReactNode; sub?: string; tone?: "primary" | "success" | "warning" | "danger" }) {
  const c = { primary: "bg-primary-soft text-primary dark:text-primary-soft-foreground", success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger" }[tone];
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${c}`}><Icon className="size-5" aria-hidden /></span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="text-xl font-semibold tabular-nums">{value}</p>
          {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export function CetResults() {
  const [f, setF] = useState<Filters>(EMPTY);
  const [detail, setDetail] = useState<Row | null>(null);
  const query = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
    return p.toString();
  }, [f]);
  const { data, error, loading, reload } = useApi<Data>(`/api/admin/cet/results${query ? `?${query}` : ""}`);
  const set = (p: Partial<Filters>) => setF((x) => ({ ...x, ...p }));
  const o = data?.options;
  const s = data?.summary;
  const active = Object.values(f).some(Boolean);
  const exportUrl = (format: "xlsx" | "csv") => `/api/admin/cet/results?${new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), format }).toString()}`;

  return (
    <div className="space-y-5">
      {/* Filters */}
      <Card>
        <CardContent className="space-y-3 p-4" data-testid="results-filters">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select aria-label="Entrance examination" value={f.entranceExamId} onChange={(e) => set({ entranceExamId: e.target.value, date: "", slotId: "" })}>
              <option value="">All entrance examinations</option>
              {o?.entrances.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </Select>
            <Select aria-label="Exam date" value={f.date} onChange={(e) => set({ date: e.target.value, slotId: "" })}>
              <option value="">All dates</option>
              {o?.dates.map((d) => <option key={d} value={d}>{dateLabel(d)}</option>)}
            </Select>
            <Select aria-label="Slot" value={f.slotId} onChange={(e) => set({ slotId: e.target.value })}>
              <option value="">All slots</option>
              {o?.slots.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </Select>
            <Select aria-label="Qualification" value={f.qualification} onChange={(e) => set({ qualification: e.target.value })}>
              <option value="">12th Appearing + 12th Passed</option>
              <option value="12th_appearing">12th Appearing / Appeared only</option>
              <option value="12th_passed">12th Passed only</option>
            </Select>
            <Select aria-label="Course" value={f.courseId} onChange={(e) => set({ courseId: e.target.value })}>
              <option value="">All courses</option>
              {o?.courses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
            <Select aria-label="Category" value={f.category} onChange={(e) => set({ category: e.target.value })}>
              <option value="">Technical + Non-Technical</option>
              <option value="technical">Technical</option>
              <option value="non_technical">Non-Technical</option>
            </Select>
            <Select aria-label="Status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">Every status</option>
              <option value="appeared">Appeared</option>
              <option value="absent">Absent</option>
              <option value="upcoming">Upcoming</option>
              <option value="in_progress">In progress</option>
              <option value="terminated">Terminated</option>
              <option value="pass">Pass</option>
              <option value="fail">Fail</option>
            </Select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input aria-label="Search students" placeholder="Name, application no., mobile" value={f.search} onChange={(e) => set({ search: e.target.value })} className="pl-8" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p className="text-sm text-muted-foreground" data-testid="results-count">{data ? `${data.rows.length} student${data.rows.length === 1 ? "" : "s"}${active ? " match the filters" : ""}` : "Loading…"}</p>
            <div className="flex flex-wrap gap-2">
              {active && <Button variant="ghost" size="sm" onClick={() => setF(EMPTY)}><RotateCcw /> Clear filters</Button>}
              <Button asChild size="sm" variant="outline"><a href={exportUrl("csv")} data-testid="results-csv"><Download /> CSV</a></Button>
              <Button asChild size="sm"><a href={exportUrl("xlsx")} data-testid="results-excel"><FileSpreadsheet /> Download Excel</a></Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      {s && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" data-testid="results-summary">
          <Stat icon={Users} label="Booked" value={s.booked} sub={s.upcoming ? `${s.upcoming} upcoming` : undefined} />
          <Stat icon={UserCheck} label="Appeared" value={s.appeared} sub={s.inProgress ? `${s.inProgress} writing now` : s.terminated ? `${s.terminated} terminated` : undefined} tone="success" />
          <Stat icon={UserX} label="Absent" value={s.absent} tone="warning" />
          <Stat icon={ClipboardCheck} label="Pass / Fail" value={`${s.passed} / ${s.failed}`} sub={s.averagePercent !== null ? `Average ${s.averagePercent}%` : undefined} />
          <Stat icon={Award} label="Highest" value={s.highest ? `${s.highest.score}/${s.highest.maxScore}` : "—"} sub={s.highest?.name} tone="success" />
        </div>
      )}

      {/* List */}
      {loading && !data ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => void reload()} />
      ) : !data?.rows.length ? (
        <EmptyState title="No students found" description={active ? "Nobody matches these filters. Change or clear them." : "Results appear here once students book their slots."} />
      ) : (
        <>
          <Card className="max-md:hidden">
            <Table data-testid="results-table" className="table-fixed" scrollClassName="max-h-[70vh] overflow-x-hidden">
              <THead className="sticky top-0 z-10">
                <TR>
                  <TH className="w-[7%]">Rank</TH>
                  <TH className="w-[25%]">Student</TH>
                  <TH className="w-[18%]">Qualification / Course</TH>
                  <TH className="w-[17%]">Date / Slot</TH>
                  <TH className="w-[13%]">Status</TH>
                  <TH className="w-[12%]">Score</TH>
                  <TH className="w-[8%]">Result</TH>
                </TR>
              </THead>
              <TBody>
                {data.rows.map((r, i) => (
                  <TR key={r.id} className={`cursor-pointer hover:bg-primary-soft/40 ${i % 2 ? "bg-muted/30" : ""}`} onClick={() => setDetail(r)} data-testid="result-row">
                    <TD className="tabular-nums">
                      {r.overallRank ? <span className="font-semibold">#{r.overallRank}</span> : "—"}
                      {r.slotRank ? <span className="block text-xs text-muted-foreground">Slot #{r.slotRank}</span> : null}
                    </TD>
                    <TD className="whitespace-normal">
                      <div className="flex items-center gap-2">
                        {r.livePhoto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`/api/documents/${r.livePhoto.id}`} alt="" loading="lazy" className="size-9 shrink-0 rounded-full border object-cover" />
                        ) : (
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">{r.fullName.slice(0, 1)}</span>
                        )}
                        <div className="min-w-0">
                          <button type="button" className="text-left font-medium hover:underline">{r.fullName}</button>
                          <span className="block text-xs text-muted-foreground">{r.applicationNumber} · {r.mobile}</span>
                        </div>
                      </div>
                    </TD>
                    <TD className="whitespace-normal">
                      <span className="block text-xs text-muted-foreground">{r.qualificationLabel}</span>
                      {r.course}{r.branch && <span className="block text-xs text-muted-foreground">{r.branch}</span>}
                    </TD>
                    <TD className="whitespace-normal">{r.date ? dateLabel(r.date) : "—"}<span className="block text-xs text-muted-foreground">{r.slot}</span></TD>
                    <TD className="whitespace-normal">
                      <Badge variant={STATUS_TONE[r.status] ?? "default"}>{r.statusLabel}</Badge>
                      {r.warnings > 0 && <span className="block text-xs text-muted-foreground">{r.warnings} warning{r.warnings === 1 ? "" : "s"}</span>}
                    </TD>
                    <TD className="tabular-nums">{r.score !== null ? <><span className="font-semibold">{r.score}</span>/{r.maxScore}<span className="block text-xs text-muted-foreground">{r.percentage}%</span></> : "—"}</TD>
                    <TD>{r.passed === null ? "—" : r.passed ? <Badge variant="success">Pass</Badge> : <Badge variant="danger">Fail</Badge>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
          {/* Phone: cards */}
          <div className="space-y-3 md:hidden" data-testid="results-cards">
            {data.rows.map((r) => (
              <button key={r.id} type="button" onClick={() => setDetail(r)} className="w-full rounded-xl border bg-card p-4 text-left shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.overallRank ? `#${r.overallRank} · ` : ""}{r.fullName}</p>
                    <p className="text-xs text-muted-foreground">{r.applicationNumber} · {r.qualificationLabel}</p>
                  </div>
                  <Badge variant={STATUS_TONE[r.status] ?? "default"}>{r.statusLabel}</Badge>
                </div>
                <p className="mt-2 text-sm">{r.course}{r.branch ? ` · ${r.branch}` : ""}</p>
                <p className="text-xs text-muted-foreground">{r.date ? dateLabel(r.date) : ""} · {r.slot}</p>
                {r.score !== null && <p className="mt-2 text-sm font-medium">Score {r.score}/{r.maxScore} · {r.percentage}% · {r.passed ? "Pass" : "Fail"}</p>}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Ranks are across the whole entrance examination (and within the slot), so they stay the same whatever filter you apply.</p>
        </>
      )}
      {detail && <StudentDetails id={detail.id} title={`${detail.fullName} · ${detail.applicationNumber}`} onClose={() => setDetail(null)} />}
    </div>
  );
}