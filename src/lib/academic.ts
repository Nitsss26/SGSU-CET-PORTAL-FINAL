/**
 * Academic structure (branches, years, semesters) and examination audience rules.
 * Pure functions shared by the server (eligibility) and the browser (pickers, summaries).
 */

const ORDINAL_WORDS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"];

export const MAX_PROGRAM_YEARS = 6;
export const MAX_SEMESTERS_PER_YEAR = 3;

export function ordinalWord(n: number): string {
  return ORDINAL_WORDS[n - 1] ?? `${n}th`;
}

/** "First Year" … */
export function yearLabel(year: number): string {
  return `${ordinalWord(year)} Year`;
}

/** Semester numbers run through the whole programme: year 2 of a 2-semester structure holds semesters 3 and 4. */
export function semestersOfYear(year: number, semestersPerYear = 2): number[] {
  return Array.from({ length: semestersPerYear }, (_, i) => (year - 1) * semestersPerYear + i + 1);
}

export function yearOfSemester(semester: number, semestersPerYear = 2): number {
  return Math.ceil(semester / semestersPerYear);
}

/** "First Year – Second Semester" */
export function semesterLabel(semester: number, semestersPerYear = 2): string {
  return `${yearLabel(yearOfSemester(semester, semestersPerYear))} – ${ordinalWord(semester)} Semester`;
}

export interface ProgramStructure {
  durationYears: number;
  semestersPerYear: number;
}

export function semesterOptions(s: ProgramStructure, years?: number[]) {
  const ys = years?.length ? years : Array.from({ length: s.durationYears }, (_, i) => i + 1);
  return ys.flatMap((y) => semestersOfYear(y, s.semestersPerYear).map((sem) => ({ value: sem, year: y, label: semesterLabel(sem, s.semestersPerYear) })));
}

/** The two academic categories a student registers under. */
export const ACADEMIC_CATEGORIES = ["12th_passed", "college"] as const;
export type AcademicCategory = (typeof ACADEMIC_CATEGORIES)[number];
export const ACADEMIC_CATEGORY_LABELS: Record<AcademicCategory, string> = { "12th_passed": "12th Passed", college: "College Student (1st–4th Year)" };
export const NOT_ASSIGNED = "This examination is not assigned to your academic category.";

export interface AcademicProfile {
  /** "12th_passed" or "college"; null for accounts created before categories existed. */
  category?: AcademicCategory | null;
  program?: string;
  branchId?: string | null;
  academicYear?: number | null;
  semester?: number | null;
  admissionYear?: number | null;
  section?: string;
  /** Set by the CET Entrance Cell; only confirmed profiles count for restricted examinations. */
  verified?: boolean;
}

export type AudienceMode = "open" | "restricted";

export interface ExamAudience {
  /**
   * Who the exam is for. "12th_passed": every 12th-passed student. "college": students of the chosen
   * branches and years (semester is information only and never hides an exam). "any": older exams,
   * which keep their original open/restricted rule.
   */
  category?: "any" | AcademicCategory;
  mode: AudienceMode;
  branchIds: string[];
  years: number[];
  semesters: number[];
  sections: string[];
}

export const OPEN_AUDIENCE: ExamAudience = { category: "any", mode: "open", branchIds: [], years: [], semesters: [], sections: [] };

export function normalizeSection(s: string | undefined | null): string {
  return (s ?? "").trim().toUpperCase();
}

export type EligibilityResult = { eligible: true } | { eligible: false; reason: string };

/**
 * Whether a student may take an examination. Open examinations (e.g. entrance assessments) admit
 * every student. Restricted examinations need an academic profile matching every criterion the
 * examination sets (an empty list means "any"). When the exam requires verification, the profile must
 * also have been confirmed by the CET Entrance Cell.
 */
