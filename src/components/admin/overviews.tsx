"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, AlertTriangle, BarChart3, CameraOff, CheckCircle2, FileSpreadsheet, FileText, Radio, Search, ShieldAlert, Trophy, Users } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { useDebounce } from "@/hooks/use-debounce";
import { cn, formatDateTime, formatPercent } from "@/lib/utils";
import { formatInZone } from "@/lib/timezone";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ExamStatusBadge } from "@/components/shared/status";

interface MonitorExam {
  id: string;
  title: string;
  lifecycle: string;
  endDate: string;
  timezone: string;
  cameraMonitoring: boolean;
  total: number;
  inProgress: number;
  completed: number;
  autoSubmitted: number;
  withWarnings: number;
  cameraAlerts: number;
  inactive: number;
}

function Count({ n, icon: Icon, label, tone }: { n: number; icon: React.ElementType; label: string; tone?: "warning" | "danger" | "accent" }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium tabular-nums", n === 0 ? "bg-muted text-muted-foreground" : tone === "danger" ? "bg-danger-soft text-danger" : tone === "warning" ? "bg-warning-soft text-warning" : "bg-accent-soft text-accent-soft-foreground")} title={label}>
      <Icon className="size-3.5" aria-hidden /> {n} <span className="sr-only">{label}</span>
    </span>
  );
}

/** Every exam that is live now, refreshed every 15 seconds, with links to its detailed monitoring. */
export function MonitoringOverview() {
  const { data, error, loading, reload } = useApi<{ exams: MonitorExam[] }>("/api/admin/monitoring");
  useEffect(() => {
    const t = setInterval(() => void reload(true), 15_000);
    return () => clearInterval(t);
  }, [reload]);
  if (loading && !data) return <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-40" />)}</div>;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  if (!data?.exams.length)
    return <Card><EmptyState icon={Radio} title="No examination is running" description="Examinations appear here while they are open or while students are still writing them." action={<Button asChild variant="outline"><Link href="/admin/exams">All Examinations</Link></Button>} /></Card>;
  return (
    <div className="grid gap-3 md:grid-cols-2" data-testid="monitoring-overview">
      {data.exams.map((e) => (
        <article key={e.id} className="flex flex-col gap-3 rounded-xl border border-l-4 border-l-accent bg-card p-4" data-testid="monitor-exam">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-semibold">{e.title}</h3>
              <p className="text-xs text-muted-foreground">New attempts until {formatInZone(e.endDate, e.timezone)}</p>
            </div>
            <ExamStatusBadge status={e.lifecycle} />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-subtle p-2"><dt className="text-[11px] text-muted-foreground">Writing now</dt><dd className="text-lg font-semibold tabular-nums text-accent">{e.inProgress}</dd></div>
            <div className="rounded-md bg-subtle p-2"><dt className="text-[11px] text-muted-foreground">Completed</dt><dd className="text-lg font-semibold tabular-nums">{e.completed}</dd></div>
            <div className="rounded-md bg-subtle p-2"><dt className="text-[11px] text-muted-foreground">Participants</dt><dd className="text-lg font-semibold tabular-nums">{e.total}</dd></div>
          </dl>
          <div className="flex flex-wrap gap-1.5">
            <Count n={e.withWarnings} icon={ShieldAlert} label="students with warnings" tone="warning" />
            {e.cameraMonitoring && <Count n={e.cameraAlerts} icon={CameraOff} label="camera alerts right now" tone="danger" />}
            <Count n={e.autoSubmitted} icon={AlertTriangle} label="auto-submitted or terminated" tone="danger" />
            <Count n={e.inactive} icon={Activity} label="no activity for 2+ minutes" tone="warning" />
          </div>
          <div className="mt-auto flex justify-end gap-2 border-t pt-3">
            <Button asChild size="sm" variant="outline"><Link href={`/admin/exams/${e.id}`}>Details</Link></Button>
            <Button asChild size="sm"><Link href={`/admin/exams/${e.id}/monitor`}><Radio /> Open monitoring</Link></Button>
          </div>
        </article>
      ))}
    </div>
  );
}

