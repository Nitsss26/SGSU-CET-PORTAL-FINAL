import { handler, json } from "@/lib/api";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { releaseExpiredReservations, sendDueReminders, sendDueResultEmails } from "@/services/cet.service";

/** Scheduled job (every 5 minutes): exam-day reminders from 8:00 AM IST, score emails 5 minutes after each slot, expired seat holds. */
export const GET = handler(async (req) => {
  const secret = env.cronSecret;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new AppError("UNAUTHENTICATED", "Invalid cron secret.");
  const released = await releaseExpiredReservations();
  return json({ ...(await sendDueReminders()), ...(await sendDueResultEmails()), released });
});
