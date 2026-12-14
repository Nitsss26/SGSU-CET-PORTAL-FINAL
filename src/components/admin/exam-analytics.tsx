"use client";

import { useApi } from "@/hooks/use-api";
import { formatPercent } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { ChartCard } from "@/components/charts/charts";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { DifficultyBadge } from "@/components/shared/status";
import { MathText, previewText } from "@/components/question/math-text";
import { ExamNav } from "./exam-nav";
import { bestWorstInsight, difficultyInsight, distributionInsight } from "@/lib/chart-insights";

const DIFF_FILL: Record<string, string> = { Easy: "var(--diff-easy)", Medium: "var(--diff-medium)", Hard: "var(--diff-hard)" };

export interface ExamAnalyticsData {
  exam: { id: string; title: string; totalMarks: number; passingMarks: number };
  summary: { evaluated: number; averageScore: number | null; averagePercentage: number | null; medianPercentage: number | null; highestScore: number | null; lowestScore: number | null; passRate: number | null };
  scoreDistribution: { range: string; count: number }[];
  subjectPerformance: { subject: string; averagePercentage: number; accuracy: number }[];
  difficultyAccuracy: { difficulty: string; accuracy: number; attemptRate: number }[];
  questionStats: { number: number; subject: string; difficulty: string; preview: string; attempted: number; correct: number; accuracy: number | null }[];
}

export function ExamAnalyticsBody({ data }: { data: ExamAnalyticsData }) {
  const s = data.summary;
  const hardest = [...data.questionStats].filter((q) => q.accuracy !== null).sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0)).slice(0, 10);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Students checked" value={s.evaluated} hint="Results calculated" />
        <StatCard label="Average marks" value={s.averageScore ?? "—"} hint={`out of ${data.exam.totalMarks}`} />
        <StatCard label="Average %" value={formatPercent(s.averagePercentage)} hint="Typical score" />
        <StatCard label="Middle score" value={formatPercent(s.medianPercentage)} hint="Half scored above this" />
        <StatCard label="Highest marks" value={s.highestScore ?? "—"} hint="Top student" />
        <StatCard label="Lowest marks" value={s.lowestScore ?? "—"} hint="Bottom student" />
        <StatCard label="Pass rate" value={formatPercent(s.passRate)} hint="Students who passed" tone="success" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="How students scored" description="Number of students in each marks range" data={data.scoreDistribution} xKey="range" xLabel="Marks range" yLabel="Number of students" series={[{ key: "count", label: "Students" }]} insight={distributionInsight(data.scoreDistribution, data.exam.totalMarks ? Math.round((data.exam.passingMarks / data.exam.totalMarks) * 100) : 40)} />
        <ChartCard title="Marks by subject" description="Average marks students get in each subject, out of 100" data={data.subjectPerformance} xKey="subject" xLabel="Subject" yLabel="Average marks (%)" series={[{ key: "averagePercentage", label: "Average marks" }]} unit="%" yMax={100} insight={bestWorstInsight(data.subjectPerformance, "subject", "averagePercentage", "subject")} />
        <ChartCard title="Easy vs hard questions" description="Out of 100 answers, how many were correct" data={data.difficultyAccuracy} xKey="difficulty" xLabel="Question level" yLabel="Correct answers (%)" cellColor={(r) => DIFF_FILL[String(r.difficulty)]} series={[{ key: "accuracy", label: "Correct" }]} unit="%" yMax={100} insight={difficultyInsight(data.difficultyAccuracy)} />
      </div>
      <Card>
        <CardHeader><div><CardTitle>Questions students found hardest</CardTitle><CardDescription>The 10 questions with the fewest correct answers. Check whether these need clearer wording or more teaching.</CardDescription></div></CardHeader>
        {hardest.length ? (
          <Table>
            <THead><TR><TH>#</TH><TH>Question</TH><TH>Subject</TH><TH>Difficulty</TH><TH className="text-right">Answered by</TH><TH className="text-right">Got it right</TH><TH className="text-right">% correct</TH></TR></THead>
            <TBody>{hardest.map((q) => <TR key={q.number}><TD className="font-semibold">Q{q.number}</TD><TD className="max-w-md"><MathText text={previewText(q.preview, 200)} className="line-clamp-1 whitespace-normal" /></TD><TD>{q.subject}</TD><TD><DifficultyBadge difficulty={q.difficulty} /></TD><TD className="text-right tabular-nums">{q.attempted}</TD><TD className="text-right tabular-nums">{q.correct}</TD><TD className="text-right tabular-nums">{formatPercent(q.accuracy)}</TD></TR>)}</TBody>
          </Table>
        ) : <p className="px-5 py-8 text-center text-sm text-muted-foreground">Question statistics appear after attempts are evaluated.</p>}
      </Card>
    </div>
  );
}

export function ExamAnalytics({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<ExamAnalyticsData>(`/api/admin/exams/${id}/analytics`);
  return (
    <div className="space-y-5">
      <PageHeader title={data?.exam.title ?? "Exam analytics"} breadcrumbs={[{ label: "Exams", href: "/admin/exams" }, { label: data?.exam.title ?? "Exam", href: `/admin/exams/${id}` }, { label: "Analytics" }]}>
        <ExamNav id={id} active="analytics" published />
      </PageHeader>
      {loading && !data ? <Skeleton className="h-96" /> : error ? <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card> : data && <ExamAnalyticsBody data={data} />}
    </div>
  );
}
