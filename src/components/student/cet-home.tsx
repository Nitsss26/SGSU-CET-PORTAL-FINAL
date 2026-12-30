"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarCheck, CheckCircle2, Clock, GraduationCap, LifeBuoy, Lock, Pencil, PlayCircle, Ticket, TicketPercent, UserRound, X } from "lucide-react";
import { api, type ApiError } from "@/lib/client-api";
import { buildTrackingPayload, markConversionOnce, trackEvent } from "@/lib/analytics";
import { useApi } from "@/hooks/use-api";
import { countdownParts } from "@/lib/cet";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, ErrorState } from "@/components/ui/states";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/label";
import { Input, Select } from "@/components/ui/input";
import { Instructions, ReadinessCheck } from "@/components/cet/readiness";
import { PayPanel } from "@/components/cet/payment";
import { CetNotice } from "@/components/student/result-view";

interface App {
  id: string; applicationNumber: string; course: string; branch: string; examination: string; category: string; date: string; slot: string; durationMinutes: number;
  status: string; startAt: string | null; endAt: string | null; examPath: string | null; attemptId: string | null; completed: boolean; inProgress: boolean;
  result: { score: number; max: number; percentage: number } | null; resultNotice: string | null; requireDocuments: boolean; documentsReady: boolean;
}
interface Fee { originalAmount: number; discountPercent: number; discountAmount: number; taxPercent?: number; taxAmount?: number; finalAmount: number; couponCode?: string | null }
interface Booking {
  registration: {
    id: string; applicationNumber: string; fullName: string; fatherName: string; motherName: string; dateOfBirth: string; gender: string; email: string; mobile: string;
    address: { line?: string; city?: string; district?: string; state?: string; pin?: string }; qualification: string; academic: Record<string, string>; loginId: string | null;
    courseId: string; course: string; branch: string; branches: string[]; category: string; status: string; paymentStatus: string; slotStatus: string; createdAt: string;
    courseChanges: { from: string; to: string; at: string }[];
  };
  canEditCourse: boolean;
  courses: { id: string; name: string; category: string; branches: string[] }[];
  exams: ({ id: string; title: string; category: string; durationMinutes: number; totalQuestions: number; slots: { id: string; date: string; dateLabel: string; label: string; available: number | null }[] } & Fee)[];
  selected: ({ examination: string; category: string; entranceExamId: string; slotId: string; date: string; slot: string; startAt: string; durationMinutes: number; reservationExpiresAt: string | null } & Fee) | null;
  coupon: { code: string; percent: number; adminPercent: number; appliesHere: boolean; auto: boolean } | null;
  adminDiscountPercent: number;
  paymentMode: "mock" | "razorpay" | "cashfree" | "disabled";
  serverNow: string;
}
type CetData = { applications: App[]; booking: Booking | null; serverNow: string };

function useServerClock(serverNow?: string) {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (serverNow) queueMicrotask(() => setOffset(new Date(serverNow).getTime() - Date.now()));
  }, [serverNow]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now + offset;
}

const SLOT_STATUS: Record<string, { label: string; variant: "success" | "warning" | "outline" | "info" }> = {
  confirmed: { label: "Confirmed", variant: "success" },
  reserved: { label: "Reserved – pay to confirm", variant: "info" },
  confirmation_pending: { label: "Confirmation pending", variant: "warning" },
  not_booked: { label: "Not Booked", variant: "outline" },
};

/**
 * Student home in SGSU CET mode. Before booking: registration status, profile and "Continue Examination Booking".
 * After a confirmed booking: the examination card with a live countdown (server time), readiness checks and
 * Start Examination at the slot start; afterwards "Already appeared" with the score.
 */
export function CetStudentHome({ name }: { name: string }) {
  const { data, error, loading, reload } = useApi<CetData>("/api/student/cet", { pollMs: 60_000 });
  const t = useServerClock(data?.serverNow);
  if (loading && !data) return <Skeleton className="h-72" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  const apps = data?.applications ?? [];
  const b = data?.booking ?? null;
  const pendingBooking = b && b.registration.status !== "confirmed" ? b : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5" data-testid="cet-applications">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">Welcome, {name.split(" ")[0]}</h1>
        <p className="text-sm text-muted-foreground">Your SGSU CET examination.</p>
      </div>
      {pendingBooking && <BookingSummary b={pendingBooking} />}
      {!apps.length && !b && <Alert variant="info" title="No registration found">You do not have an SGSU CET registration. <Link className="underline" href="/cet/register">Register for SGSU CET</Link></Alert>}
      {apps.map((a) => <ExamCard key={a.id} a={a} t={t} />)}
      <div className="flex justify-center">
        <Button asChild variant="outline" size="sm"><Link href="/student/support" data-testid="my-support-link"><LifeBuoy /> My Support Requests</Link></Button>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-3 border-b py-1.5 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="break-words text-right font-medium">{v}</dd></div>;
}

