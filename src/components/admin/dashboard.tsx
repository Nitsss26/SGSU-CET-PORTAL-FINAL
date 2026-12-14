"use client";

import { DIFFICULTY_CLASSES } from "@/lib/difficulty";

import Link from "next/link";
import { Activity, ArrowRight, BadgeCheck, BadgePercent, CalendarDays, CalendarRange, IndianRupee, ClipboardList, FileQuestion, GraduationCap, PlusCircle, Target, Upload, Users } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { MoneyStat, rupees, type PaymentTotals } from "@/components/admin/cet-payments";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { LOCKED_ENTRANCE_SUBJECTS, SUBJECTS } from "@/lib/constants";
import { ChartCard } from "@/components/charts/charts";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ExamStatusBadge } from "@/components/shared/status";
import { formatDuration, formatPercent, formatRelative } from "@/lib/utils";
import { dashboardSummary } from "@/lib/chart-insights";
import { Info } from "lucide-react";


interface Dashboard {
  cards: { students: number; questions: number; exams: number; activeExams: number; completedExams: number; publishedExams: number; draftExams: number; attempts: number; averageScore: number | null; passPercentage: number | null };
  participation: { date: string; started: number; completed: number }[];
  scoreDistribution: { range: string; count: number }[];
  subjectPerformance: { subject: string; averagePercentage: number; accuracy: number }[];
  difficultyAccuracy: { difficulty: string; accuracy: number }[];
  averageByExam: { exam: string; averagePercentage: number }[];
  recentExams: { id: string; title: string; totalQuestions: number; durationMinutes: number; status: string; participants?: number; completed?: number; avgPercentage?: number | null }[];
  recentStudents: { id: string; fullName: string; email: string; studentId: string; institutionName: string; createdAt: string }[];
}

