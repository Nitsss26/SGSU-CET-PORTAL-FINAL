import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { razorpayConfirm } from "@/services/cet.service";

/**
 * Razorpay webhook (events: payment.captured, order.paid). Confirms the registration even if the student closed the
 * browser after paying. The signature of the raw body is checked with RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "")) return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  try {
    await connectDB();
    const body = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };
    const p = body.payload?.payment?.entity;
    if ((body.event === "payment.captured" || body.event === "order.paid") && p?.id && p.order_id) {
      await razorpayConfirm(p.order_id, p.id, { fromWebhook: true });
    }
  } catch (err) {
    // Unknown orders (e.g. other apps on the same account) are acknowledged so Razorpay does not retry forever.
    console.error("[razorpay-webhook]", err);
  }
  return NextResponse.json({ ok: true });
}