/** Only examinations that still have a bookable slot (future, with a free seat) are shown to the student. */
function openExams<T extends { slots: { available: number | null }[] }>(exams: T[]) {
  return exams.filter((e) => e.slots.some((s) => s.available === null || s.available > 0));
}

/** Before the booking is confirmed: status, primary booking card and the student's (locked) details. */
function BookingSummary({ b }: { b: Booking }) {
  const r = b.registration;
  const exam = openExams(b.exams)[0];
  const ss = SLOT_STATUS[r.slotStatus] ?? SLOT_STATUS.not_booked;
  return (
    <div className="space-y-4" data-testid="booking-summary">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Registration Status</p><p className="mt-1"><Badge variant="success">Completed</Badge></p></div>
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Payment Status</p><p className="mt-1"><Badge variant={r.paymentStatus === "successful" ? "success" : "warning"}>{r.paymentStatus === "successful" ? "Successful" : "Pending"}</Badge></p></div>
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Examination Slot</p><p className="mt-1" data-testid="slot-status"><Badge variant={ss.variant}>{ss.label}</Badge></p></div>
      </div>
      {r.status === "paid_slot_pending" ? (
        <Alert variant="warning" title="Payment received – slot confirmation pending">Your payment was received, but your slot could not be confirmed automatically. The CET Entrance Cell will confirm a slot and email you. You do not need to pay again.</Alert>
      ) : (
        <Card className="overflow-hidden border-t-[3px] border-t-accent" data-testid="complete-booking-card">
          <CardContent className="space-y-3 pt-5">
            <p className="flex items-center gap-2 text-lg font-semibold"><CalendarCheck className="size-5 text-primary dark:text-primary-soft-foreground" /> Complete Your Examination Booking</p>
            <p className="text-sm text-muted-foreground">Your registration has been saved successfully. Please review your preferred course, select an examination date and slot, and complete the examination fee payment.</p>
            {exam && (
              <p className="text-sm">
                <span className="text-muted-foreground">Available examination:</span> <strong>{exam.title}</strong> · Fee {exam.discountPercent ? <><s className="text-muted-foreground">₹{exam.originalAmount}</s> <strong>₹{exam.finalAmount}</strong></> : <strong>₹{exam.finalAmount}</strong>} · {[...new Set(exam.slots.map((s) => s.dateLabel))].join(", ") || "No dates open"}
              </p>
            )}
            {!exam && <p className="text-sm text-warning">No {r.category} entrance examination is open for booking for {r.course} right now. Please check again later.</p>}
            <Button asChild size="lg" className="w-full sm:w-auto" data-testid="continue-booking"><Link href="/student/booking">Continue Examination Booking <ArrowRight /></Link></Button>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserRound className="size-4" /> My Profile & Academic Details</CardTitle><CardDescription>Submitted details are locked. Only your preferred course and branch can be changed (before booking).</CardDescription></CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 sm:grid-cols-2" data-testid="my-profile">
            <Row k="Application Number" v={r.applicationNumber} />
            <Row k="Login ID" v={<span className="font-mono">{r.loginId}</span>} />
            <Row k="Full Name" v={r.fullName} />
            <Row k="Father's Name" v={r.fatherName} />
            <Row k="Date of Birth" v={r.dateOfBirth} />
            <Row k="Email" v={r.email} />
            <Row k="Mobile" v={r.mobile} />
            <Row k="Address" v={[r.address.line, r.address.city, r.address.state, r.address.pin].filter(Boolean).join(", ")} />
            <Row k="Qualification" v={r.qualification} />
            <Row k="School" v={r.academic.schoolName || "—"} />
            <Row k="Board / Stream" v={`${r.academic.board || "—"} / ${r.academic.stream || "—"}`} />
            <Row k={r.qualification.startsWith("12th Appearing") ? "Appearing Year" : "Passing Year"} v={r.academic.passingYear || "—"} />
            <Row k="Preferred Course" v={r.course} />
            <Row k="Preferred Branch" v={r.branch || "—"} />
            <Row k="Examination Category" v={r.category} />
            <Row k="Booking Status" v={ss.label} />
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

/** After a confirmed booking: MY UPCOMING EXAMINATION with live countdown, readiness and start. */
function ExamCard({ a, t }: { a: App; t: number }) {
  const [docsOk, setDocsOk] = useState(a.documentsReady);
  const needDocs = a.requireDocuments && !docsOk && !a.inProgress;
  const start = a.startAt ? new Date(a.startAt).getTime() : 0;
  const end = a.endAt ? new Date(a.endAt).getTime() : 0;
  // Server time decides (offset-corrected). Without a slot time, fall back to the server-computed status.
  const ended = end > 0 ? t >= end : a.status === "expired";
  const live = !ended && (start > 0 ? t >= start : a.status === "live");
  const c = countdownParts(start - t);
  return (
    <Card className="overflow-hidden border-t-[3px] border-t-accent" data-testid="cet-exam-card">
      <div className="flex flex-wrap items-center gap-3 bg-primary px-4 py-4 text-primary-foreground sm:px-6">
        <GraduationCap className="size-6" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/75">{a.completed || ended ? "My examination" : "My upcoming examination"}</p>
          <p className="text-lg font-semibold">{a.examination}</p>
          <p className="text-sm text-white/80">{a.category} · {a.course}{a.branch ? ` · ${a.branch}` : ""} · Application {a.applicationNumber}</p>
        </div>
      </div>
      <CardContent className="space-y-5 pt-5">
        <div className="grid gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Date</p><p className="mt-0.5 font-semibold">{a.date}</p></div>
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Time</p><p className="mt-0.5 font-semibold">{a.slot}</p></div>
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Duration</p><p className="mt-0.5 font-semibold">{a.durationMinutes} minutes</p></div>
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Status</p><p className="mt-0.5 font-semibold">{a.completed ? "Appeared" : ended ? "Slot ended" : live ? "Live" : "Scheduled"}</p></div>
        </div>

        {a.completed ? (
          <div className="space-y-3" data-testid="cet-appeared">
            {a.result && a.resultNotice && <CetNotice notice={a.resultNotice} />}
            <Alert variant="success" title="You have already appeared for this examination" icon={CheckCircle2}>Your answers were submitted.</Alert>
            {a.result ? (
              <div className="grid gap-3 sm:grid-cols-2" data-testid="cet-result">
                <div className="rounded-xl bg-gradient-to-br from-[#4D277D] to-[#7b4bb8] p-5 text-white"><p className="text-sm text-white/80">Your score</p><p className="mt-1 text-3xl font-bold tabular-nums">{a.result.score} / {a.result.max}</p></div>
                <div className="rounded-xl bg-gradient-to-br from-[#E77B31] to-amber-500 p-5 text-white"><p className="text-sm text-white/85">Percentage</p><p className="mt-1 text-3xl font-bold tabular-nums">{a.result.percentage.toFixed(1)}%</p></div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Your result will appear here when the CET Entrance Cell releases it.</p>
            )}
            {a.attemptId && <Button asChild variant="outline" size="sm"><Link href={`/student/results/${a.attemptId}`}>View result page</Link></Button>}
          </div>
        ) : ended ? (
          <Alert variant="warning" title="Your examination slot has ended">The examination can no longer be started.</Alert>
        ) : live ? (
          <div className="space-y-3 text-center">
            <div className="space-y-3 text-left"><ReadinessCheck documents={a.requireDocuments} onDocumentsReady={setDocsOk} /><Instructions /></div>
            {needDocs ? (
              <>
                <div data-testid="docs-required"><Alert variant="warning" title="Upload your documents to start">Capture your live photograph and upload your Aadhaar card above. The Start button opens as soon as both are uploaded.</Alert></div>
                <Button size="lg" className="w-full text-base" disabled data-testid="cet-start"><PlayCircle /> Start Examination</Button>
              </>
            ) : (
              <Button asChild size="lg" className="w-full text-base" data-testid="cet-start"><Link href={a.examPath ?? "#"}><PlayCircle /> {a.inProgress ? "Resume Examination" : "Start Examination"}</Link></Button>
            )}
            <p className="text-xs text-muted-foreground">Your examination is live. It is submitted automatically when the slot ends.</p>
          </div>
        ) : (
          <div className="space-y-3 text-center">
            <div className="rounded-xl bg-primary-soft/60 p-4 sm:p-5" data-testid="cet-countdown">
              <p className="flex items-center justify-center gap-2 text-sm font-semibold"><Clock className="size-4" /> Your examination starts in</p>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {([["Days", c.days], ["Hours", c.hours], ["Minutes", c.minutes], ["Seconds", c.seconds]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-card p-2"><p className="font-mono text-xl font-semibold tabular-nums sm:text-2xl">{String(v).padStart(2, "0")}</p><p className="text-xs text-muted-foreground">{k}</p></div>
                ))}
              </div>
            </div>
            <div className="space-y-3 text-left">
              <ReadinessCheck documents={a.requireDocuments} onDocumentsReady={setDocsOk} />
              <p className="text-sm font-semibold">Examination instructions</p>
              <Instructions />
            </div>
            <Button size="lg" className="w-full text-base" disabled data-testid="cet-start"><PlayCircle /> Start Examination</Button>
            <p className="text-xs text-muted-foreground">{needDocs ? "Capture your live photograph and upload your Aadhaar card above – without them the examination cannot be started." : "The button becomes active at the start of your slot. Complete the readiness steps above before the slot starts."}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/*  /student/booking: course → slot → payment → confirmation                   */
/* -------------------------------------------------------------------------- */

export function BookingFlow() {
  const { data, error, loading, reload } = useApi<CetData>("/api/student/cet");
  const t = useServerClock(data?.serverNow);
  const [courseOpen, setCourseOpen] = useState(false);
  const [pick, setPick] = useState<{ examId: string; slotId: string } | null>(null);
  const [changeSlot, setChangeSlot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const b = data?.booking;
  const r = b?.registration;

  useEffect(() => {
    if (r?.status === "confirmed") {
      window.location.assign(`/student/booking/success?app=${encodeURIComponent(r.applicationNumber)}`);
    }
  }, [r?.status, r?.applicationNumber]);

  if (loading && !data) return <Skeleton className="h-96" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  if (!b || !r) return <Alert variant="info" title="No registration found">Register for SGSU CET first. <Link className="underline" href="/cet/register">Register</Link></Alert>;
  const app = data!.applications.find((x) => x.applicationNumber === r.applicationNumber);

  if (r.status === "confirmed") return <Skeleton className="h-80" />;
  if (r.status === "paid_slot_pending")
    return <Alert variant="warning" title="Payment received – slot confirmation pending">The CET Entrance Cell will confirm a slot and email you. You do not need to pay again.</Alert>;

  const held = r.status === "payment_pending" && b.selected?.reservationExpiresAt && !changeSlot ? b.selected : null;
  const holdLeft = held?.reservationExpiresAt ? Math.max(0, new Date(held.reservationExpiresAt).getTime() - t) : 0;

  const trackingUser = buildTrackingPayload({
    applicationNumber: r.applicationNumber,
    paymentStatus: r.paymentStatus || "pending",
    registrationStatus: "completed",
    fullName: r.fullName,
    email: r.email,
    phone: r.mobile,
    fatherName: r.fatherName,
    motherName: r.motherName,
    street: r.address?.line,
    city: r.address?.city,
    district: r.address?.district,
    region: r.address?.state,
    country: "IN",
    postalCode: r.address?.pin,
    course: r.course,
    branch: r.branch,
    category: r.category,
    qualification: r.qualification,
  });

  async function book() {
    if (!pick) return;
    setBusy(true);
    setErr(null);
    try {
      await api("/api/student/cet/book", { method: "POST", json: { entranceExamId: pick.examId, slotId: pick.slotId } });
      const chosenExam = b?.exams.find((e) => e.id === pick.examId);
      trackEvent(
        "cet_slot_booked",
        {
          ...trackingUser,
          exam_id: pick.examId,
          slot_id: pick.slotId,
          value: chosenExam?.finalAmount ?? 0,
          currency: "INR",
        },
        {
          name: "InitiateCheckout",
          params: { value: chosenExam?.finalAmount ?? 0, currency: "INR", content_name: chosenExam?.title || "SGSU-CET" },
        },
      );
      setChangeSlot(false);
      await reload(true);
      window.scrollTo({ top: 0 });
    } catch (x) {
      setErr((x as ApiError).message);
      await reload(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5" data-testid="booking-flow">
      <Steps step={held ? 3 : 2} />
      {err && <Alert variant="danger">{err}</Alert>}
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>1. Preferred course</CardTitle>
            <CardDescription>{b.canEditCourse ? "You can change your course and branch until your booking is confirmed." : "Locked after payment."}</CardDescription>
          </div>
          {b.canEditCourse ? <Button size="sm" variant="outline" onClick={() => setCourseOpen(true)} data-testid="change-course"><Pencil /> Change Preferred Course</Button> : <Lock className="size-4 text-muted-foreground" />}
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 sm:grid-cols-3" data-testid="preferred-course">
            <Row k="Course" v={r.course} />
            <Row k="Branch" v={r.branch || "—"} />
            <Row k="Category" v={<Badge variant={r.category === "Technical" ? "info" : "accent"}>{r.category}</Badge>} />
          </dl>
          {r.courseChanges.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Last change: {r.courseChanges[r.courseChanges.length - 1].from} → {r.courseChanges[r.courseChanges.length - 1].to} ({formatDateTime(r.courseChanges[r.courseChanges.length - 1].at)})</p>}
        </CardContent>
      </Card>

      {held ? (
        <Card data-testid="booking-payment">
          <CardHeader>
            <CardTitle>3. Complete your examination booking</CardTitle>
            <CardDescription>Your seat is held for <strong className="tabular-nums" data-testid="hold-timer">{Math.floor(holdLeft / 60000)}:{String(Math.floor((holdLeft % 60000) / 1000)).padStart(2, "0")}</strong> minutes. It is confirmed only after payment.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <dl>
                <p className="mb-1 text-sm font-semibold">Examination details</p>
                <Row k="Student Name" v={r.fullName} />
                <Row k="Application Number" v={r.applicationNumber} />
                <Row k="Preferred Course" v={r.course} />
                <Row k="Preferred Branch" v={r.branch || "—"} />
                <Row k="Examination" v={held.examination} />
                <Row k="Category" v={held.category} />
                <Row k="Examination Date" v={held.date} />
                <Row k="Selected Slot" v={held.slot} />
              </dl>
              <dl data-testid="fee-breakdown">
                <p className="mb-1 text-sm font-semibold">Payment details</p>
                <Row k="Original Examination Fee" v={`₹${held.originalAmount}`} />
                <Row k="Applicable Discount" v={held.discountPercent ? `${held.discountPercent}%${held.couponCode ? ` (code ${held.couponCode})` : " (SGSU CET Entrance Cell)"}` : "None"} />
                <Row k="Discount Amount" v={`₹${held.discountAmount}`} />
                <Row k={`Taxes & Convenience Fee (${held.taxPercent ?? 1.95}%)`} v={`₹${(held.taxAmount ?? 0).toFixed(2)}`} />
                <div className="flex justify-between gap-3 py-2 text-base"><dt className="font-semibold">Final Payable Amount</dt><dd className="font-bold text-primary dark:text-primary-soft-foreground" data-testid="final-amount">₹{Number.isInteger(held.finalAmount) ? held.finalAmount : held.finalAmount.toFixed(2)}</dd></div>
              </dl>
            </div>
            <CouponBox booking={b} onChange={() => reload(true)} />
            <PayPanel
              amount={held.finalAmount}
              mode={b.paymentMode}
              trackingData={trackingUser}
              onError={() => void reload(true)}
              endpoints={{ mock: "/api/student/cet/pay", rzpOrder: "/api/student/cet/razorpay-order", rzpVerify: "/api/student/cet/razorpay-verify", cfOrder: "/api/student/cet/cashfree-order", cfVerify: "/api/student/cet/cashfree-verify" }}
              onDone={async (res) => {
                if (res.status === "confirmed") {
                  try {
                    window.sessionStorage.setItem(
                      "sgsu_cet_booking_success",
                      JSON.stringify({
                        applicationNumber: r.applicationNumber,
                        examination: app?.examination ?? held.examination,
                        date: app?.date ?? held.date,
                        slot: app?.slot ?? held.slot,
                        amount: held.finalAmount,
                        paymentStatus: "successful",
                        fullName: r.fullName,
                        email: r.email,
                        phone: r.mobile,
                        fatherName: r.fatherName,
                        motherName: r.motherName,
                        street: r.address?.line,
                        city: r.address?.city,
                        district: r.address?.district,
                        region: r.address?.state,
                        country: "IN",
                        postalCode: r.address?.pin,
                        course: r.course,
                        branch: r.branch,
                        category: r.category,
                        qualification: r.qualification,
                      }),
                    );
                  } catch {
                    // Ignore storage errors.
                  }
                  window.location.assign(`/student/booking/success?app=${encodeURIComponent(r.applicationNumber)}`);
                  return;
                }
                await reload(true);
              }}
            />
            <Button variant="ghost" size="sm" onClick={() => setChangeSlot(true)} data-testid="change-slot">Choose a different slot</Button>
          </CardContent>
        </Card>
      ) : (
        <Card data-testid="slot-selection">
          <CardHeader>
            <CardTitle>2. Select your examination slot</CardTitle>
            <CardDescription>Only future slots with free seats can be booked (server time, India). The slot is held for 15 minutes while you pay.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {r.status === "payment_pending" && !b.selected?.reservationExpiresAt && !changeSlot && <Alert variant="warning">Your seat reservation expired. Select a slot again to continue.</Alert>}
            {!openExams(b.exams).length && <Alert variant="info">No {r.category} entrance examination is open for booking for {r.course} right now. Please check again later or change your preferred course.</Alert>}
            {openExams(b.exams).map((e) => (
              <div key={e.id} className="space-y-2">
                <p className="font-semibold">{e.title} <span className="font-normal text-muted-foreground">· {e.durationMinutes} min · Fee ₹{e.finalAmount}{e.discountPercent ? ` (${e.discountPercent}% off ₹${e.originalAmount})` : ""}</span></p>
                {!e.slots.length ? (
                  <p className="text-sm text-muted-foreground">No bookable slots left.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label={`Slots for ${e.title}`}>
                    {e.slots.map((s) => {
                      const full = s.available !== null && s.available <= 0;
                      const on = pick?.slotId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          disabled={full}
                          onClick={() => setPick({ examId: e.id, slotId: s.id })}
                          data-testid="slot-option"
                          className={`group relative flex w-full flex-col gap-2 rounded-xl border-2 bg-card p-4 text-left shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            full
                              ? "cursor-not-allowed opacity-50"
                              : on
                                ? "border-primary bg-primary-soft shadow-md"
                                : "cursor-pointer border-border hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md"
                          }`}
                        >
                          <span className="flex items-start justify-between gap-2">
                            <span className="flex items-center gap-2">
                              <CalendarCheck className={`size-5 ${on ? "text-primary" : "text-muted-foreground group-hover:text-primary"}`} aria-hidden />
                              <span className="font-semibold">{s.dateLabel}</span>
                            </span>
                            <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"}`} aria-hidden>
                              {on && <CheckCircle2 className="size-4" />}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 text-base font-medium"><Clock className="size-4 text-muted-foreground" aria-hidden /> {s.label}</span>
                          <span className="flex items-center justify-between gap-2">
                            {full ? <Badge variant="danger">Full</Badge> : <Badge variant="success">{s.available === null ? "Seats available" : `${s.available} seats left`}</Badge>}
                            <span className={`text-xs font-semibold ${on ? "text-primary" : "text-muted-foreground group-hover:text-primary"}`}>{full ? "" : on ? "Selected" : "Tap to select"}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button size="lg" disabled={!pick} loading={busy} onClick={() => void book()} data-testid="book-slot"><Ticket /> Book Slot &amp; Proceed to Payment</Button>
              {changeSlot && <Button variant="outline" size="lg" onClick={() => setChangeSlot(false)}>Back to payment</Button>}
            </div>
          </CardContent>
        </Card>
      )}
      {courseOpen && <CourseDialog b={b} onClose={() => setCourseOpen(false)} onSaved={async () => { setPick(null); await reload(true); }} />}
    </div>
  );
}

/** Dedicated payment & booking confirmation view for /student/booking/success. */
export function BookingSuccessView({ appParam }: { appParam?: string }) {
  const { data, error, loading, reload } = useApi<CetData>("/api/student/cet");
  const [cached, setCached] = useState<{
    applicationNumber?: string;
    examination?: string;
    date?: string;
    slot?: string;
    amount?: number;
    paymentStatus?: string;
    fullName?: string;
    email?: string;
    phone?: string;
    fatherName?: string;
    motherName?: string;
    street?: string;
    city?: string;
    district?: string;
    region?: string;
    country?: string;
    postalCode?: string;
    course?: string;
    branch?: string;
    category?: string;
    qualification?: string;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("sgsu_cet_booking_success");
      if (raw) setCached(JSON.parse(raw));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const b = data?.booking;
  const r = b?.registration;
  const appNo = r?.applicationNumber ?? cached?.applicationNumber ?? appParam ?? "";
  const app = data?.applications.find((x) => x.applicationNumber === appNo) ?? data?.applications[0];
  const confirmed = r?.status === "confirmed" || !!app || !!cached?.applicationNumber;

  useEffect(() => {
    if (!confirmed || !appNo) return;
    if (markConversionOnce(`cet_booking_${appNo}`)) {
      const amount = cached?.amount ?? b?.selected?.finalAmount ?? 0;
      const examination = app?.examination ?? cached?.examination ?? b?.selected?.examination ?? "SGSU-CET";
      const tracking = buildTrackingPayload({
        applicationNumber: appNo,
        paymentStatus: "successful",
        registrationStatus: "completed",
        fullName: r?.fullName ?? cached?.fullName,
        email: r?.email ?? cached?.email,
        phone: r?.mobile ?? cached?.phone,
        fatherName: r?.fatherName ?? cached?.fatherName,
        motherName: r?.motherName ?? cached?.motherName,
        street: r?.address?.line ?? cached?.street,
        city: r?.address?.city ?? cached?.city,
        district: r?.address?.district ?? cached?.district,
        region: r?.address?.state ?? cached?.region,
        country: cached?.country ?? "IN",
        postalCode: r?.address?.pin ?? cached?.postalCode,
        course: r?.course ?? app?.course ?? cached?.course,
        branch: r?.branch ?? app?.branch ?? cached?.branch,
        category: r?.category ?? app?.category ?? cached?.category,
        qualification: r?.qualification ?? cached?.qualification,
      });

      const purchasePayload = {
        ...tracking,
        transaction_id: appNo,
        value: amount,
        currency: "INR",
        examination,
      };
      trackEvent("cet_payment_success", purchasePayload, {
        name: "Purchase",
        params: { value: amount, currency: "INR", content_name: examination, application_number: appNo },
      });
      trackEvent("purchase", purchasePayload);
    }
  }, [confirmed, appNo, cached, app, b?.selected, r]);

  if (loading && !data && !cached) return <Skeleton className="h-80" />;
  if (error && !cached) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;

  return (
    <Card data-testid="booking-confirmed" className="mx-auto max-w-2xl">
      <CardContent className="space-y-4 pt-6 text-center">
        <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
        <div>
          <h2 className="text-2xl font-bold tracking-tight">EXAMINATION BOOKING CONFIRMED!</h2>
          <p className="text-muted-foreground">Your payment has been completed successfully. Your examination slot has been confirmed.</p>
        </div>
        <dl className="mx-auto max-w-md text-left">
          <Row k="Examination" v={app?.examination ?? cached?.examination ?? b?.selected?.examination ?? ""} />
          <Row k="Examination Date" v={app?.date ?? cached?.date ?? b?.selected?.date ?? ""} />
          <Row k="Selected Slot" v={app?.slot ?? cached?.slot ?? b?.selected?.slot ?? ""} />
          <Row k="Application Number" v={appNo} />
          <Row k="Payment Status" v={<Badge variant="success">Successful</Badge>} />
          <Row k="Examination Link" v="Sent to your registered email" />
        </dl>
        <Button asChild size="lg"><Link href="/student" data-testid="go-to-exam">Go to My Examination <ArrowRight /></Link></Button>
      </CardContent>
    </Card>
  );
}

function Steps({ step }: { step: number }) {
  const items = ["Course", "Slot", "Payment", "Confirmed"];
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs font-medium sm:text-sm" aria-label="Booking steps">
      {items.map((x, i) => (
        <li key={x} className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${i + 1 < step ? "bg-success-soft text-success" : i + 1 === step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`} aria-current={i + 1 === step ? "step" : undefined}>
          {i + 1 < step ? <CheckCircle2 className="size-3.5" /> : <span>{i + 1}</span>} {x}
        </li>
      ))}
    </ol>
  );
}

function CourseDialog({ b, onClose, onSaved }: { b: Booking; onClose: () => void; onSaved: () => Promise<void> }) {
  const [courseId, setCourseId] = useState(b.registration.courseId);
  const [branch, setBranch] = useState(b.registration.branch);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const course = b.courses.find((c) => c.id === courseId);
  const cur = b.courses.find((c) => c.id === b.registration.courseId);
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/student/cet/course", { method: "PUT", json: { courseId, branch } });
      await onSaved();
      onClose();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Change Preferred Course</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label="Select Course" htmlFor="cc-course">
            <Select id="cc-course" value={courseId} onChange={(e) => { setCourseId(e.target.value); setBranch(""); }}>
              {b.courses.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.category === "technical" ? "Technical" : "Non-Technical"})</option>)}
            </Select>
          </Field>
          {!!course?.branches.length && (
            <Field label="Select Branch / Specialization" htmlFor="cc-branch">
              <Select id="cc-branch" value={branch} onChange={(e) => setBranch(e.target.value)}>
                <option value="">Select…</option>
                {course.branches.map((x) => <option key={x} value={x}>{x}</option>)}
              </Select>
            </Field>
          )}
          {course && cur && course.category !== cur.category && <Alert variant="warning">This changes your examination to {course.category === "technical" ? "Technical" : "Non-Technical"}. Any slot you have reserved for the current examination will be released.</Alert>}
          {err && <Alert variant="danger">{err}</Alert>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => void save()} loading={busy} disabled={!course || (!!course.branches.length && !branch)} data-testid="save-course">Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Have a discount code?" – applied on the server, so the same code works with test payments and Razorpay. */
function CouponBox({ booking, onChange }: { booking: Booking; onChange: () => unknown }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const c = booking.coupon;
  const fee = booking.selected;
  if (c?.auto && c.appliesHere && c.percent >= c.adminPercent)
    return (
      <div className="rounded-xl border-2 border-success/60 bg-success-soft/60 p-4 shadow-sm" data-testid="coupon-box">
        <p className="flex items-center gap-2 text-base font-semibold text-success" data-testid="auto-discount">
          <span className="grid size-8 place-items-center rounded-full bg-success text-white"><TicketPercent className="size-4" aria-hidden /></span>
          {c.percent}% discount applied!
        </p>
        <p className="mt-1 text-sm">
          Your personal code <Badge variant="success" className="font-mono">{c.code}</Badge> has been applied automatically.
          {fee && <> You pay <s className="text-muted-foreground">₹{fee.originalAmount}</s> <strong className="text-success">₹{fee.finalAmount}</strong> – you save ₹{fee.discountAmount}.</>}
        </p>
      </div>
    );
  async function run(method: "POST" | "DELETE") {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/student/cet/coupon", method === "POST" ? { method, json: { code } } : { method });
      setCode("");
      await onChange();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-xl border-2 border-dashed border-primary/60 bg-primary-soft/60 p-4 shadow-sm" data-testid="coupon-box">
      <p className="flex items-center gap-2 text-base font-semibold text-primary dark:text-primary-soft-foreground">
        <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground"><TicketPercent className="size-4" aria-hidden /></span>
        Have a discount code?
      </p>
      <p className="mb-3 mt-1 text-sm text-muted-foreground">Enter it here to reduce your examination fee before you pay.</p>
      {c ? (
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="coupon-applied">
          <Badge variant="success" className="font-mono">{c.code}</Badge>
          <span>{c.percent}% off applied{!c.appliesHere ? " – not valid for this examination" : c.adminPercent > c.percent ? ` – your ${c.adminPercent}% discount from the CET Entrance Cell is higher and is used instead` : ""}.</span>
          <Button size="xs" variant="ghost" onClick={() => void run("DELETE")} disabled={busy} data-testid="remove-coupon"><X /> Remove</Button>
        </div>
      ) : (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) void run("POST");
          }}
        >
          <Input aria-label="Discount code" value={code} maxLength={40} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Enter code, e.g. MERIT50" className="h-10 w-full max-w-64 bg-card font-mono uppercase sm:w-64" autoComplete="off" />
          <Button type="submit" loading={busy} disabled={!code.trim()} data-testid="apply-coupon"><TicketPercent /> Apply code</Button>
        </form>
      )}
      {err && <p className="mt-2 text-sm text-danger" role="alert">{err}</p>}
    </div>
  );
}