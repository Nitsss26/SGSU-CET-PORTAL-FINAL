import { HEAD_TURN_SECONDS, HEAD_TURNS_FREE } from "@/lib/constants";
import { examEligibility } from "@/services/cet-access";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, Camera, Clock, FileQuestion, Mic, RefreshCcw, Save, ShieldAlert, Target, Timer } from "lucide-react";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getExamByToken } from "@/services/exam.service";

import { LIFECYCLE_LABEL, availabilityMessage, examLifecycle } from "@/lib/exam/lifecycle";
import { formatDateAndTime, formatInZone, UNIVERSITY_TIMEZONE } from "@/lib/timezone";
import { AvailabilityWatcher } from "@/components/exam/availability-watcher";
import { Attempt, Accommodation, registerExamVisit } from "@/models";
import { toAudience } from "@/lib/academic";
import { effectiveCameraMonitoring } from "@/services/attempt.service";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/states";
import { StartPanel } from "@/components/exam/start-panel";
import { formatDuration } from "@/lib/utils";
import { getBranding } from "@/services/system-settings.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  await connectDB();
  const exam = await getExamByToken((await params).token);
  return { title: exam?.title ?? "Exam" };
}

const STATE_BADGE = {
  active: "success",
  scheduled: "info",
  expired: "default",
  closed: "default",
  archived: "default",
  draft: "default",
} as const;