export function checkEligibility(audience: ExamAudience | null | undefined, profile: AcademicProfile | null | undefined, opts: { requireVerified?: boolean } = {}): EligibilityResult {
  // Verification by the CET Entrance Cell is optional per exam (security profile setting).
  if (opts.requireVerified && (!profile || !profile.verified))
    return { eligible: false, reason: "This examination is only for students whose academic profile (branch, year and semester) has been confirmed by the CET Entrance Cell. Please contact the CET Entrance Cell." };
  const category = audience?.category ?? "any";
  if (category === "12th_passed") return profile?.category === "12th_passed" ? { eligible: true } : { eligible: false, reason: NOT_ASSIGNED };
  if (category === "college") {
    // Category, branch and year decide; the semester is information only.
    if (profile?.category !== "college") return { eligible: false, reason: NOT_ASSIGNED };
    if (audience!.branchIds.length && (!profile.branchId || !audience!.branchIds.includes(String(profile.branchId)))) return { eligible: false, reason: NOT_ASSIGNED };
    if (audience!.years.length && (!profile.academicYear || !audience!.years.includes(profile.academicYear))) return { eligible: false, reason: NOT_ASSIGNED };
    return { eligible: true };
  }
  // Older exams ("any"): open admits everyone; restricted matches branch, year and section.
  if (!audience || audience.mode !== "restricted") return { eligible: true };
  const notFor = "This examination is assigned to a specific group of students and your academic profile does not match it.";
  if (!profile || (!profile.branchId && !profile.academicYear && !profile.semester))
    return { eligible: false, reason: "This examination is for a specific branch, year or semester. Add your branch, year and semester to your profile first." };
  if (audience.branchIds.length && (!profile.branchId || !audience.branchIds.includes(String(profile.branchId)))) return { eligible: false, reason: notFor };
  if (audience.years.length && (!profile.academicYear || !audience.years.includes(profile.academicYear))) return { eligible: false, reason: notFor };
  if (audience.sections.length && !audience.sections.map(normalizeSection).includes(normalizeSection(profile.section))) return { eligible: false, reason: notFor };
  return { eligible: true };
}

/** Two audiences overlap when some student could belong to both (used for repeat control). */
export function audiencesOverlap(a: ExamAudience | null | undefined, b: ExamAudience | null | undefined): boolean {
  const ca = a?.category ?? "any";
  const cb = b?.category ?? "any";
  if (ca !== "any" && cb !== "any" && ca !== cb) return false;
  if (ca === "12th_passed" || cb === "12th_passed") return true;
  const ra = !!a && (a.mode === "restricted" || ca === "college");
  const rb = !!b && (b.mode === "restricted" || cb === "college");
  if (!a || !b || !ra || !rb) return true;
  const meet = <T,>(x: T[], y: T[]) => !x.length || !y.length || x.some((v) => y.includes(v));
  return meet(a.branchIds.map(String), b.branchIds.map(String)) && meet(a.years, b.years) && meet(a.semesters, b.semesters) && meet(a.sections.map(normalizeSection), b.sections.map(normalizeSection));
}

/** Short human summary, e.g. "CSE, IT · Second Year · Third Semester · Section A". */
export function audienceSummary(audience: ExamAudience | null | undefined, branchName: (id: string) => string = (id) => id, semestersPerYear = 2): string {
  if (audience?.category === "12th_passed") return "12th Passed students";
  if (audience?.category === "college") {
    const parts = ["College", audience.branchIds.length ? audience.branchIds.map(branchName).join(", ") : "All branches", audience.years.length ? audience.years.map(yearLabel).join(", ") : "All years"];
    if (audience.semesters.length) parts.push(`Semester ${audience.semesters.join(", ")}`);
    return parts.join(" · ");
  }
  if (!audience || audience.mode !== "restricted") return "Open to all students";
  const parts: string[] = [];
  parts.push(audience.branchIds.length ? audience.branchIds.map(branchName).join(", ") : "All branches");
  if (audience.semesters.length) parts.push(audience.semesters.map((s) => semesterLabel(s, semestersPerYear)).join(", "));
  else if (audience.years.length) parts.push(audience.years.map(yearLabel).join(", "));
  if (audience.sections.length) parts.push(`Section ${audience.sections.join(", ")}`);
  return parts.join(" · ");
}

/** Plain audience object from a stored document (ObjectIds as strings). */
export function toAudience(a: unknown): ExamAudience {
  const x = (a ?? {}) as { category?: string; mode?: string; branchIds?: unknown[]; years?: number[]; semesters?: number[]; sections?: string[] };
  return {
    category: x.category === "12th_passed" || x.category === "college" ? x.category : "any",
    mode: x.mode === "restricted" ? "restricted" : "open",
    branchIds: (x.branchIds ?? []).map(String),
    years: [...(x.years ?? [])],
    semesters: [...(x.semesters ?? [])],
    sections: [...(x.sections ?? [])],
  };
}
