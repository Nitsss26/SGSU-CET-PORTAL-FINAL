"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, XCircle } from "lucide-react";
import { api, type ApiError } from "@/lib/client-api";
import { buildTrackingPayload, markConversionOnce, trackEvent } from "@/lib/analytics";
import { useApi } from "@/hooks/use-api";
import { QUALIFICATIONS } from "@/lib/cet";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface App {
  applicationNumber: string; fullName: string; email: string; mobile: string; qualification: string; course: string; branch: string; examination: string; category: string;
  date: string; slot: string; durationMinutes: number; fee: number; status: string; paymentStatus: string; seatHeld: boolean; reservationExpiresAt: string | null; loginId: string | null;
  paymentMode: "mock" | "razorpay" | "cashfree" | "disabled";
}

/** SGSU CET Examination Registration Fee. Test buttons appear only where mock payments are allowed. */
export function CetPayment({ token }: { token: string }) {
  const { data, error, loading, reload } = useApi<{ application: App }>(`/api/public/cet/application/${token}`);
  const [err] = useState<string | null>(null);
  const [result, setResult] = useState<{ status: string; loginId: string | null; emailStatus?: string } | null>(null);
  const a = data?.application;
  const confirmed = a?.status === "confirmed";

  useEffect(() => {
    if (confirmed) {
      window.location.assign(`/cet/pay/${token}/success`);
    }
  }, [confirmed, token]);

  if (loading) return <Skeleton className="h-80" />;
  if (error) return <Card><ErrorState message={error.status === 404 ? "This application link is not valid." : error.message} /></Card>;
  if (!a) return null;

  const trackingUser = buildTrackingPayload({
    applicationNumber: a.applicationNumber,
    paymentStatus: a.paymentStatus,
    registrationStatus: "completed",
    fullName: a.fullName,
    email: a.email,
    phone: a.mobile,
    country: "IN",
    course: a.course,
    branch: a.branch,
    category: a.category,
    qualification: a.qualification,
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card data-testid="cet-payment">
        <CardHeader>
          <CardTitle>SGSU CET Examination Registration Fee</CardTitle>
          <CardDescription>Application {a.applicationNumber}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[
              ["Student Name", a.fullName], ["Application Number", a.applicationNumber], ["Qualification", QUALIFICATIONS.find((q) => q.value === a.qualification)?.label ?? a.qualification],
              ["Examination Name", a.examination], ["Course Applied For", `${a.course}${a.branch ? ` · ${a.branch}` : ""}`], ["Examination Category", a.category],
              ["Selected Slot", `${a.date}, ${a.slot}`], ["Duration", `${a.durationMinutes} minutes`], ["Registration Fee", `₹${a.fee}`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
            <div className="flex justify-between gap-3 border-b py-1.5"><dt className="text-muted-foreground">Payment Status</dt><dd data-testid="payment-status"><Badge variant={confirmed ? "success" : a.paymentStatus === "pending" ? "warning" : "danger"}>{confirmed ? "Successful" : a.paymentStatus === "pending" ? "Pending" : a.paymentStatus}</Badge></dd></div>
          </dl>
          {err && <Alert variant="danger">{err}</Alert>}
          {confirmed ? (
            <Alert variant="success" title="Registration confirmed" icon={CheckCircle2}>
              <span data-testid="payment-success">Your slot is confirmed. Your Login ID is <strong data-testid="login-id">{a.loginId}</strong>. Your password and your personal examination link were sent to <strong>{a.email}</strong>{result?.emailStatus === "failed" ? " — but the email could not be delivered; contact the CET Entrance Cell" : ""}.</span>
              <span className="mt-2 block"><Link className="font-medium underline" href="/login">Go to Student Login</Link></span>
            </Alert>
          ) : (
            <>
              {!a.seatHeld && a.status === "payment_pending" && <p className="text-sm text-muted-foreground">Your 15-minute seat hold expired; a successful payment will try to book the seat again.</p>}
              {a.status === "payment_failed" && <p className="text-sm text-muted-foreground">The last payment did not succeed. You can try again.</p>}
              <PayPanel
                amount={a.fee}
                mode={a.paymentMode}
                trackingData={trackingUser}
                endpoints={{ mock: `/api/public/cet/application/${token}/mock-pay`, rzpOrder: `/api/public/cet/application/${token}/razorpay-order`, rzpVerify: `/api/public/cet/application/${token}/razorpay-verify` }}
                onDone={async (r) => {
                  setResult(r);
                  if (r.status === "confirmed") {
                    try {
                      window.sessionStorage.setItem(
                        `sgsu_cet_pay_${token}`,
                        JSON.stringify({ emailStatus: r.emailStatus, amount: a.fee, applicationNumber: a.applicationNumber }),
                      );
                    } catch {
                      // Ignore storage restrictions.
                    }
                    window.location.assign(`/cet/pay/${token}/success`);
                    return;
                  }
                  await reload(true);
                }}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Dedicated payment success page for /cet/pay/[token]/success. */
export function CetPaymentSuccess({ token }: { token: string }) {
  const { data, error, loading } = useApi<{ application: App }>(`/api/public/cet/application/${token}`);
  const [meta, setMeta] = useState<{ emailStatus?: string } | null>(null);
  const a = data?.application;

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(`sgsu_cet_pay_${token}`);
      if (raw) setMeta(JSON.parse(raw) as { emailStatus?: string });
    } catch {
      // Ignore storage errors.
    }
  }, [token]);

  useEffect(() => {
    if (!a || a.status !== "confirmed") return;
    if (markConversionOnce(`cet_pay_${a.applicationNumber}`)) {
      const tracking = buildTrackingPayload({
        applicationNumber: a.applicationNumber,
        paymentStatus: "successful",
        registrationStatus: "completed",
        fullName: a.fullName,
        email: a.email,
        phone: a.mobile,
        country: "IN",
        course: a.course,
        branch: a.branch,
        category: a.category,
        qualification: a.qualification,
      });
      const purchasePayload = {
        ...tracking,
        transaction_id: a.applicationNumber,
        value: a.fee,
        currency: "INR",
        examination: a.examination,
      };
      trackEvent("cet_payment_success", purchasePayload, {
        name: "Purchase",
        params: { value: a.fee, currency: "INR", content_name: a.examination, application_number: a.applicationNumber },
      });
      trackEvent("purchase", purchasePayload);
    }
  }, [a]);

  if (loading) return <Skeleton className="h-80" />;
  if (error) return <Card><ErrorState message={error.status === 404 ? "This application link is not valid." : error.message} /></Card>;
  if (!a) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card data-testid="cet-payment">
        <CardHeader>
          <CardTitle>Payment Successful · Registration Confirmed</CardTitle>
          <CardDescription>Application {a.applicationNumber}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[
              ["Student Name", a.fullName], ["Application Number", a.applicationNumber],
              ["Examination Name", a.examination], ["Course Applied For", `${a.course}${a.branch ? ` · ${a.branch}` : ""}`],
              ["Selected Slot", `${a.date}, ${a.slot}`], ["Registration Fee", `₹${a.fee}`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
            <div className="flex justify-between gap-3 border-b py-1.5"><dt className="text-muted-foreground">Payment Status</dt><dd data-testid="payment-status"><Badge variant="success">Successful</Badge></dd></div>
          </dl>
          <Alert variant="success" title="Registration confirmed" icon={CheckCircle2}>
            <span data-testid="payment-success">Your slot is confirmed. Your Login ID is <strong data-testid="login-id">{a.loginId}</strong>. Your password and your personal examination link were sent to <strong>{a.email}</strong>{meta?.emailStatus === "failed" ? " — but the email could not be delivered; contact the CET Entrance Cell" : ""}.</span>
            <span className="mt-2 block"><Link className="font-medium underline" href="/login">Go to Student Login</Link></span>
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}

type PayResult = { status: string; loginId: string | null; emailStatus?: string };

/**
 * Payment box: demo payment (restricted mock mode), Razorpay checkout (live, when keys are set) or a "fee waived"
 * confirmation when nothing is payable. The amount always comes from the server.
 */
export function PayPanel({ amount, mode, endpoints, onDone, onError, label = "Pay & Confirm Examination Slot", trackingData }: { amount: number; mode: "mock" | "razorpay" | "cashfree" | "disabled"; endpoints: { mock: string; rzpOrder: string; rzpVerify: string; cfOrder?: string; cfVerify?: string }; onDone: (r: PayResult) => void | Promise<void>; onError?: () => void; label?: string; trackingData?: Record<string, unknown> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [method, setMethod] = useState<"upi" | "card">("upi");
  async function pay(outcome: "success" | "failed" | "cancelled") {
    setBusy(outcome);
    setErr(null);
    if (outcome === "success") {
      trackEvent("cet_payment_initiated", { ...trackingData, amount, currency: "INR", method: amount <= 0 ? "waived" : method }, { name: "AddPaymentInfo", params: { value: amount, currency: "INR" } });
    }
    try {
      const r = await api<PayResult>(endpoints.mock, { method: "POST", json: { outcome } });
      if (r.status === "payment_failed") {
        trackEvent("cet_payment_failed", { ...trackingData, payment_status: "failed", amount, reason: outcome });
        setErr(outcome === "cancelled" ? "The payment was cancelled. Your slot was released – choose a slot again to retry." : "The payment did not go through. Your slot was released – choose a slot again to retry.");
      }
      await onDone(r);
    } catch (x) {
      trackEvent("cet_payment_failed", { ...trackingData, payment_status: "failed", amount, reason: (x as ApiError).message });
      setErr((x as ApiError).message);
      onError?.();
    } finally {
      setBusy(null);
    }
  }
  async function payRazorpay() {
    setBusy("razorpay");
    setErr(null);
    trackEvent("cet_payment_initiated", { ...trackingData, amount, currency: "INR", method: "razorpay" }, { name: "AddPaymentInfo", params: { value: amount, currency: "INR" } });
    try {
      const o = await api<{ keyId: string; orderId: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> }>(endpoints.rzpOrder, { method: "POST" });
      await loadRazorpay();
      const Rzp = (window as unknown as { Razorpay: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, f: (r: unknown) => void) => void } }).Razorpay;
      const rzp = new Rzp({
        key: o.keyId,
        order_id: o.orderId,
        amount: o.amount,
        currency: o.currency,
        name: o.name,
        description: o.description,
        prefill: o.prefill,
        theme: { color: "#4D277D" },
        handler: async (resp: Record<string, string>) => {
          setBusy("razorpay");
          try {
            await onDone(await api<PayResult>(endpoints.rzpVerify, { method: "POST", json: resp }));
          } catch (x) {
            setErr((x as ApiError).message);
          } finally {
            setBusy(null);
          }
        },
        modal: { ondismiss: () => setBusy(null) },
      });
      rzp.on("payment.failed", () => setErr("The payment did not go through. You can try again."));
      rzp.open();
    } catch (x) {
      setErr((x as ApiError).message ?? "Could not open the payment window. Check your internet connection and try again.");
      onError?.();
      setBusy(null);
    }
  }
  async function verifyCashfree(orderId: string) {
    if (!endpoints.cfVerify) return;
    setBusy("cashfree");
    setErr(null);
    try {
      await onDone(await api<PayResult>(endpoints.cfVerify, { method: "POST", json: { orderId } }));
    } catch (x) {
      setErr((x as ApiError).message);
      onError?.();
    } finally {
      setBusy(null);
    }
  }
  async function payCashfree() {
    if (!endpoints.cfOrder) return;
    setBusy("cashfree");
    setErr(null);
    trackEvent("cet_payment_initiated", { ...trackingData, amount, currency: "INR", method: "cashfree" }, { name: "AddPaymentInfo", params: { value: amount, currency: "INR" } });
    try {
      const o = await api<{ mode: "sandbox" | "production"; orderId: string; paymentSessionId: string }>(endpoints.cfOrder, { method: "POST" });
      await loadCashfree();
      const cf = (window as unknown as { Cashfree: (o: { mode: string }) => { checkout: (o: Record<string, unknown>) => Promise<{ error?: { message?: string }; paymentDetails?: unknown; redirect?: boolean }> } }).Cashfree({ mode: o.mode });
      const r = await cf.checkout({ paymentSessionId: o.paymentSessionId, redirectTarget: "_modal" });
      if (r?.redirect) return; // the bank page opened; the return URL finishes the booking
      if (r?.error) {
        setErr(r.error.message || "The payment did not go through. You can try again.");
        setBusy(null);
        return;
      }
      await verifyCashfree(o.orderId);
    } catch (x) {
      setErr((x as ApiError).message ?? "Could not open the payment window. Check your internet connection and try again.");
      onError?.();
      setBusy(null);
    }
  }
  // Back from a bank / UPI page (Cashfree return URL carries ?cf_order=…): confirm once.
  const returned = useRef(false);
  useEffect(() => {
    if (mode !== "cashfree" || returned.current) return;
    const id = new URLSearchParams(window.location.search).get("cf_order");
    if (!id) return;
    const t = setTimeout(() => {
      returned.current = true;
      window.history.replaceState(null, "", window.location.pathname);
      void verifyCashfree(id);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  if (amount <= 0)
    return (
      <div className="space-y-2 rounded-lg border p-4" data-testid="fee-waived">
        <p className="text-sm text-muted-foreground">Your examination fee is fully waived. Confirm your slot to finish the booking.</p>
        {err && <Alert variant="danger">{err}</Alert>}
        <Button size="lg" className="w-full text-base" onClick={() => void pay("success")} loading={busy === "success"} data-testid="mock-pay-success"><CheckCircle2 /> Confirm Examination Slot</Button>
      </div>
    );
  if (mode === "mock")
    return (
      <div className="space-y-4 rounded-lg border p-4">
        <p className="rounded-md bg-warning-soft px-3 py-1.5 text-center text-xs font-semibold text-warning">DEMO PAYMENT — test mode, no real money is charged</p>
        {err && <Alert variant="danger">{err}</Alert>}
        <div className="flex gap-2 border-b" role="tablist" aria-label="Payment method">
          {([["upi", "UPI / Scan"], ["card", "Debit / Credit Card"]] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={method === k} onClick={() => setMethod(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold sm:px-4 ${method === k ? "border-primary text-primary dark:text-primary-soft-foreground" : "border-transparent text-muted-foreground"}`}>{l}</button>
          ))}
        </div>
        {method === "upi" ? (
          <div className="flex flex-wrap items-center gap-5" data-testid="demo-upi">
            <DemoQr />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">Scan with any UPI app</p>
              <p className="text-muted-foreground">Demo UPI ID: <span className="font-mono">sgsu.cet@demo</span></p>
              <p className="text-muted-foreground">Amount: <span className="font-semibold text-foreground">₹{amount}</span></p>
              <p className="text-xs text-muted-foreground">This is a demo code; scanning it does nothing.</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2" data-testid="demo-card">
            <label className="space-y-1 text-sm sm:col-span-2"><span className="font-medium">Card number</span><input inputMode="numeric" placeholder="4111 1111 1111 1111" maxLength={19} className="h-10 w-full rounded-md border border-input bg-card px-3 font-mono" /></label>
            <label className="space-y-1 text-sm"><span className="font-medium">Expiry (MM/YY)</span><input placeholder="12/30" maxLength={5} className="h-10 w-full rounded-md border border-input bg-card px-3 font-mono" /></label>
            <label className="space-y-1 text-sm"><span className="font-medium">CVV</span><input type="password" placeholder="•••" maxLength={4} className="h-10 w-full rounded-md border border-input bg-card px-3 font-mono" /></label>
            <p className="text-xs text-muted-foreground sm:col-span-2">Demo only: card details are not sent or stored anywhere.</p>
          </div>
        )}
        <Button size="lg" className="w-full text-base" onClick={() => void pay("success")} loading={busy === "success"} disabled={!!busy} data-testid="mock-pay-success"><CreditCard /> {label} · ₹{amount}</Button>
        <div className="flex flex-wrap justify-center gap-2 text-xs">
          <span className="text-muted-foreground">Testing:</span>
          <button type="button" className="text-danger underline" onClick={() => void pay("failed")} disabled={!!busy} data-testid="mock-pay-failed"><XCircle className="inline size-3" /> Simulate failed payment</button>
          <button type="button" className="text-muted-foreground underline" onClick={() => void pay("cancelled")} disabled={!!busy} data-testid="mock-pay-cancelled">Simulate cancelled payment</button>
        </div>
      </div>
    );
  if (mode === "razorpay")
    return (
      <div className="space-y-3 rounded-lg border p-4" data-testid="razorpay-pay">
        {err && <Alert variant="danger">{err}</Alert>}
        <p className="text-sm text-muted-foreground">Pay securely with UPI, debit / credit card or net banking through Razorpay.</p>
        <Button size="lg" className="w-full text-base" onClick={() => void payRazorpay()} loading={busy === "razorpay"} disabled={!!busy}><CreditCard /> {label} · ₹{amount}</Button>
        <p className="text-center text-xs text-muted-foreground">Do not close this page until the payment is confirmed.</p>
      </div>
    );
  if (mode === "cashfree")
    return (
      <div className="space-y-3 rounded-lg border p-4" data-testid="cashfree-pay">
        {err && <Alert variant="danger">{err}</Alert>}
        <p className="text-sm text-muted-foreground">Pay securely with UPI, debit / credit card or net banking through Cashfree.</p>
        <Button size="lg" className="w-full text-base" onClick={() => void payCashfree()} loading={busy === "cashfree"} disabled={!!busy || !endpoints.cfOrder}><CreditCard /> {label} · ₹{amount}</Button>
        <p className="text-center text-xs text-muted-foreground">Do not close this page until the payment is confirmed.</p>
      </div>
    );
  return <Alert variant="info">Online payment is not available yet. Please contact the CET Entrance Cell to complete your booking.</Alert>;
}

function Finder({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width={7} height={7} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="white" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="currentColor" />
    </g>
  );
}

/** Decorative demo "scanner" (not a real payment code). */
function DemoQr() {
  const n = 21;
  const cells: [number, number][] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const finder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
      if (finder) continue;
      if (((x * 7 + y * 13 + x * y) % 5) < 2) cells.push([x, y]);
    }
  return (
    <div className="rounded-lg border bg-white p-3 text-[#1a1a1a]" aria-label="Demo payment scanner (not a real payment code)" role="img">
      <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="size-40" shapeRendering="crispEdges">
        <rect x={-1} y={-1} width={n + 2} height={n + 2} fill="white" />
        {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />)}
        <Finder x={0} y={0} />
        <Finder x={n - 7} y={0} />
        <Finder x={0} y={n - 7} />
      </svg>
      <p className="mt-1 text-center text-[10px] font-semibold tracking-wide">DEMO · SGSU CET</p>
    </div>
  );
}

/** Loads Razorpay Checkout once. */
function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve();
    const el = document.createElement("script");
    el.src = "https://checkout.razorpay.com/v1/checkout.js";
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("Could not load the payment window. Check your internet connection and try again."));
    document.body.appendChild(el);
  });
}

/** Loads the Cashfree checkout SDK once (it must come from Cashfree's CDN). */
function loadCashfree() {
  return new Promise<void>((resolve, reject) => {
    if ((window as unknown as { Cashfree?: unknown }).Cashfree) return resolve();
    const el = document.createElement("script");
    el.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("Could not load the payment window. Check your internet connection and try again."));
    document.body.appendChild(el);
  });
}