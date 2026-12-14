import "server-only";
import crypto from "node:crypto";

/**
 * Cashfree Payment Gateway (live payments). Turned on only by environment variables – no code change needed:
 *   PAYMENT_MODE=cashfree, CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_ENV=sandbox|production.
 * The same secret key signs the webhooks. Every payment is confirmed by asking Cashfree for the order status on the
 * server (the browser is never trusted).
 */
const API_VERSION = "2025-01-01";

export function cashfreeKeys() {
  const appId = process.env.CASHFREE_APP_ID?.trim() ?? "";
  const secretKey = process.env.CASHFREE_SECRET_KEY?.trim() ?? "";
  const env = (process.env.CASHFREE_ENV?.trim().toLowerCase() === "production" ? "production" : "sandbox") as "sandbox" | "production";
  return { appId, secretKey, env, configured: !!appId && !!secretKey, baseUrl: env === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg" };
}

function headers() {
  const { appId, secretKey } = cashfreeKeys();
  return { "content-type": "application/json", "x-api-version": API_VERSION, "x-client-id": appId, "x-client-secret": secretKey };
}

async function call<T>(path: string, init: { method: "GET" | "POST"; body?: unknown }): Promise<T> {
  const res = await fetch(`${cashfreeKeys().baseUrl}${path}`, { method: init.method, headers: headers(), body: init.body ? JSON.stringify(init.body) : undefined, cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(body.message || `Cashfree request failed (${res.status})`);
  return body;
}

/** Creates a Cashfree order for the payable fee (rupees). Returns the session id the checkout opens with. */
export async function createCashfreeOrder(input: {
  orderId: string;
  amount: number;
  customer: { id: string; name: string; email: string; phone: string };
  returnUrl: string;
  notifyUrl: string;
  note: string;
  tags: Record<string, string>;
}) {
  const body = await call<{ order_id?: string; payment_session_id?: string; order_amount?: number; order_currency?: string }>("/orders", {
    method: "POST",
    body: {
      order_id: input.orderId,
      order_amount: Math.round(input.amount * 100) / 100,
      order_currency: "INR",
      customer_details: {
        customer_id: input.customer.id.replace(/[^\w-]/g, "").slice(0, 50),
        customer_name: input.customer.name.slice(0, 100),
        customer_email: input.customer.email,
        customer_phone: input.customer.phone.replace(/\D/g, "").slice(-10),
      },
      order_meta: { return_url: input.returnUrl, notify_url: input.notifyUrl },
      order_note: input.note.slice(0, 200),
      order_tags: input.tags,
    },
  });
  if (!body.order_id || !body.payment_session_id) throw new Error("Cashfree did not return a payment session.");
  return { orderId: body.order_id, paymentSessionId: body.payment_session_id, amount: body.order_amount ?? input.amount, currency: body.order_currency ?? "INR" };
}

/** The order as Cashfree sees it: status PAID means the money is collected. */
export async function getCashfreeOrder(orderId: string) {
  const o = await call<{ order_id: string; order_status: string; order_amount: number; order_currency: string }>(`/orders/${encodeURIComponent(orderId)}`, { method: "GET" });
  return { orderId: o.order_id, status: o.order_status, amount: Number(o.order_amount), currency: o.order_currency };
}

/** The successful payment of an order (its Cashfree payment id), if any. */
export async function getCashfreeSuccessfulPayment(orderId: string) {
  const list = await call<{ cf_payment_id: string | number; payment_status: string; payment_amount: number }[]>(`/orders/${encodeURIComponent(orderId)}/payments`, { method: "GET" });
  const ok = (Array.isArray(list) ? list : []).find((p) => p.payment_status === "SUCCESS");
  return ok ? { paymentId: String(ok.cf_payment_id), amount: Number(ok.payment_amount) } : null;
}

/** Webhook signature: base64(HMAC-SHA256(x-webhook-timestamp + raw body, secret key)). */
export function verifyCashfreeWebhook(rawBody: string, signature: string, timestamp: string, secretKey = cashfreeKeys().secretKey) {
  if (!secretKey || !signature || !timestamp) return false;
  const expected = crypto.createHmac("sha256", secretKey).update(timestamp + rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
