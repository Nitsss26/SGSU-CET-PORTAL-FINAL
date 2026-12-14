"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { PageHeader } from "@/components/layout/page-header";
import { ChartCard } from "@/components/charts/charts";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { bestWorstInsight, difficultyInsight, distributionInsight, participationInsight } from "@/lib/chart-insights";
import { ExamAnalyticsBody, type ExamAnalyticsData } from "./exam-analytics";

const DIFF_FILL: Record<string, string> = { Easy: "var(--diff-easy)", Medium: "var(--diff-medium)", Hard: "var(--diff-hard)" };

interface Dash {
  participation: { date: string; started: number; completed: number }[];
  scoreDistribution: { range: string; count: number }[];
  subjectPerformance: { subject: string; averagePercentage: number; accuracy: number }[];
  difficultyAccuracy: { difficulty: string; accuracy: number }[];
  averageByExam: { exam: string; averagePercentage: number }[];
}

export function AnalyticsPage({ initialExamId = "" }: { initialExamId?: string }) {
  const dash = useApi<Dash>("/api/admin/dashboard");
  const exams = useApi<{ items: { id: string; title: string; status: string }[] }>("/api/admin/exams?status=all&pageSize=100");
  const [examId, setExamId] = useState(initialExamId);
  const examData = useApi<ExamAnalyticsData>(examId ? `/api/admin/exams/${examId}/analytics` : null);
  const published = (exams.data?.items ?? []).filter((e) => e.status !== "draft");
  const shortDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const participation = (dash.data?.participation ?? []).map((p) => ({ ...p, date: shortDate(p.date) }));
  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" description="See how students are doing overall, or pick one exam to see its results in detail." breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Analytics" }]} />
      {dash.error ? <Card><ErrorState message={dash.error.message} onRetry={() => dash.reload()} /></Card> : !dash.data ? <Skeleton className="h-72" /> : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Daily exam activity" description="How many students started and finished an exam each day (last 30 days)" type="line" data={participation} xKey="date" xLabel="Date" yLabel="Number of students" series={[{ key: "started", label: "Started", slot: 1 }, { key: "completed", label: "Finished", slot: 2 }]} insight={participationInsight(participation)} />
            <ChartCard title="Average marks per exam" description="Recent exams, average marks out of 100" horizontal data={dash.data.averageByExam} xKey="exam" xLabel="Exam" yLabel="Average marks (%)" series={[{ key: "averagePercentage", label: "Average marks" }]} unit="%" yMax={100} insight={bestWorstInsight(dash.data.averageByExam, "exam", "averagePercentage", "exam")} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="How students scored" description="Number of students in each marks range" data={dash.data.scoreDistribution} xKey="range" xLabel="Marks range" yLabel="Number of students" series={[{ key: "count", label: "Students" }]} insight={distributionInsight(dash.data.scoreDistribution)} />
            <ChartCard title="Correct answers by subject" description="Out of 100 answers given, how many were correct" data={dash.data.subjectPerformance} xKey="subject" xLabel="Subject" yLabel="Correct answers (%)" series={[{ key: "accuracy", label: "Correct" }]} unit="%" yMax={100} insight={bestWorstInsight(dash.data.subjectPerformance, "subject", "accuracy", "subject")} />
            <ChartCard title="Easy vs hard questions" description="Out of 100 answers, how many were correct" data={dash.data.difficultyAccuracy} xKey="difficulty" xLabel="Question level" yLabel="Correct answers (%)" cellColor={(r) => DIFF_FILL[String(r.difficulty)]} series={[{ key: "accuracy", label: "Correct" }]} unit="%" yMax={100} insight={difficultyInsight(dash.data.difficultyAccuracy)} />
          </div>
        </>
      )}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Field label="Analyse a specific exam" htmlFor="exam-pick" className="w-full max-w-md">
            <Select id="exam-pick" value={examId} onChange={(e) => setExamId(e.target.value)}><option value="">Select an exam…</option>{published.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</Select>
          </Field>
        </CardContent>
      </Card>
      {examId ? (examData.loading && !examData.data ? <Skeleton className="h-80" /> : examData.error ? <Card><ErrorState message={examData.error.message} /></Card> : examData.data && <ExamAnalyticsBody data={examData.data} />) : <Card><EmptyState icon={BarChart3} title="Choose an exam" description="See score distribution, subject and difficulty performance, and the most difficult questions." /></Card>}
    </div>
  );
}