export default async function ExamLandingPage({ params }: { params: Promise<{ token: string }> }) {
  const { moduleName } = await getBranding();
  const { token } = await params;
  await connectDB();
  const exam = await getExamByToken(token);
  if (!exam) notFound();
  const user = await getSessionUser();
  const lifecycle = examLifecycle(exam);
  const tz = exam.timezone || UNIVERSITY_TIMEZONE;
  const message = availabilityMessage(lifecycle, formatDateAndTime(exam.startDate, tz));
  const s = exam.settings!.security!;
  const accForCamera = user?.role === "STUDENT" ? await Accommodation.findOne({ examId: exam._id, studentId: user.id }).select("status requestCamera").lean() : null;
  const cm = effectiveCameraMonitoring(exam.settings?.cameraMonitoring, accForCamera);
  const next = `/exam/${token}`;

  let attempt: { id: string; status: string } | null = null;
  let accommodation = null;
  let notEligible: string | null = null;
  if (user?.role === "STUDENT") {
    const a = await Attempt.findOne({ examId: exam._id, studentId: user.id, isCurrent: true }).select("status").lean();
    const elig = await examEligibility(exam, toAudience(exam.audience), user.id, { requireVerified: !!exam.settings?.security?.requireVerifiedStudent });
    // An attempt already started (when the student was eligible) can always be resumed and reviewed.
    if (!elig.eligible && !a) notEligible = elig.reason;
    else await registerExamVisit(exam._id, user.id);
    attempt = a ? { id: String(a._id), status: a.status } : null;
    const acc = await Accommodation.findOne({ examId: exam._id, studentId: user.id }).lean();
    accommodation = acc ? { status: acc.status, camera: acc.requestCamera, microphone: acc.requestMicrophone, fullscreen: acc.requestFullscreen, adminNote: acc.adminNote } : null;
  }

  // Short, plain rules. Every number comes from this exam's own settings.
  const dur = formatDuration(exam.durationMinutes);
  const warnList = [
    s.fullscreen && s.fullscreenExitWarnings !== false ? "leaving fullscreen" : null,
    s.tabSwitchWarnings ? "switching to another tab or app" : null,
    s.focusLossWarnings ? "clicking outside the exam window" : null,
    cm.enabled && cm.facePresenceDetection && cm.visibilityWarnings && cm.countTowardSharedLimit ? `face not visible for more than ${cm.faceAbsenceGraceSeconds} seconds` : null,
    s.microphone && s.soundMonitoring ? "talking or loud sound for 3+ seconds (from the 4th time)" : null,
    cm.enabled && cm.headOrientationMonitoring ? `turning your head away (from the ${HEAD_TURNS_FREE + 1}${["th", "st", "nd", "rd"][HEAD_TURNS_FREE + 1] ?? "th"} time)` : null,
  ].filter(Boolean) as string[];
  const rules: { icon: React.ElementType; title: string; text: string }[] = [
    { icon: Timer, title: "Time", text: `${dur}. The timer keeps running even if you close or refresh the page.` },
    {
      icon: CalendarClock,
      title: "Start window",
      text: exam.hardEndAt ? `Every attempt ends at ${formatInZone(exam.hardEndAt, tz)} at the latest.` : `Start before ${formatInZone(exam.endDate, tz)}. Once you start, you get the full ${dur}.`,
    },
    { icon: Target, title: "Marking", text: `+${exam.marking?.correct ?? 4} correct, ${exam.marking?.incorrect ? `−${exam.marking.incorrect}` : "0"} wrong, ${exam.marking?.unanswered ?? 0} unanswered.` },
    {
      icon: Save,
      title: "Saving and internet",
      text: s.networkPolicy === "auto_submit" ? `Answers save automatically. If you are offline for more than ${s.networkGraceSeconds ?? 30} seconds, the exam is submitted with your saved answers.` : "Answers save automatically. If the internet drops, keep working; answers sync when it returns.",
    },
  ];
  if (warnList.length)
    rules.push({
      icon: ShieldAlert,
      title: `Warnings (limit ${s.maxWarnings})`,
      text: `One warning count for: ${warnList.join(", ")}. ${s.terminateOnMaxWarnings ? `At ${s.maxWarnings} warnings the exam is submitted automatically.` : "Warnings are reported to the CET Entrance Cell."}`,
    });
  if (cm.enabled && cm.headOrientationMonitoring)
    rules.push({ icon: Camera, title: "Head turns", text: `Looking left or right for more than ${HEAD_TURN_SECONDS} seconds counts as a head turn. The first ${HEAD_TURNS_FREE} are reminders only (each tells you how many are left). From the ${HEAD_TURNS_FREE + 1}th time, each head turn is a warning. Looking down to think or write is fine.` });
  if (cm.enabled || s.camera) rules.push({ icon: Camera, title: "Camera", text: "Keep your face clearly visible. Nothing is recorded or uploaded, and no face recognition is used." });
  if (s.microphone) rules.push({ icon: Mic, title: "Bluetooth earphones", text: "Bluetooth earphones, earbuds and headsets are not allowed: disconnect them before starting. Connecting one during the exam is a warning. Wired earphones are fine." });
  if (s.microphone) rules.push({ icon: Mic, title: "Microphone", text: s.soundMonitoring ? "Only the sound level is checked on your device; nothing is recorded. Talking or loud sound for 3 seconds or more: the first 3 times are reminders (each tells you how many are left); from the 4th time, each one is a warning." : "Only the sound level is checked on your device. Nothing is recorded." });
  const offRules = [s.camera && s.cameraDisconnectPolicy === "auto_submit" ? `camera ${s.cameraGraceSeconds ?? 5}` : null, s.microphone && s.microphoneDisconnectPolicy === "auto_submit" ? `microphone ${s.microphoneGraceSeconds ?? 5}` : null].filter(Boolean) as string[];
  if (offRules.length) rules.push({ icon: ShieldAlert, title: "Keep devices on", text: `If the ${offRules.map((x) => x.split(" ")[0]).join(" or ")} is off for more than ${[...new Set(offRules.map((x) => x.split(" ")[1]))].join("/")} seconds, the exam is submitted with your saved answers.` });
  if (s.watermark !== false) rules.push({ icon: ShieldAlert, title: "Watermark", text: "Your name and roll number appear faintly behind the questions. Do not share the questions." });
  if (s.camera || s.microphone || s.networkPolicy === "auto_submit") rules.push({ icon: ShieldAlert, title: "Technical problem?", text: "Power, internet or device failures are not misconduct. Contact the CET Entrance Cell; your attempt can be restored." });
  if (s.oneAttempt) rules.push({ icon: RefreshCcw, title: "One attempt", text: "You can take this exam only once. Opening the link again resumes your attempt." });

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Portal home">
            <Logo height={30} />
          </Link>
          <div className="flex items-center gap-2">
            {user ? (
              <span className="inline text-[14.5px] text-muted-foreground max-sm:hidden">
                Signed in as <span className="font-medium text-foreground">{user.fullName}</span>
              </span>
            ) : (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link>
              </Button>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={STATE_BADGE[lifecycle]}>{lifecycle === "active" ? "Open now" : LIFECYCLE_LABEL[lifecycle]}</Badge>
              {exam.category && <Badge variant="outline">{exam.category}</Badge>}
              {exam.academicLevel && <Badge variant="outline">{exam.academicLevel}</Badge>}
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent" data-testid="exam-module-name">{moduleName}</p>
            <h1 className="text-2xl font-semibold tracking-tight">{exam.title}</h1>
            {exam.description && <p className="max-w-2xl whitespace-pre-line text-sm text-muted-foreground">{exam.description}</p>}
          </div>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: FileQuestion, label: "Questions", value: exam.totalQuestions },
              { icon: Clock, label: "Duration", value: formatDuration(exam.durationMinutes) },
              { icon: Target, label: "Total marks", value: exam.totalMarks },
              { icon: Target, label: "Passing marks", value: exam.passingMarks || "—" },
            ].map((i) => (
              <div key={i.label} className="rounded-lg border bg-card p-3.5">
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <i.icon className="size-3.5" /> {i.label}
                </dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{i.value}</dd>
              </div>
            ))}
          </dl>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-4 text-muted-foreground" /> Exam window
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-[14.5px] sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Opens</p>
                <p className="font-medium" data-testid="window-start">{formatInZone(exam.startDate, tz)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Stops accepting new attempts</p>
                <p className="font-medium" data-testid="window-end">{formatInZone(exam.endDate, tz)}</p>
              </div>
              <p className="text-xs text-muted-foreground sm:col-span-2">
                {exam.hardEndAt
                  ? "Hard end time: attempts still running at the closing time are submitted automatically."
                  : "Attempts already started continue for their full duration after the start window closes."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Instructions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {exam.instructions && <p className="whitespace-pre-line text-sm leading-relaxed">{exam.instructions}</p>}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" /> Exam basics</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-warning" /> Monitoring – read carefully</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-success" /> Help</span>
              </div>
              <ol className="space-y-2">
                {rules.map((r, i) => {
                  const t = RULE_TONE[ruleTone(r.title)];
                  return (
                    <li key={i} className={`flex gap-3 rounded-lg border border-l-4 p-3 text-[14.5px] leading-relaxed ${t.border} ${i % 2 ? "bg-muted/50" : "bg-card"}`}>
                      <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${t.iconBg}`}><r.icon className={`size-4 ${t.icon}`} aria-hidden /></span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-semibold text-foreground">
                          <span className="text-xs font-medium tabular-nums text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                          {r.title}
                        </span>
                        <span className="text-muted-foreground">{r.text}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="text-xs text-muted-foreground">
                Browser-based monitoring records technical events only (such as leaving fullscreen). These events are reviewed by the CET Entrance Cell and are not, on their own, treated as proof of misconduct.
              </p>
            </CardContent>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>{user?.role === "STUDENT" ? "Begin your exam" : "Get started"}</CardTitle>
            </CardHeader>
            <CardContent>
              {!user ? (
                <div className="space-y-3">
                  <p className="text-[14.5px] text-muted-foreground">Create your student account once, then use it for this and every future SGSU assessment. You will return to this exam after signing in.</p>
                  <Button asChild className="w-full" size="lg">
                    <Link href="/cet/register">Register for CET</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/login?next=${encodeURIComponent(next)}`}>I already have an account</Link>
                  </Button>
                </div>
              ) : user.role !== "STUDENT" ? (
                <Alert variant="info" title="Administrator preview">
                  You are signed in as an administrator. Students see their start panel here.
                </Alert>
              ) : notEligible ? (
                <Alert variant="warning" title="Not assigned to you">
                  <span data-testid="eligibility-message">{notEligible}</span>
                </Alert>
              ) : lifecycle === "scheduled" && attempt?.status !== "in_progress" ? (
                <div className="space-y-3">
                  <Alert variant="info" title="Not open yet">
                    <span data-testid="availability-message">{message}</span>
                  </Alert>
                  <AvailabilityWatcher token={token} startsAt={new Date(exam.startDate).toISOString()} />
                </div>
              ) : (lifecycle === "expired" || lifecycle === "closed" || lifecycle === "archived") && !attempt ? (
                <Alert variant="warning" title={lifecycle === "closed" ? "Examination closed" : "Examination expired"}>
                  <span data-testid="availability-message">{message}</span>
                </Alert>
              ) : (
                <StartPanel token={token} security={{ fullscreen: s.fullscreen, camera: s.camera, microphone: s.microphone }} cameraMonitoring={cm.enabled ? cm : null} accommodation={accommodation} attempt={attempt} />
              )}
            </CardContent>
          </Card>
        </aside>
      </main>
    </div>
  );
}

/** Colour group of an instruction: basics (purple), monitoring rules (amber, read carefully) or help (green). */
type RuleTone = "basic" | "monitor" | "help";
function ruleTone(title: string): RuleTone {
  if (/technical problem/i.test(title)) return "help";
  if (/warning|head|camera|bluetooth|microphone|keep devices|watermark|one attempt|fullscreen|tab/i.test(title)) return "monitor";
  return "basic";
}
const RULE_TONE: Record<RuleTone, { border: string; iconBg: string; icon: string }> = {
  basic: { border: "border-l-primary", iconBg: "bg-primary-soft", icon: "text-primary dark:text-primary-soft-foreground" },
  monitor: { border: "border-l-warning", iconBg: "bg-warning-soft", icon: "text-warning" },
  help: { border: "border-l-success", iconBg: "bg-success-soft", icon: "text-success" },
};