interface ResultExam {
  id: string;
  title: string;
  lifecycle: string;
  publishedAt: string | null;
  results: number;
  avgPercentage: number | null;
  highestPercentage: number | null;
  passRate: number | null;
  topper?: { name: string; roll: string; score: number; maxScore: number; percentage: number } | null;
}

/** All published examinations with their result statistics and exports. */
export function ResultsOverview() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 300);
  const { data, error, loading, reload } = useApi<{ exams: ResultExam[] }>(`/api/admin/results-overview${q ? `?search=${encodeURIComponent(q)}` : ""}`);
  const exams = data?.exams ?? [];
  const totals = exams.reduce((a, e) => ({ results: a.results + e.results, exams: a.exams + (e.results ? 1 : 0) }), { results: 0, exams: 0 });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-xl border border-t-2 border-t-accent bg-card p-4"><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Trophy className="size-3.5" /> Results recorded</p><p className="mt-1 text-2xl font-semibold tabular-nums">{totals.results}</p></div>
        <div className="rounded-xl border border-t-2 border-t-primary bg-card p-4"><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="size-3.5" /> Examinations with results</p><p className="mt-1 text-2xl font-semibold tabular-nums">{totals.exams}</p></div>
        <div className="relative max-lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search examinations" className="h-full min-h-11 pl-9" aria-label="Search examinations" />
        </div>
      </div>
      <Card className="overflow-hidden">
        {loading && !data ? (
          <TableSkeleton rows={5} cols={6} />
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => reload()} />
        ) : !exams.length ? (
          <EmptyState icon={Trophy} title="No published examinations" description="Results appear here once an examination is published and students submit it." />
        ) : (
          <Table>
            <THead><TR><TH>Examination</TH><TH>Status</TH><TH className="text-right">Results</TH><TH className="text-right">Average</TH><TH className="text-right">Highest</TH><TH>Topper</TH><TH className="text-right">Pass rate</TH><TH><span className="sr-only">Actions</span></TH></TR></THead>
            <TBody>
              {exams.map((e) => (
                <TR key={e.id}>
                  <TD><Link href={`/admin/exams/${e.id}/results`} className="font-medium hover:underline">{e.title}</Link><p className="text-xs text-muted-foreground">Published {formatDateTime(e.publishedAt)}</p></TD>
                  <TD><ExamStatusBadge status={e.lifecycle} /></TD>
                  <TD className="text-right tabular-nums">{e.results}</TD>
                  <TD className="text-right tabular-nums">{formatPercent(e.avgPercentage)}</TD>
                  <TD className="text-right tabular-nums">{formatPercent(e.highestPercentage)}</TD>
                  <TD className="min-w-36" data-testid="exam-topper">{e.topper ? <><p className="font-medium">{e.topper.name}</p><p className="text-xs text-muted-foreground">{e.topper.score}/{e.topper.maxScore} · {formatPercent(e.topper.percentage)}</p></> : <span className="text-muted-foreground">—</span>}</TD>
                  <TD className="text-right">{e.passRate === null ? "—" : <Badge variant={e.passRate >= 50 ? "success" : "warning"}>{formatPercent(e.passRate)}</Badge>}</TD>
                  <TD className="whitespace-nowrap text-right">
                    <Button asChild size="xs" variant="ghost"><Link href={`/admin/exams/${e.id}/results`}><Users /> Results</Link></Button>
                    <Button asChild size="xs" variant="ghost"><Link href={`/admin/analytics?examId=${e.id}`}><BarChart3 /> Analytics</Link></Button>
                    {e.results > 0 && (
                      <>
                        <Button asChild size="xs" variant="ghost"><a href={`/api/admin/exams/${e.id}/export?format=xlsx`}><FileSpreadsheet /> Excel</a></Button>
                        <Button asChild size="xs" variant="ghost"><a href={`/api/admin/exams/${e.id}/export?format=pdf`}><FileText /> PDF</a></Button>
                        <Button asChild size="xs" variant="ghost"><a href={`/api/admin/exams/${e.id}/export?format=docx`}><FileText /> Word</a></Button>
                      </>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
