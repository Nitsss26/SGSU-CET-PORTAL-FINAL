"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, FileSpreadsheet, FileText, Medal, Search, Trophy } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { useDebounce } from "@/hooks/use-debounce";
import { qs } from "@/lib/client-api";
import { cn, formatDateTime, formatPercent } from "@/lib/utils";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { ExamStatusBadge, PassBadge } from "@/components/shared/status";
import { useBranches } from "@/components/shared/academic";

interface OverviewExam { id: string; title: string; lifecycle: string; publishedAt: string | null; results: number; topper?: { name: string; roll: string; score: number; maxScore: number; percentage: number } | null }

/** Rankings → every exam with its topper; click an exam for its full ranking. */
export function RankingsOverview() {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 300);
  const { data, error, loading, reload } = useApi<{ exams: OverviewExam[] }>(`/api/admin/results-overview${q ? `?search=${encodeURIComponent(q)}` : ""}`);
  const exams = data?.exams ?? [];
  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search examinations" className="h-11 pl-9" aria-label="Search examinations" />
      </div>
      <Card className="overflow-hidden">
        {loading && !data ? <TableSkeleton rows={5} cols={5} /> : error ? <ErrorState message={error.message} onRetry={() => reload()} /> : !exams.length ? (
          <EmptyState icon={Trophy} title="No published examinations" description="Rankings appear once students submit a published examination." />
        ) : (
          <Table>
            <THead><TR><TH>Examination</TH><TH>Status</TH><TH className="text-right">Students ranked</TH><TH>Topper</TH><TH /></TR></THead>
            <TBody>
              {exams.map((e) => (
                <TR key={e.id} data-testid="ranking-exam">
                  <TD><Link href={`/admin/rankings/${e.id}`} className="font-medium hover:underline">{e.title}</Link><p className="text-xs text-muted-foreground">Published {formatDateTime(e.publishedAt)}</p></TD>
                  <TD><ExamStatusBadge status={e.lifecycle} /></TD>
                  <TD className="text-right tabular-nums">{e.results}</TD>
                  <TD>{e.topper ? <span className="flex items-center gap-2"><Medal className="size-4 text-accent" /><span><span className="block font-medium">{e.topper.name}</span><span className="text-xs text-muted-foreground">{e.topper.score}/{e.topper.maxScore} · {formatPercent(e.topper.percentage)}</span></span></span> : <span className="text-muted-foreground">—</span>}</TD>
                  <TD className="text-right"><Button asChild size="sm" variant="outline"><Link href={`/admin/rankings/${e.id}`}>Open ranking</Link></Button></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

interface RankRow { rank: number; attemptId: string; studentId: string; name: string; email: string; studentCode: string; enrollmentNumber: string; category: string; branch: string; year: string; score: number; maxScore: number; percentage: number; passed: boolean }
interface Report { exam: { id: string; title: string; totalMarks: number; passingMarks: number }; totalRanked: number; rows: RankRow[] }

const SEGMENTS = [["all", "All"], ["12th", "12th Passed"], ["y1", "1st Year"], ["y2", "2nd Year"], ["y3", "3rd Year"], ["y4", "4th Year"]] as const;

/** One exam's full ranking: ranks stay overall when filters hide rows. */
export function ExamRanking({ examId }: { examId: string }) {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState("all");
  const [branchId, setBranchId] = useState("");
  const [outcome, setOutcome] = useState("all");
  const { branches } = useBranches();
  const q = useDebounce(search, 300);
  const filters = { search: q, segment: segment === "all" ? "" : segment, branchId: segment === "12th" ? "" : branchId, outcome: outcome === "all" ? "" : outcome };
  const { data, error, loading, reload } = useApi<Report>(`/api/admin/exams/${examId}/ranking${qs(filters)}`);
  const dl = (format: string) => `/api/admin/exams/${examId}/ranking${qs({ ...filters, format })}`;
  return (
    <div className="space-y-5">
      <PageHeader
        title={data ? `${data.exam.title} — Ranking` : "Ranking"}
        description={data ? `${data.totalRanked} students ranked · Total marks ${data.exam.totalMarks} · Passing marks ${data.exam.passingMarks}` : undefined}
        breadcrumbs={[{ label: "Rankings", href: "/admin/rankings" }, { label: data?.exam.title ?? "Exam" }]}
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" data-testid="ranking-download"><Download /> Download</Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem asChild><a href={dl("pdf")}><FileText /> PDF</a></DropdownMenuItem>
              <DropdownMenuItem asChild><a href={dl("docx")}><FileText /> Word (.docx)</a></DropdownMenuItem>
              <DropdownMenuItem asChild><a href={dl("xlsx")}><FileSpreadsheet /> Excel (.xlsx)</a></DropdownMenuItem>
              <DropdownMenuItem asChild><a href={dl("csv")}><FileText /> CSV</a></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Student group">
        {SEGMENTS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={segment === k} onClick={() => setSegment(k)} data-testid={`rank-seg-${k}`}
            className={cn("h-10 rounded-lg px-4 text-[15px] font-semibold", segment === k ? "bg-primary text-primary-foreground" : "bg-muted/60 hover:bg-muted")}>{l}</button>
        ))}
      </div>
      <Card>
        <div className="flex flex-wrap gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1"><Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, roll / enrollment no. or email" className="pl-8" aria-label="Search ranking" /></div>
          {segment !== "12th" && <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-56" aria-label="Branch"><option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}</Select>}
          <Select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="w-40" aria-label="Pass / fail"><option value="all">Pass & fail</option><option value="passed">Passed</option><option value="failed">Failed</option></Select>
        </div>
        {loading && !data ? <TableSkeleton rows={8} cols={8} /> : error ? <ErrorState message={error.message} onRetry={() => reload()} /> : !data?.rows.length ? (
          <EmptyState icon={Trophy} title={data?.totalRanked ? "No students match these filters" : "No results yet"} description="Ranks appear when students submit this examination." />
        ) : (
          <Table scrollClassName="max-h-[calc(100dvh-320px)] min-h-64 overflow-auto">
            <THead className="sticky top-0 z-10"><TR><TH className="w-16 text-right">Rank</TH><TH>Name</TH><TH>Roll / Enrollment</TH><TH>Category</TH><TH>Branch · Year</TH><TH className="text-right">Marks</TH><TH className="text-right">%</TH><TH>Result</TH><TH /></TR></THead>
            <TBody>
              {data.rows.map((r) => (
                <TR key={r.attemptId} data-testid="ranking-row" className={cn(r.rank <= 3 && "bg-accent-soft/20")}>
                  <TD className="text-right text-base font-bold tabular-nums">{r.rank <= 3 ? <span className="inline-flex items-center gap-1">{r.rank === 1 && <Medal className="size-4 text-accent" />}{r.rank}</span> : r.rank}</TD>
                  <TD><p className="font-medium">{r.name}</p><p className="text-xs text-muted-foreground">{r.email}</p></TD>
                  <TD className="whitespace-nowrap font-mono text-xs">{r.enrollmentNumber || r.studentCode}</TD>
                  <TD><Badge variant="outline">{r.category}</Badge></TD>
                  <TD className="whitespace-nowrap text-xs">{r.branch || r.year ? `${r.branch}${r.branch && r.year ? " · " : ""}${r.year}` : "—"}</TD>
                  <TD className="text-right font-semibold tabular-nums">{r.score}<span className="font-normal text-muted-foreground">/{r.maxScore}</span></TD>
                  <TD className="text-right tabular-nums">{formatPercent(r.percentage)}</TD>
                  <TD><PassBadge passed={r.passed} /></TD>
                  <TD className="text-right"><Button asChild size="xs" variant="ghost"><Link href={`/admin/students/${r.studentId}`} data-testid="ranking-details">Details</Link></Button></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
