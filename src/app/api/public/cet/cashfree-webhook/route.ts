import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { verifyCashfreeWebhook } from "@/lib/cashfree";
import { cashfreeConfirm } from "@/services/cet.service";

/**
 * Cashfree webhook (PAYMENT_SUCCESS_WEBHOOK). Confirms the registration even if the student closed the browser after
 * paying. The signature is checked with CASHFREE_SECRET_KEY, and the order status is re-read from Cashfree.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyCashfreeWebhook(raw, req.headers.get("x-webhook-signature") ?? "", req.headers.get("x-webhook-timestamp") ?? "")) return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  try {
    await connectDB();
    const body = JSON.parse(raw) as { type?: string; data?: { order?: { order_id?: string }; payment?: { payment_status?: string } } };
    const orderId = body.data?.order?.order_id;
    if (body.type === "PAYMENT_SUCCESS_WEBHOOK" && orderId) await cashfreeConfirm(orderId, { fromWebhook: true });
  } catch (err) {
    // Unknown orders (e.g. other apps on the same account) are acknowledged so Cashfree does not retry forever.
    console.error("[cashfree-webhook]", err);
  }
  return NextResponse.json({ ok: true });
}