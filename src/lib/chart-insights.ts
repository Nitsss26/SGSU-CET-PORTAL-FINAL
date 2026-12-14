/**
 * Plain-language one-line takeaways shown under each dashboard chart, so that
 * someone who does not read charts can still understand what the data says.
 * Pure functions: no React, no I/O.
 */

const n = (v: number) => v.toLocaleString("en-IN");
const pct = (v: number) => `${Math.round(v)}%`;

export function participationInsight(rows: { date: string; started: number; completed: number }[]): string | undefined {
  const started = rows.reduce((a, r) => a + (r.started || 0), 0);
  const completed = rows.reduce((a, r) => a + (r.completed || 0), 0);
  if (!started && !completed) return undefined;
  const busiest = rows.reduce((best, r) => (r.started > best.started ? r : best), rows[0]);
  const rate = started ? ` (${pct((completed / started) * 100)} of them)` : "";
  return `In the last 30 days, ${n(started)} exam attempts were started and ${n(completed)} were finished${rate}. Busiest day: ${busiest.date} with ${n(busiest.started)} attempts.`;
}

/** Ranges look like "60–80%". Lower bound is read from the start of the label. */
function lowerBound(range: string) {
  const m = range.match(/^(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : NaN;
}

export function distributionInsight(rows: { range: string; count: number }[], passPercent = 40): string | undefined {
  const total = rows.reduce((a, r) => a + (r.count || 0), 0);
  if (!total) return undefined;
  const top = rows.reduce((best, r) => (r.count > best.count ? r : best), rows[0]);
  const below = rows.filter((r) => lowerBound(r.range) < passPercent).reduce((a, r) => a + r.count, 0);
  const parts = [`Most students (${n(top.count)} of ${n(total)}) scored ${top.range}.`];
  if (below) parts.push(`${n(below)} ${below === 1 ? "student" : "students"} scored below ${passPercent}%.`);
  else parts.push(`Nobody scored below ${passPercent}%.`);
  return parts.join(" ");
}

export function bestWorstInsight<T extends Record<string, string | number>>(rows: T[], nameKey: keyof T, valueKey: keyof T, noun: string): string | undefined {
  const valid = rows.filter((r) => Number.isFinite(Number(r[valueKey])));
  if (!valid.length) return undefined;
  const sorted = [...valid].sort((a, b) => Number(b[valueKey]) - Number(a[valueKey]));
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  if (sorted.length === 1) return `${String(best[nameKey])}: ${pct(Number(best[valueKey]))}.`;
  if (Number(best[valueKey]) === Number(worst[valueKey])) return `Every ${noun} is at the same level (${pct(Number(best[valueKey]))}).`;
  return `Best ${noun}: ${String(best[nameKey])} (${pct(Number(best[valueKey]))}). Needs the most attention: ${String(worst[nameKey])} (${pct(Number(worst[valueKey]))}).`;
}

export function difficultyInsight(rows: { difficulty: string; accuracy: number }[]): string | undefined {
  const get = (d: string) => rows.find((r) => r.difficulty === d)?.accuracy;
  const easy = get("Easy");
  const hard = get("Hard");
  if (easy === undefined && hard === undefined) return undefined;
  if (easy !== undefined && hard !== undefined) {
    const msg = `Students get ${pct(easy)} of easy questions right and ${pct(hard)} of hard ones.`;
    return hard > easy ? `${msg} Hard questions are doing better than easy ones, so the difficulty tags may need a review.` : msg;
  }
  const only = rows[0];
  return `Students get ${pct(only.accuracy)} of ${only.difficulty.toLowerCase()} questions right.`;
}

/** Overall summary sentences for the top of the admin dashboard. */
export function dashboardSummary(input: {
  students: number;
  activeExams: number;
  attempts: number;
  averageScore: number | null;
  passPercentage: number | null;
  subjects?: { subject: string; averagePercentage: number }[];
}): string[] {
  const out: string[] = [];
  out.push(`${n(input.students)} students are registered and ${n(input.attempts)} exam attempts have been made so far.`);
  out.push(input.activeExams ? `${n(input.activeExams)} ${input.activeExams === 1 ? "exam is" : "exams are"} open for students right now.` : "No exam is open for students right now.");
  if (input.averageScore !== null && input.passPercentage !== null) out.push(`On average students score ${pct(input.averageScore)}, and ${pct(input.passPercentage)} of attempts pass.`);
  const subs = (input.subjects ?? []).filter((s) => Number.isFinite(s.averagePercentage));
  if (subs.length > 1) {
    const sorted = [...subs].sort((a, b) => a.averagePercentage - b.averagePercentage);
    out.push(`The weakest subject is ${sorted[0].subject} (${pct(sorted[0].averagePercentage)}); the strongest is ${sorted[sorted.length - 1].subject} (${pct(sorted[sorted.length - 1].averagePercentage)}).`);
  }
  return out;
}
