import "server-only";
import { connectDB } from "@/lib/db";
import { Course, EntranceExam, ExaminationSlot } from "@/models";
import { CATEGORY_LABEL, dateLabel, slotLabel } from "@/lib/cet";
import { getAutoOffer } from "./cet.service";
import { publicSupportContact } from "./support.service";

/**
 * Live facts for the public home page, read from the portal itself: open entrance examinations, upcoming exam days and
 * slots (with free seats), programmes and the Help Desk contact. Never throws – the home page must always load.
 */
export async function landingInfo(now = new Date()) {
  try {
    await connectDB();
    const [exams, courses, offer, contact] = await Promise.all([
      EntranceExam.find({ status: "published", registrationStart: { $lte: now }, registrationEnd: { $gte: now } }).sort({ registrationEnd: 1 }).lean(),
      Course.find({ isActive: true }).sort({ category: 1, name: 1 }).lean(),
      getAutoOffer(now).catch(() => null),
      publicSupportContact().catch(() => null),
    ]);
    const slots = exams.length
      ? await ExaminationSlot.find({ entranceExamId: { $in: exams.map((e) => e._id) }, status: "open", startAt: { $gt: now } }).sort({ startAt: 1 }).limit(400).lean()
      : [];
    const free = (s: (typeof slots)[number]) => (s.capacity == null ? null : Math.max(0, s.capacity - s.reservedSeats - s.confirmedBookings));
    const bookable = slots.filter((s) => free(s) !== 0);

    // Exam days with their slots (first 6 days).
    const byDate = new Map<string, { date: string; label: string; weekday: string; slots: { label: string; seats: number | null }[] }>();
    for (const s of bookable) {
      if (!byDate.has(s.date)) {
        if (byDate.size >= 6) continue;
        const d = new Date(`${s.date}T12:00:00+05:30`);
        byDate.set(s.date, { date: s.date, label: dateLabel(s.date), weekday: d.toLocaleDateString("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" }), slots: [] });
      }
      const day = byDate.get(s.date)!;
      if (!day.slots.some((x) => x.label === slotLabel(s))) day.slots.push({ label: slotLabel(s), seats: free(s) });
    }
    const allDates = [...new Set(bookable.map((s) => s.date))];
    const discount = offer?.active ? offer.percent : 0;
    const fees = exams.map((e) => Math.round(e.fee * (1 - discount / 100)));
    return {
      open: exams.length > 0 && bookable.length > 0,
      registrationCloses: exams.length ? exams[0].registrationEnd : null,
      firstDate: allDates[0] ? dateLabel(allDates[0]) : null,
      lastDate: allDates.length ? dateLabel(allDates[allDates.length - 1]) : null,
      nextSlot: bookable[0] ? `${dateLabel(bookable[0].date)} · ${slotLabel(bookable[0])}` : null,
      examDays: allDates.length,
      slotCount: bookable.length,
      days: [...byDate.values()],
      minFee: fees.length ? Math.min(...fees) : null,
      originalFee: exams.length ? Math.min(...exams.map((e) => e.fee)) : null,
      discount,
      programmes: courses.map((c) => ({ name: c.name, category: CATEGORY_LABEL[c.category] ?? c.category, branches: (c.branches ?? []).length })),
      contact,
    };
  } catch (err) {
    console.error("[landing]", err);
    return { open: false, registrationCloses: null, firstDate: null, lastDate: null, nextSlot: null, examDays: 0, slotCount: 0, days: [], minFee: null, originalFee: null, discount: 0, programmes: [], contact: null };
  }
}
