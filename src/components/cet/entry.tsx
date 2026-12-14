"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { ENTRY_STATUS_LABEL, countdownParts, type EntryStatus } from "@/lib/cet";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Instructions, ReadinessCheck } from "@/components/cet/readiness";
import { PasswordInput } from "@/components/ui/password-input";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface Entry {
  examination: string; date: string; slot: string; startAt: string; endAt: string; reportingAt: string; durationMinutes: number; status: EntryStatus; serverNow: string;
  signedIn: boolean; wrongAccount: boolean; examPath: string | null; attemptInProgress: boolean;
}

const TITLE: Record<EntryStatus, string> = {
  upcoming: "Your Examination Is Scheduled",
  reporting: "Reporting Is Open",
  live: "Your Examination Is Live",
  completed: "Examination Completed",
  expired: "Your Examination Slot Has Ended",
};

/** Personalised examination link: schedule, live countdown (server time), secure login and entry. */
export function CetEntry({ token }: { token: string }) {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Entry>(`/api/public/cet/entry/${token}`, { pollMs: 30_000 });
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [v, setV] = useState({ fullName: "", loginId: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fetchedAt = useRef(0);

  useEffect(() => {
    if (!data) return;
    queueMicrotask(() => setOffset(new Date(data.serverNow).getTime() - Date.now()));
    fetchedAt.current = Date.now();
  }, [data]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // When the countdown crosses a boundary (reporting / live / ended), ask the server again.
  const liveStatus: EntryStatus | null = data
    ? data.status === "completed"
      ? "completed"
      : now + offset >= new Date(data.endAt).getTime()
        ? "expired"
        : now + offset >= new Date(data.startAt).getTime()
          ? "live"
          : now + offset >= new Date(data.reportingAt).getTime()
            ? "reporting"
            : "upcoming"
    : null;
  useEffect(() => {
    if (!data || !liveStatus || liveStatus === data.status || Date.now() - fetchedAt.current < 3000) return;
    fetchedAt.current = Date.now();
    void reload(true);
  }, [liveStatus, data, reload]);

  if (loading) return <Skeleton className="h-96" />;
  if (error) return <Card><ErrorState message={error.status === 404 ? "This examination link is not valid or has been replaced by a newer one." : error.message} /></Card>;
  const d = data!;
  const serverNow = now + offset;
  const start = new Date(d.startAt).getTime();
  // Status follows the server clock between polls.
  const status: EntryStatus = liveStatus ?? d.status;
  const c = countdownParts(start - serverNow);
  const tomorrow = status === "upcoming" && new Date(d.startAt).toDateString() === new Date(serverNow + 86_400_000).toDateString();

  async function signOut() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.reload();
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const r = await api<{ status: EntryStatus; examPath: string; redirect: string | null; mustChangePassword: boolean }>("/api/public/cet/entry-login", { method: "POST", json: { token, ...v } });
      if (r.redirect) window.location.assign(r.redirect);
      else if (r.mustChangePassword) router.push(`/cet/set-password?next=${encodeURIComponent(`/cet/exam/${token}`)}`);
      else {
        await reload(true);
        router.refresh();
      }
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card data-testid="cet-entry">
        <CardHeader>
          <p className="text-sm font-semibold text-accent">SGSU CET Entrance Portal</p>
          <CardTitle data-testid="entry-title">{tomorrow ? "Your Examination Starts Tomorrow" : TITLE[status]}</CardTitle>
          <CardDescription>
            <Badge variant={status === "live" ? "success" : status === "reporting" ? "warning" : status === "upcoming" ? "info" : "default"} data-testid="entry-status">{ENTRY_STATUS_LABEL[status]}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between border-b py-1.5"><dt className="text-muted-foreground">Examination</dt><dd className="font-medium">{d.examination}</dd></div>
            <div className="flex justify-between border-b py-1.5"><dt className="text-muted-foreground">Examination Date</dt><dd className="font-medium">{d.date}</dd></div>
            <div className="flex justify-between border-b py-1.5"><dt className="text-muted-foreground">Selected Slot</dt><dd className="font-medium">{d.slot}</dd></div>
            <div className="flex justify-between border-b py-1.5"><dt className="text-muted-foreground">Reporting Time</dt><dd className="font-medium">{new Date(d.reportingAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</dd></div>
          </dl>
          {(status === "upcoming" || status === "reporting") && (
            <div className="rounded-xl bg-primary-soft/50 p-4 text-center" data-testid="countdown">
              <p className="text-sm font-semibold">{status === "reporting" ? `Your Examination Begins at ${new Date(d.startAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : "Your Examination Starts In:"}</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums sm:text-3xl" data-testid="countdown-value">
                {String(c.days).padStart(2, "0")} Day : {String(c.hours).padStart(2, "0")} Hours : {String(c.minutes).padStart(2, "0")} Minutes : {String(c.seconds).padStart(2, "0")} Seconds
              </p>
            </div>
          )}
          {status === "expired" && <Alert variant="warning">Your examination slot has ended. Examination entry is no longer possible.</Alert>}
          {status === "completed" && <Alert variant="success">You have completed this examination. Your result appears in your dashboard when it is released.</Alert>}
          {d.wrongAccount && (
            <Alert variant="warning" title="Signed in with another account">
              <p>This examination link belongs to a different student. Open your own examination from your dashboard, or sign out and log in below.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button asChild size="sm"><a href="/student">Go to my dashboard</a></Button>
                <Button size="sm" variant="outline" onClick={() => void signOut()}>Sign out</Button>
              </div>
            </Alert>
          )}

          {!d.signedIn && (status === "upcoming" || status === "reporting" || status === "live") && (
            <form onSubmit={verify} className="space-y-3 rounded-lg border p-4" data-testid="entry-login">
              <p className="font-semibold">Examination Login</p>
              {err && <Alert variant="danger">{err}</Alert>}
              <Field label="Full Name" htmlFor="en-name"><Input id="en-name" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} autoComplete="name" /></Field>
              <Field label="Login ID or Email" htmlFor="en-login"><Input id="en-login" placeholder="SGSUCET2026… or your registered email" value={v.loginId} onChange={(e) => setV({ ...v, loginId: e.target.value })} autoComplete="username" /></Field>
              <Field label="Password" htmlFor="en-pass"><PasswordInput id="en-pass" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} autoComplete="current-password" /></Field>
              <Button type="submit" className="w-full" loading={busy}>{status === "reporting" ? "Login & Complete Readiness Check" : "Verify & Continue"}</Button>
            </form>
          )}
          {d.signedIn && status !== "expired" && status !== "completed" && (
            <div className="space-y-3">
              <Alert variant="success">Identity verified. {status === "upcoming" ? "You can read the instructions now; the examination opens at the start of your slot." : ""}</Alert>
              <Instructions />
              {(status === "reporting" || status === "live") && <ReadinessCheck documents />}
              <Button size="lg" className="w-full" disabled={status !== "live" || !d.examPath} onClick={() => d.examPath && router.push(d.examPath)} data-testid="enter-examination">
                {d.attemptInProgress ? "Resume Examination" : "Enter Examination"}
              </Button>
              {status !== "live" && <p className="text-center text-xs text-muted-foreground">Questions are released only at the start time.</p>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}