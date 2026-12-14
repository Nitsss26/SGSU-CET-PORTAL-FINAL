"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Home, LogIn, Send } from "lucide-react";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { CATEGORY_LABEL, QUALIFICATIONS, ageInYears, latestEligibleDob, MIN_REGISTRATION_AGE } from "@/lib/cet";
import { BOARDS, CITIES_BY_STATE, OTHER, STATES } from "@/lib/india";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";

interface Course { id: string; name: string; category: "technical" | "non_technical"; branches: string[]; eligibleQualifications: string[] }

const EMPTY = {
  fullName: "", fatherName: "", motherName: "", dateOfBirth: "", gender: "", email: "", confirmEmail: "", mobile: "", guardianMobile: "",
  address: { line: "", city: "", district: "", state: "", pin: "" },
  qualification: "" as string,
  academic: { schoolName: "", board: "", stream: "", passingYear: "", percentage: "", collegeName: "", currentCourse: "", currentBranch: "", academicYear: "", enrollmentNumber: "", admissionYear: "" },
  courseId: "", branch: "",
};

/**
 * SGSU CET Registration (free): personal and academic details → preferred course & branch → submit. Login credentials
 * are emailed immediately; the slot is booked and paid after logging in.
 */
export function CetRegistrationForm() {
  const [v, setV] = useState(EMPTY);
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [cityOther, setCityOther] = useState(false);
  const [boardOther, setBoardOther] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ applicationNumber: string; email: string; emailStatus: string } | null>(null);
  const courses = useApi<{ courses: Course[] }>("/api/public/cet/courses");
  const course = courses.data?.courses.find((c) => c.id === v.courseId) ?? null;
  const courseList = (courses.data?.courses ?? []).filter((c) => !v.qualification || c.eligibleQualifications.includes(v.qualification));
  const set = (k: string, val: string) => setV((p) => ({ ...p, [k]: val }));
  const setA = (k: string, val: string) => setV((p) => ({ ...p, academic: { ...p.academic, [k]: val } }));
  const setAd = (k: string, val: string) => setV((p) => ({ ...p, address: { ...p.address, [k]: val } }));
  const fe = (k: string) => fieldErr[k];
  const appearing = v.qualification === "12th_appearing";

  async function submit() {
    setErr(null);
    setFieldErr({});
    setBusy(true);
    try {
      const r = await api<{ applicationNumber: string; email: string; emailStatus: string }>("/api/public/cet/register", { method: "POST", json: v });
      setDone(r);
      setStep("done");
      window.scrollTo({ top: 0 });
    } catch (e) {
      const a = e as ApiError;
      setErr(a.message);
      const fields = (a.details as { fields?: Record<string, string> } | undefined)?.fields;
      if (fields) setFieldErr(fields);
      setStep("form");
    } finally {
      setBusy(false);
    }
  }
  const required = [v.fullName, v.fatherName, v.dateOfBirth, v.email, v.confirmEmail, v.mobile, v.address.line, v.address.city, v.address.state, v.address.pin, v.qualification, v.academic.schoolName, v.academic.board, v.academic.stream, v.academic.passingYear, v.courseId];
  const age = v.dateOfBirth ? ageInYears(v.dateOfBirth) : null;
  const ageError = !v.dateOfBirth ? null : age === null || age < 0 ? "Enter a valid date of birth." : age < MIN_REGISTRATION_AGE ? `You must be at least ${MIN_REGISTRATION_AGE} years old to register. Your age is ${age} year${age === 1 ? "" : "s"}.` : null;
  const ready = required.every(Boolean) && (!course?.branches.length || !!v.branch) && !ageError;

  if (step === "done" && done)
    return (
      <Card data-testid="registration-success" className="mx-auto max-w-2xl">
        <CardContent className="space-y-5 pt-6 text-center">
          <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">REGISTRATION SUCCESSFUL!</h1>
            <p className="mt-1 text-muted-foreground">Your SGSU CET registration has been completed successfully.</p>
          </div>
          <Alert variant={done.emailStatus === "failed" ? "warning" : "success"} title={done.emailStatus === "failed" ? "We could not send the email" : "Your Login Credentials Have Been Sent to Your Registered Email Address."}>
            {done.emailStatus === "failed" ? "Your registration is saved. Contact the CET Entrance Cell to receive your login credentials." : "Please check your inbox (and Spam / Promotions) and log in to complete your examination booking."}
          </Alert>
          <dl className="mx-auto grid max-w-md gap-2 text-left text-sm">
            {[
              ["Application Number", done.applicationNumber],
              ["Registered Email", done.email],
              ["Registration Status", "Completed"],
              ["Payment Status", "Pending"],
              ["Examination Booking", "Pending"],
            ].map(([k, val]) => (
              <div key={k} className="flex justify-between gap-3 border-b py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold" data-testid={k === "Application Number" ? "application-number" : undefined}>{val}</dd></div>
            ))}
          </dl>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild size="lg"><Link href="/login"><LogIn /> Go to Login</Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/"><Home /> Back to Home</Link></Button>
          </div>
        </CardContent>
      </Card>
    );

  if (step === "review")
    return (
      <Card data-testid="cet-review">
        <CardHeader>
          <CardTitle>Check your registration</CardTitle>
          <CardDescription>After submitting, only your preferred course and branch can be changed (from your dashboard, before booking).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {err && <Alert variant="danger">{err}</Alert>}
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[
              ["Student Name", v.fullName], ["Father's Name", v.fatherName], ["Date of Birth", v.dateOfBirth], ["Email", v.email], ["Mobile Number", v.mobile],
              ["Academic Qualification", QUALIFICATIONS.find((q) => q.value === v.qualification)?.label ?? ""], ["School", v.academic.schoolName], ["Board", v.academic.board], ["Stream", v.academic.stream],
              [appearing ? "Expected / Appearing Year" : "Passing Year", v.academic.passingYear],
              ["Preferred Course", course?.name ?? ""], ["Preferred Branch", v.branch || "—"], ["Examination Category", CATEGORY_LABEL[course?.category ?? ""] ?? ""],
            ].map(([k, val]) => (
              <div key={k} className="flex justify-between gap-3 border-b py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="break-words text-right font-medium">{val}</dd></div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setStep("form")}><ArrowLeft /> Edit details</Button>
            <Button onClick={() => void submit()} loading={busy} data-testid="submit-registration"><Send /> Submit Registration &amp; Get Login Credentials</Button>
          </div>
        </CardContent>
      </Card>
    );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">SGSU CET Registration</h1>
        <p className="text-muted-foreground">Scope Global Skills University × Geeks of Gurukul · Registration is free. Your login credentials are emailed right away; you book your examination slot and pay after logging in.</p>
      </div>
      {err && <Alert variant="danger">{err}</Alert>}
      <Card>
        <CardHeader><CardTitle>A. Personal details</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Field label="Full Name" htmlFor="fullName" required error={fe("fullName")}><Input id="fullName" value={v.fullName} onChange={(e) => set("fullName", e.target.value)} /></Field>
          <Field label="Father's Name" htmlFor="fatherName" required error={fe("fatherName")}><Input id="fatherName" value={v.fatherName} onChange={(e) => set("fatherName", e.target.value)} /></Field>
          <Field label="Mother's Name" htmlFor="motherName"><Input id="motherName" value={v.motherName} onChange={(e) => set("motherName", e.target.value)} /></Field>
          <Field label="Date of Birth" htmlFor="dob" required error={ageError ?? fe("dateOfBirth")} hint={!ageError && age !== null ? `Age: ${age} years` : `Minimum age ${MIN_REGISTRATION_AGE} years.`}>
            <Input id="dob" type="date" max={latestEligibleDob()} value={v.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} />
          </Field>
          <Field label="Gender" htmlFor="gender"><Select id="gender" value={v.gender} onChange={(e) => set("gender", e.target.value)}><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></Select></Field>
          <Field label="Mobile Number" htmlFor="mobile" required error={fe("mobile")}><Input id="mobile" inputMode="tel" value={v.mobile} onChange={(e) => set("mobile", e.target.value)} /></Field>
          <Field label="Email Address" htmlFor="email" required error={fe("email")}><Input id="email" type="email" value={v.email} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="Confirm Email Address" htmlFor="confirmEmail" required error={fe("confirmEmail")}><Input id="confirmEmail" type="email" value={v.confirmEmail} onChange={(e) => set("confirmEmail", e.target.value)} /></Field>
          <Field label="Parent / Guardian Mobile" htmlFor="guardianMobile" error={fe("guardianMobile")}><Input id="guardianMobile" inputMode="tel" value={v.guardianMobile} onChange={(e) => set("guardianMobile", e.target.value)} /></Field>
          <Field label="Residential Address" htmlFor="addr" required className="md:col-span-3"><Input id="addr" value={v.address.line} onChange={(e) => setAd("line", e.target.value)} /></Field>
          <Field label="State / Union Territory" htmlFor="state" required>
            <Select id="state" value={v.address.state} onChange={(e) => { setAd("state", e.target.value); setAd("city", ""); setCityOther(false); }}>
              <option value="">Select state…</option>
              {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="City" htmlFor="city" required>
            {cityOther ? (
              <div className="flex gap-2">
                <Input id="city" placeholder="Type your city" value={v.address.city} onChange={(e) => setAd("city", e.target.value)} />
                <Button type="button" variant="ghost" size="sm" onClick={() => { setCityOther(false); setAd("city", ""); }}>List</Button>
              </div>
            ) : (
              <Select id="city" value={v.address.city} disabled={!v.address.state} onChange={(e) => (e.target.value === OTHER ? (setCityOther(true), setAd("city", "")) : setAd("city", e.target.value))}>
                <option value="">{v.address.state ? "Select city…" : "Select the state first"}</option>
                {(CITIES_BY_STATE[v.address.state] ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
                {v.address.state && <option value={OTHER}>Other (type your city)</option>}
              </Select>
            )}
          </Field>
          <Field label="District" htmlFor="district"><Input id="district" value={v.address.district} onChange={(e) => setAd("district", e.target.value)} /></Field>
          <Field label="PIN Code" htmlFor="pin" required error={fe("address.pin")}><Input id="pin" inputMode="numeric" maxLength={6} value={v.address.pin} onChange={(e) => setAd("pin", e.target.value)} /></Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>B. Current academic details</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Field label="Current Academic Qualification" htmlFor="qualification" required>
            <Select id="qualification" value={v.qualification} onChange={(e) => setV((p) => ({ ...p, qualification: e.target.value, courseId: "", branch: "" }))}>
              <option value="">Select…</option>
              {QUALIFICATIONS.filter((q) => q.value === "12th_appearing" || q.value === "12th_passed").map((q) => <option key={q.value} value={q.value}>{q.label}</option>)}
            </Select>
          </Field>
          {(v.qualification === "12th_passed" || appearing) && (
            <>
              <Field label="School Name" htmlFor="schoolName" required error={fe("academic.schoolName")}><Input id="schoolName" value={v.academic.schoolName} onChange={(e) => setA("schoolName", e.target.value)} /></Field>
              <Field label="Board" htmlFor="board" required error={fe("academic.board")}>
                {boardOther ? (
                  <div className="flex gap-2">
                    <Input id="board" placeholder="Type your board" value={v.academic.board} onChange={(e) => setA("board", e.target.value)} />
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setBoardOther(false); setA("board", ""); }}>List</Button>
                  </div>
                ) : (
                  <Select id="board" value={v.academic.board} onChange={(e) => (e.target.value === OTHER ? (setBoardOther(true), setA("board", "")) : setA("board", e.target.value))}>
                    <option value="">Select board…</option>
                    {BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
                    <option value={OTHER}>Other (type your board)</option>
                  </Select>
                )}
              </Field>
              <Field label="Stream" htmlFor="stream" required error={fe("academic.stream")}>
                <Select id="stream" value={v.academic.stream} onChange={(e) => setA("stream", e.target.value)}>
                  <option value="">Select…</option>
                  {["Science (PCM)", "Science (PCB)", "Science (PCMB)", "Commerce", "Arts / Humanities", "Vocational", "Other"].map((x) => <option key={x} value={x}>{x}</option>)}
                </Select>
              </Field>
              <Field label={appearing ? "Expected / Appearing Year" : "Passing Year"} htmlFor="passingYear" required error={fe("academic.passingYear")}><Input id="passingYear" inputMode="numeric" maxLength={4} placeholder="e.g. 2026" value={v.academic.passingYear} onChange={(e) => setA("passingYear", e.target.value)} /></Field>
              {!appearing && <Field label="Percentage / CGPA" htmlFor="percentage"><Input id="percentage" value={v.academic.percentage} onChange={(e) => setA("percentage", e.target.value)} /></Field>}
            </>
          )}
          {(v.qualification === "college" || v.qualification === "graduate") && (
            <>
              <Field label="College Name" htmlFor="collegeName" required><Input id="collegeName" value={v.academic.collegeName} onChange={(e) => setA("collegeName", e.target.value)} /></Field>
              <Field label={v.qualification === "graduate" ? "Completed Course" : "Current Course"} htmlFor="currentCourse" required><Input id="currentCourse" value={v.academic.currentCourse} onChange={(e) => setA("currentCourse", e.target.value)} /></Field>
              <Field label="Branch" htmlFor="currentBranch"><Input id="currentBranch" value={v.academic.currentBranch} onChange={(e) => setA("currentBranch", e.target.value)} /></Field>
              {v.qualification === "college" && (
                <Field label="Academic Year" htmlFor="academicYear" required>
                  <Select id="academicYear" value={v.academic.academicYear} onChange={(e) => setA("academicYear", e.target.value)}><option value="">Select…</option>{[1, 2, 3, 4].map((y) => <option key={y} value={String(y)}>Year {y}</option>)}</Select>
                </Field>
              )}
              <Field label="Enrollment Number" htmlFor="enrollmentNumber"><Input id="enrollmentNumber" value={v.academic.enrollmentNumber} onChange={(e) => setA("enrollmentNumber", e.target.value)} /></Field>
              <Field label="Admission Year" htmlFor="admissionYear"><Input id="admissionYear" inputMode="numeric" maxLength={4} value={v.academic.admissionYear} onChange={(e) => setA("admissionYear", e.target.value)} /></Field>
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>C. Course applying for</CardTitle><CardDescription>Your preferred course decides your entrance examination (Technical or Non-Technical).</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Select Your Preferred Course" htmlFor="courseId" required>
              <Select id="courseId" value={v.courseId} disabled={!v.qualification} onChange={(e) => setV((p) => ({ ...p, courseId: e.target.value, branch: "" }))}>
                <option value="">{v.qualification ? "Select…" : "Select your qualification first"}</option>
                {courseList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            {course && course.branches.length > 0 && (
              <Field label="Preferred Branch / Specialization" htmlFor="branch" required>
                <Select id="branch" value={v.branch} onChange={(e) => set("branch", e.target.value)}>
                  <option value="">Select…</option>
                  {course.branches.map((b) => <option key={b} value={b}>{b}</option>)}
                </Select>
              </Field>
            )}
          </div>
          {course && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm" data-testid="exam-assignment">
              Examination Category: <Badge variant={course.category === "technical" ? "info" : "accent"}>{CATEGORY_LABEL[course.category]}</Badge>
              <span className="ml-2 text-muted-foreground">You will choose the examination date and slot after logging in.</span>
            </div>
          )}
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button size="lg" disabled={!ready} onClick={() => { setStep("review"); window.scrollTo({ top: 0 }); }} data-testid="review-registration">Review &amp; Continue</Button>
      </div>
    </div>
  );
}