export function AdminDashboard() {
  const { data, error, loading, reload } = useApi<Dashboard>("/api/admin/dashboard");
  const qstats = useApi<{ total: number; bySubject: Record<string, number>; breakdown: { subject: string; difficulty: string; count: number }[] }>("/api/admin/questions/stats");
  const header = (
    <PageHeader
      title="Examination Dashboard"
      description="Manage assessments, monitor participation, and review student performance."
    />
  );
  if (error) return <>{header}<Card><ErrorState message={error.message} onRetry={() => reload()} /></Card></>;
  const c = data?.cards;
  return (
    <div className="space-y-6">
      {header}
      <CetOverview />
      <PaymentsOverview />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {loading || !c ? (
          Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[86px]" />)
        ) : (
          <>
            <StatCard label="Registered students" value={c.students.toLocaleString("en-IN")} hint="Students who have signed up" icon={Users} tone="primary" href="/admin/students" />
            <StatCard label="Questions in bank" value={c.questions.toLocaleString("en-IN")} hint="Ready to use in exams" icon={FileQuestion} tone="sky" href="/admin/questions" />
            <StatCard label="Total examinations" value={c.exams} hint={`${c.draftExams} being prepared · ${c.publishedExams} shared`} icon={ClipboardList} tone="indigo" href="/admin/exams" />
            <StatCard label="Exams open now" value={c.activeExams} hint="Students can take these now" icon={Activity} tone="success" href="/admin/monitoring" />
            <StatCard label="Finished examinations" value={c.completedExams} hint="Closed, no more attempts" icon={BadgeCheck} tone="teal" />
            <StatCard label="Exams taken" value={c.attempts.toLocaleString("en-IN")} hint="Total attempts by students" icon={Target} tone="rose" />
            <StatCard label="Average score" value={formatPercent(c.averageScore)} hint="Typical marks a student gets" icon={Target} tone="accent" />
            <StatCard label="Pass rate" value={formatPercent(c.passPercentage)} hint="Attempts that cleared the pass mark" icon={BadgeCheck} tone="amber" />
          </>
        )}
      </div>

      {c && data && (
        <Card data-testid="plain-summary">
          <CardContent className="flex gap-3 pt-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent-soft-foreground"><Info className="size-[18px]" aria-hidden /></span>
            <div>
              <p className="text-[14.5px] font-semibold">At a glance</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[13.5px] text-muted-foreground">
                {dashboardSummary({ ...c, subjects: data.subjectPerformance }).map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        <Card>
          <CardHeader><CardTitle>Question bank overview</CardTitle><Button asChild variant="ghost" size="sm"><Link href="/admin/questions">Open question bank</Link></Button></CardHeader>
          <CardContent>
            {!qstats.data ? <Skeleton className="h-40" /> : (
              <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {SUBJECTS.filter((sub) => !(LOCKED_ENTRANCE_SUBJECTS as string[]).includes(sub)).map((sub) => {
                  const rows = qstats.data!.breakdown.filter((b) => b.subject === sub);
                  const d = (k: string) => rows.filter((b) => b.difficulty === k).reduce((a, b) => a + b.count, 0);
                  const n = qstats.data!.bySubject[sub] ?? 0;
                  return (
                    <li key={sub}>
                      <Link href={`/admin/questions?subject=${encodeURIComponent(sub)}`} className="block rounded-md p-1 hover:bg-muted/50">
                        <span className="flex items-baseline justify-between gap-2"><span className="text-[14.5px] font-medium">{sub}</span><span className="text-sm font-semibold tabular-nums">{n.toLocaleString("en-IN")}</span></span>
                        <span className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                          {n > 0 && (["Easy", "Medium", "Hard"] as const).map((k) => <span key={k} className={DIFFICULTY_CLASSES[k].solid} style={{ width: `${(d(k) / n) * 100}%` }} />)}
                        </span>
                        <span className="mt-1 flex gap-3 text-xs tabular-nums"><span className={DIFFICULTY_CLASSES.Easy.text}>Easy {d("Easy")}</span><span className={DIFFICULTY_CLASSES.Medium.text}>Medium {d("Medium")}</span><span className={DIFFICULTY_CLASSES.Hard.text}>Hard {d("Hard")}</span></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Recent exams</CardTitle><Button asChild variant="ghost" size="sm"><Link href="/admin/exams">All exams</Link></Button></CardHeader>
          {loading || !data ? <TableSkeleton rows={5} /> : data.recentExams.length ? (
            <Table>
              <THead><TR><TH>Exam</TH><TH className="text-right">Questions</TH><TH>Duration</TH><TH className="text-right">Participants</TH><TH className="text-right">Completed</TH><TH className="text-right">Avg score</TH><TH>Status</TH><TH /></TR></THead>
              <TBody>
                {data.recentExams.map((e) => (
                  <TR key={e.id}>
                    <TD className="max-w-[220px] truncate font-medium">{e.title}</TD>
                    <TD className="text-right tabular-nums">{e.totalQuestions}</TD>
                    <TD className="whitespace-nowrap">{formatDuration(e.durationMinutes)}</TD>
                    <TD className="text-right tabular-nums">{e.participants ?? 0}</TD>
                    <TD className="text-right tabular-nums">{e.completed ?? 0}</TD>
                    <TD className="text-right tabular-nums">{formatPercent(e.avgPercentage)}</TD>
                    <TD><ExamStatusBadge status={e.status} /></TD>
                    <TD className="text-right"><Button asChild variant="ghost" size="xs"><Link href={`/admin/exams/${e.id}`}>Open</Link></Button></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : <EmptyState icon={ClipboardList} title="No exams yet" description="Import and verify questions, then create your first exam." action={<Button asChild size="sm"><Link href="/admin/exams/new">Create exam</Link></Button>} />}
        </Card>
        <Card>
          <CardHeader><CardTitle>Recent registrations</CardTitle><Button asChild variant="ghost" size="sm"><Link href="/admin/students">All students</Link></Button></CardHeader>
          {loading || !data ? <TableSkeleton rows={5} cols={2} /> : data.recentStudents.length ? (
            <ul className="divide-y">
              {data.recentStudents.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/students/${s.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-muted/40">
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-medium">{s.fullName}</p>
                      <p className="truncate text-xs text-muted-foreground">{s.institutionName || s.email}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(s.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Users} title="No students yet" description="Students appear here after they sign up from an exam link." />}
        </Card>
      </div>

      <section aria-labelledby="quick-actions-title">
        <h2 id="quick-actions-title" className="mb-3 text-lg font-semibold">Quick actions</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="quick-actions">
          {[
            { href: "/admin/exams/new", icon: PlusCircle, label: "Create new examination", text: "Quick, template or custom", tone: "bg-primary text-primary-foreground", ring: "hover:border-primary" },
            { href: "/admin/import/upload", icon: Upload, label: "Import questions", text: "CSV, JSON or API", tone: "bg-accent text-white", ring: "hover:border-accent" },
            { href: "/admin/students", icon: Users, label: "View students", text: "Registered accounts", tone: "bg-info text-white", ring: "hover:border-info" },
            { href: "/admin/exams?status=active", icon: Activity, label: "Active examinations", text: "Share, monitor, results", tone: "bg-success text-white", ring: "hover:border-success" },
          ].map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className={`group flex cursor-pointer items-center gap-3 rounded-xl border-2 bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring ${a.ring}`}
            >
              <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${a.tone}`}><a.icon className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold group-hover:underline">{a.label}</span><span className="block text-xs text-muted-foreground">{a.text}</span></span>
              <ArrowRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground" aria-hidden />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

interface CetSummary {
  totals: { entrances: number; registrations: number; paid: number; pending: number; failed: number; technical: number; nonTechnical: number; slots: number; upcomingSlots: number; submitted: number };
  daily: { date: string; registrations: number; paid: number }[];
  byCourse: { course: string; technical: number; nonTechnical: number }[];
  bySlot: { slot: string; booked: number; available: number }[];
}

/** Colourful SGSU CET overview with three entrance-examination charts. */
function CetOverview() {
  const { data, loading } = useApi<CetSummary>("/api/admin/cet/summary");
  const t = data?.totals;
  const tiles = t
    ? [
        { label: "CET registrations", value: t.registrations, hint: `${t.entrances} entrance exam(s)`, cls: "from-[#4D277D] to-[#7b4bb8]", href: "/admin/entrance/registrations" },
        { label: "Payments successful", value: t.paid, hint: `${t.pending} pending · ${t.failed} failed`, cls: "from-emerald-600 to-teal-500", href: "/admin/entrance/registrations" },
        { label: "Technical / Non-Technical", value: `${t.technical} / ${t.nonTechnical}`, hint: "Confirmed students by track", cls: "from-sky-600 to-indigo-500", href: "/admin/entrance/registrations" },
        { label: "Upcoming slots", value: t.upcomingSlots, hint: `${t.slots} slots in total`, cls: "from-[#E77B31] to-amber-500", href: "/admin/entrance" },
        { label: "CET exams submitted", value: t.submitted, hint: "Completed entrance attempts", cls: "from-rose-600 to-pink-500", href: "/admin/entrance" },
      ]
    : [];
  return (
    <section aria-labelledby="cet-overview-title" className="space-y-4" data-testid="cet-overview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="cet-overview-title" className="flex items-center gap-2 text-lg font-semibold"><GraduationCap className="size-5 text-primary" /> SGSU CET · Entrance Examinations</h2>
        <Button asChild variant="ghost" size="sm"><Link href="/admin/entrance">All entrance examinations <ArrowRight /></Link></Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {loading || !t
          ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[96px]" />)
          : tiles.map((x) => (
              <Link key={x.label} href={x.href} className={`rounded-xl bg-gradient-to-br ${x.cls} p-4 text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md`}>
                <p className="text-[13px] font-medium text-white/85">{x.label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{x.value}</p>
                <p className="mt-0.5 text-xs text-white/80">{x.hint}</p>
              </Link>
            ))}
      </div>
      {data && t && (
        <div className="grid gap-4 md:grid-cols-2">
          <PieCard
            title="Payment status"
            description="All CET applications"
            testId="pie-payment"
            data={[
              { name: "Paid", value: t.paid, color: "#16a34a" },
              { name: "Pending", value: t.pending, color: "#E77B31" },
              { name: "Failed / cancelled", value: t.failed, color: "#e11d48" },
            ]}
          />
          <PieCard
            title="Technical vs Non-Technical"
            description="Confirmed students by examination track"
            testId="pie-track"
            data={[
              { name: "Technical", value: t.technical, color: "#4D277D" },
              { name: "Non-Technical", value: t.nonTechnical, color: "#0ea5e9" },
            ]}
          />
        </div>
      )}
      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="CET registrations per day" description="Applications and successful payments, last 14 days" type="line" data={data.daily} xKey="date" xLabel="Date" yLabel="Students" series={[{ key: "registrations", label: "Applications", slot: 1 }, { key: "paid", label: "Paid", slot: 2 }]} emptyText="No CET registrations yet" />
          <ChartCard title="Seats in upcoming slots" description="Booked and still available seats per slot" data={data.bySlot} xKey="slot" xLabel="Slot" yLabel="Seats" series={[{ key: "booked", label: "Booked", slot: 1 }, { key: "available", label: "Available", slot: 2 }]} emptyText="No upcoming slots" />
          <ChartCard title="Students by course" description="Confirmed registrations, Technical and Non-Technical" data={data.byCourse} xKey="course" xLabel="Course" yLabel="Students" series={[{ key: "technical", label: "Technical", slot: 1 }, { key: "nonTechnical", label: "Non-Technical", slot: 3 }]} emptyText="No confirmed registrations yet" />
        </div>
      )}
    </section>
  );
}

/** Donut chart with a legend; shows an empty state when every value is zero. */
function PieCard({ title, description, data, testId }: { title: string; description: string; data: { name: string; value: number; color: string }[]; testId: string }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <Card data-testid={testId}>
      <CardHeader className="pb-0">
        <div>
          <CardTitle>{title}</CardTitle>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-6 pt-2">
        {total === 0 ? (
          <p className="py-10 text-sm text-muted-foreground">No data yet</p>
        ) : (
          <div className="h-48 w-48 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={84} paddingAngle={2} stroke="var(--card)" strokeWidth={2}>
                  {data.map((d) => <Cell key={d.name} fill={d.color} />)}
                </Pie>
                <RTooltip formatter={(v) => [`${v} (${Math.round((Number(v) / total) * 100)}%)`, ""]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
        <ul className="space-y-2 text-sm">
          {data.map((d) => (
            <li key={d.name} className="flex items-center gap-2">
              <span className="size-3 rounded-sm" style={{ background: d.color }} aria-hidden />
              <span className="text-muted-foreground">{d.name}</span>
              <span className="ml-auto pl-4 font-semibold tabular-nums">{d.value}{total ? ` · ${Math.round((d.value / total) * 100)}%` : ""}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Money collected (totals from the Payments page). */
function PaymentsOverview() {
  const { data, loading } = useApi<{ totals: PaymentTotals }>("/api/admin/cet/payments");
  const t = data?.totals;
  return (
    <section aria-labelledby="payments-title" className="space-y-3" data-testid="dashboard-payments">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="payments-title" className="flex items-center gap-2 text-lg font-semibold"><IndianRupee className="size-5 text-primary" /> Payments</h2>
        <Button asChild variant="ghost" size="sm"><Link href="/admin/entrance/payments">See every payment <ArrowRight /></Link></Button>
      </div>
      {loading || !t ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[84px]" />)}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MoneyStat icon={IndianRupee} label="Total collected" value={rupees(t.amount)} sub={`${t.count} payments · live ${rupees(t.liveAmount)}`} tone="success" />
          <MoneyStat icon={CalendarDays} label="Today" value={rupees(t.todayAmount)} />
          <MoneyStat icon={CalendarRange} label="Last 7 days" value={rupees(t.weekAmount)} />
          <MoneyStat icon={BadgePercent} label="Discount given" value={rupees(t.discountGiven)} tone="warning" />
        </div>
      )}
    </section>
  );
}