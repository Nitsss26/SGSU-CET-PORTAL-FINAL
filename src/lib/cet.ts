/** Shared CET helpers (no server-only imports, usable in client components). */

export const CET_TZ = "Asia/Kolkata";
export const REPORTING_MINUTES = 10;

export const QUALIFICATIONS = [
  { value: "12th_appearing", label: "12th Appearing / Appeared" },
  { value: "12th_passed", label: "12th Passed" },
  { value: "college", label: "College Student (1st–4th Year)" },
  { value: "graduate", label: "Graduate" },
] as const;
export type Qualification = (typeof QUALIFICATIONS)[number]["value"];

export const CATEGORY_LABEL: Record<string, string> = { technical: "Technical", non_technical: "Non-Technical" };

/** "2026-12-10" + "14:00" in India time → UTC Date. */
export function istDateTime(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+05:30`);
}

/** Every calendar date from start to end (inclusive), YYYY-MM-DD. */
export function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last && out.length < 366) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** True when a slot ends after midnight (e.g. 23:30 – 01:00). */
export function endsNextDay(start: string, end: string) {
  return end < start;
}

/** Slot length in minutes; an end time earlier than the start time means the next day (0 = same time, invalid). */
export function minutesBetween(start: string, end: string) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const d = eh * 60 + em - (sh * 60 + sm);
  return d < 0 ? d + 24 * 60 : d;
}

export function time12(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
}

export function slotLabel(s: { start: string; end: string }) {
  return `${time12(s.start)} – ${time12(s.end)}${endsNextDay(s.start, s.end) ? " (next day)" : ""}`;
}

export function dateLabel(date: string) {
  return new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: CET_TZ });
}

export type EntryStatus = "upcoming" | "reporting" | "live" | "completed" | "expired";
export const ENTRY_STATUS_LABEL: Record<EntryStatus, string> = { upcoming: "Upcoming", reporting: "Reporting Open", live: "Live", completed: "Completed", expired: "Expired" };

/** Status of a booked slot at `now` (server time). */
export function entryStatus(startAt: Date | string, endAt: Date | string, now: Date, completed = false): EntryStatus {
  if (completed) return "completed";
  const s = new Date(startAt).getTime();
  const e = new Date(endAt).getTime();
  const t = now.getTime();
  if (t >= e) return "expired";
  if (t >= s) return "live";
  if (t >= s - REPORTING_MINUTES * 60_000) return "reporting";
  return "upcoming";
}

/** Days / hours / minutes / seconds until `ms`. */
export function countdownParts(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(t / 86400), hours: Math.floor((t % 86400) / 3600), minutes: Math.floor((t % 3600) / 60), seconds: t % 60 };
}

/** Minimum age (completed years, India date) to register for SGSU CET. */
export const MIN_REGISTRATION_AGE = 15;

/** Today's date in India as YYYY-MM-DD. */
export function todayIst(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/** Completed years between a date of birth (YYYY-MM-DD) and a day (YYYY-MM-DD); null for an invalid date. */
export function ageInYears(dob: string, on: string = todayIst()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob ?? "");
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(on);
  if (!m || !t) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  let age = Number(t[1]) - y;
  if (Number(t[2]) < mo || (Number(t[2]) === mo && Number(t[3]) < d)) age -= 1;
  return age;
}

/** Latest date of birth that is old enough today (for the date picker's max). */
export function latestEligibleDob(on: string = todayIst()) {
  const [y, m, d] = on.split("-").map(Number);
  const target = new Date(Date.UTC(y - MIN_REGISTRATION_AGE, m - 1, d));
  // 29 Feb → 28 Feb when the target year is not a leap year.
  if (target.getUTCMonth() !== m - 1) target.setUTCDate(0);
  return target.toISOString().slice(0, 10);
}