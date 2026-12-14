"use client";

import { useEffect, useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { api, ApiError } from "@/lib/client-api";
import { semesterLabel, semestersOfYear, yearLabel, type ExamAudience } from "@/lib/academic";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/states";
import { Checkbox } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export interface BranchOption {
  id: string;
  name: string;
  code: string;
  program: string;
  department: string;
  durationYears: number;
  semestersPerYear: number;
}

export function useBranches() {
  const r = useApi<{ items: BranchOption[] }>("/api/branches");
  return { branches: r.data?.items ?? [], loading: r.loading, error: r.error };
}

export interface AcademicProfileValue {
  program: string;
  branchId: string | null;
  academicYear: number | null;
  semester: number | null;
  admissionYear: number | null;
  section: string;
  verified?: boolean;
}

const EMPTY: AcademicProfileValue = { program: "", branchId: null, academicYear: null, semester: null, admissionYear: null, section: "" };

/**
 * Academic profile editor. Students use it until the CET Entrance Cell confirms the profile;
 * administrators use it on the student page (saving there confirms the profile).
 */
export function AcademicProfileForm({ endpoint, admin = false, onSaved }: { endpoint: string; admin?: boolean; onSaved?: () => void }) {
  const { branches } = useBranches();
  const current = useApi<{ profile: (AcademicProfileValue & { verified: boolean }) | null }>(endpoint);
  const [v, setV] = useState<AcademicProfileValue>(EMPTY);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Sync the form once the saved profile arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (current.data) setV({ ...EMPTY, ...(current.data.profile ?? {}) });
  }, [current.data]);
  const branch = branches.find((b) => b.id === v.branchId);
  const per = branch?.semestersPerYear ?? 2;
  const years = Array.from({ length: branch?.durationYears ?? 4 }, (_, i) => i + 1);
  const sems = v.academicYear ? semestersOfYear(v.academicYear, per) : [];
  const locked = !admin && !!current.data?.profile?.verified;
  const thisYear = new Date().getFullYear();

  async function save() {
    setBusy(true);
    try {
      await api(endpoint, { method: "PUT", json: { ...v, program: v.program || branch?.program || "" } });
      toast.success(admin ? "Academic profile saved and confirmed." : "Academic profile saved. The CET Entrance Cell will confirm it.");
      await current.reload(true);
      onSaved?.();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="academic-profile-form">
      {current.data?.profile?.verified ? (
        <Alert variant="success" icon={ShieldCheck} title="Confirmed by the CET Entrance Cell">
          {admin ? "Saving changes keeps the profile confirmed." : "Your profile is used to decide which branch, year and semester examinations you can take. Contact the CET Entrance Cell to change it."}
        </Alert>
      ) : (
        !admin && <Alert variant="info" title="Not confirmed yet">Examinations assigned to a branch, year or semester become available once the CET Entrance Cell confirms your profile. Entrance and open examinations are not affected.</Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Branch" htmlFor="ap-branch">
          <Select
            id="ap-branch"
            disabled={locked}
            value={v.branchId ?? ""}
            onChange={(e) => {
              const b = branches.find((x) => x.id === e.target.value);
              setV({ ...v, branchId: e.target.value || null, program: b?.program ?? v.program, academicYear: null, semester: null });
            }}
          >
            <option value="">Select branch</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
          </Select>
        </Field>
        <Field label="Program" htmlFor="ap-program">
          <Input id="ap-program" disabled={locked} value={v.program} maxLength={80} placeholder={branch?.program || "e.g. B.Tech"} onChange={(e) => setV({ ...v, program: e.target.value })} />
        </Field>
        <Field label="Academic year" htmlFor="ap-year">
          <Select id="ap-year" disabled={locked || !v.branchId} value={v.academicYear ?? ""} onChange={(e) => setV({ ...v, academicYear: e.target.value ? Number(e.target.value) : null, semester: null })}>
            <option value="">Select year</option>
            {years.map((y) => <option key={y} value={y}>{yearLabel(y)}</option>)}
          </Select>
        </Field>
        <Field label="Semester" htmlFor="ap-sem">
          <Select id="ap-sem" disabled={locked || !v.academicYear} value={v.semester ?? ""} onChange={(e) => setV({ ...v, semester: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Select semester</option>
            {sems.map((s) => <option key={s} value={s}>{semesterLabel(s, per)}</option>)}
          </Select>
        </Field>
        <Field label="Admission year" htmlFor="ap-adm">
          <Input id="ap-adm" type="number" disabled={locked} min={1990} max={thisYear + 1} value={v.admissionYear ?? ""} onChange={(e) => setV({ ...v, admissionYear: e.target.value ? Number(e.target.value) : null })} />
        </Field>
        <Field label="Section (optional)" htmlFor="ap-sec">
          <Input id="ap-sec" disabled={locked} maxLength={10} value={v.section} onChange={(e) => setV({ ...v, section: e.target.value.toUpperCase() })} />
        </Field>
      </div>
      {!branches.length && <p className="text-sm text-muted-foreground">No branches have been configured yet.</p>}
      {!locked && (
        <div className="flex justify-end">
          <Button onClick={save} loading={busy} disabled={!v.branchId || !v.academicYear || !v.semester} data-testid="academic-profile-save">
            {admin ? "Save & confirm profile" : "Save academic profile"}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Audience picker for examinations: open to all, or restricted to branches / years / semesters / sections. */
export function AudiencePicker({ value, onChange }: { value: ExamAudience; onChange: (a: ExamAudience) => void }) {
  const { branches } = useBranches();
  const chosen = branches.filter((b) => value.branchIds.includes(b.id));
  // Use the structure of the selected branches (all branches if none selected); fall back to 4 × 2.
  const pool = chosen.length ? chosen : branches;
  const maxYears = Math.max(4, ...pool.map((b) => b.durationYears));
  const per = pool.length && pool.every((b) => b.semestersPerYear === pool[0].semestersPerYear) ? pool[0].semestersPerYear : 2;
  const years = Array.from({ length: maxYears }, (_, i) => i + 1);
  const semOptions = useMemo(() => (value.years.length ? value.years : years).flatMap((y) => semestersOfYear(y, per)), [value.years, years, per]);
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const [sectionText, setSectionText] = useState(value.sections.join(", "));

  return (
    <div className="space-y-3" data-testid="audience-picker">
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Who can take this examination">
        {(
          [
            ["open", "Open to all students", "Entrance and general assessments: anyone with the link or code."],
            ["restricted", "Assigned to academic groups", "Only students whose confirmed profile matches the branches, years and semesters below."],
          ] as const
        ).map(([mode, title, text]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={value.mode === mode}
            onClick={() => onChange({ ...value, mode })}
            className={cn("rounded-lg border p-3 text-left transition-colors", value.mode === mode ? "border-primary bg-primary-soft ring-1 ring-primary" : "hover:bg-muted/50")}
          >
            <span className="block text-sm font-semibold">{title}</span>
            <span className="block text-xs text-muted-foreground">{text}</span>
          </button>
        ))}
      </div>
      {value.mode === "restricted" && (
        <div className="space-y-3 rounded-lg border p-3">
          <div>
            <p className="mb-1.5 text-sm font-medium">Branches <span className="font-normal text-muted-foreground">(none selected = all branches)</span></p>
            {!branches.length ? (
              <p className="text-sm text-muted-foreground">No active branches. Add them under Academic Management → Branches.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => (
                  <label key={b.id} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm", value.branchIds.includes(b.id) && "border-primary bg-primary-soft")}>
                    <Checkbox checked={value.branchIds.includes(b.id)} onCheckedChange={() => onChange({ ...value, branchIds: toggle(value.branchIds, b.id) })} aria-label={b.name} />
                    {b.name} <Badge variant="outline">{b.code}</Badge>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Academic years <span className="font-normal text-muted-foreground">(none = all)</span></p>
            <div className="flex flex-wrap gap-2">
              {years.map((y) => (
                <label key={y} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm", value.years.includes(y) && "border-primary bg-primary-soft")}>
                  <Checkbox checked={value.years.includes(y)} onCheckedChange={() => {
                    const ys = toggle(value.years, y);
                    // Drop semesters that no longer belong to a selected year.
                    const allowed = new Set((ys.length ? ys : years).flatMap((yy) => semestersOfYear(yy, per)));
                    onChange({ ...value, years: ys, semesters: value.semesters.filter((s) => allowed.has(s)) });
                  }} aria-label={yearLabel(y)} />
                  {yearLabel(y)}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Semesters <span className="font-normal text-muted-foreground">(filtered by the selected years; none = all)</span></p>
            <div className="flex flex-wrap gap-2">
              {semOptions.map((s) => (
                <label key={s} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm", value.semesters.includes(s) && "border-primary bg-primary-soft")}>
                  <Checkbox checked={value.semesters.includes(s)} onCheckedChange={() => onChange({ ...value, semesters: toggle(value.semesters, s) })} aria-label={semesterLabel(s, per)} />
                  {semesterLabel(s, per)}
                </label>
              ))}
            </div>
          </div>
          <Field label="Sections (optional, comma separated)" htmlFor="aud-sections">
            <Input
              id="aud-sections"
              value={sectionText}
              placeholder="e.g. A, B"
              onChange={(e) => {
                setSectionText(e.target.value);
                onChange({ ...value, sections: [...new Set(e.target.value.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean))].slice(0, 20) });
              }}
              className="max-w-xs"
            />
          </Field>
        </div>
      )}
    </div>
  );
}

/**
 * "Examination For": 12th Passed or College Student. College exams need branch(es) and year(s);
 * the semester is optional information and never hides the exam from a student.
 */
export function ExamForPicker({ value, onChange, number }: { value: ExamAudience; onChange: (a: ExamAudience) => void; number?: number }) {
  const { branches } = useBranches();
  const cat = value.category ?? "any";
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const years = [1, 2, 3, 4];
  const chosen = branches.filter((b) => value.branchIds.includes(b.id));
  const per = chosen[0]?.semestersPerYear ?? 2;
  const semOptions = (value.years.length ? value.years : years).flatMap((y) => semestersOfYear(y, per));
  const pick = (c: "12th_passed" | "college") =>
    onChange(c === "12th_passed" ? { category: c, mode: "open", branchIds: [], years: [], semesters: [], sections: [] } : { ...value, category: c, mode: "restricted", sections: [] });
  return (
    <div className="space-y-3" data-testid="exam-for">
      <p className="text-sm font-semibold">{number ? `${number}. ` : ""}Examination For <span className="text-danger">*</span></p>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Examination For">
        {(
          [
            ["12th_passed", "12th Passed", "All 12th-passed students can see it."],
            ["college", "College Student (1st–4th Year)", "Only students of the chosen branch and year."],
          ] as const
        ).map(([k, title, text]) => (
          <button key={k} type="button" role="radio" aria-checked={cat === k} data-testid={`exam-for-${k}`} onClick={() => pick(k)}
            className={cn("rounded-lg border p-3 text-left transition-colors", cat === k ? "border-primary bg-primary-soft ring-1 ring-primary" : "hover:bg-muted/50")}>
            <span className="block text-sm font-semibold">{title}</span>
            <span className="block text-xs text-muted-foreground">{text}</span>
          </button>
        ))}
      </div>
      {cat === "college" && (
        <div className="space-y-3 rounded-lg border p-3">
          <div>
            <p className="mb-1.5 text-sm font-medium">Branch <span className="text-danger">*</span></p>
            {!branches.length ? (
              <p className="text-sm text-muted-foreground">No active branches. Add them under Academic Management → Branches.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => (
                  <label key={b.id} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm", value.branchIds.includes(b.id) && "border-primary bg-primary-soft")}>
                    <Checkbox checked={value.branchIds.includes(b.id)} onCheckedChange={() => onChange({ ...value, branchIds: toggle(value.branchIds, b.id) })} aria-label={b.name} />
                    {b.name} <Badge variant="outline">{b.code}</Badge>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Academic Year <span className="text-danger">*</span></p>
            <div className="flex flex-wrap gap-2">
              {years.map((y) => (
                <label key={y} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm", value.years.includes(y) && "border-primary bg-primary-soft")}>
                  <Checkbox checked={value.years.includes(y)} onCheckedChange={() => {
                    const ys = toggle(value.years, y);
                    const allowed = new Set((ys.length ? ys : years).flatMap((yy) => semestersOfYear(yy, per)));
                    onChange({ ...value, years: ys, semesters: value.semesters.filter((s) => allowed.has(s)) });
                  }} aria-label={yearLabel(y)} />
                  {yearLabel(y)}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Semester <span className="font-normal text-muted-foreground">(optional, shown on the card only)</span></p>
            <div className="flex flex-wrap gap-2">
              {semOptions.map((s) => (
                <label key={s} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm", value.semesters.includes(s) && "border-primary bg-primary-soft")}>
                  <Checkbox checked={value.semesters.includes(s)} onCheckedChange={() => onChange({ ...value, semesters: toggle(value.semesters, s) })} aria-label={`Semester ${s}`} />
                  Semester {s}
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Problems with the "Examination For" choice (empty = fine). */
export function examForIssues(a: ExamAudience): string[] {
  const out: string[] = [];
  if (a.category !== "12th_passed" && a.category !== "college") out.push("Choose who the examination is for: 12th Passed or College Student.");
  if (a.category === "college") {
    if (!a.branchIds.length) out.push("Choose the branch for this college examination.");
    if (!a.years.length) out.push("Choose the academic year for this college examination.");
  }
  return out;
}
