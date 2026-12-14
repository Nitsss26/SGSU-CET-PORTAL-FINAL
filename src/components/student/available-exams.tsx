"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, CheckCircle2, Clock, FileQuestion, KeyRound, Radio } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { api, ApiError } from "@/lib/client-api";
import { formatDuration } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface LiveExam {
  id: string;
  title: string;
  category: string;
  subjects: string[];
  examFor: string;
  branches: string[];
  years: string[];
  semesterLabel: string | null;
  totalQuestions: number;
  durationMinutes: number;
  totalMarks: number;
  startLabel: string;
  endLabel: string;
  attempt: "none" | "in_progress" | "completed";
}

export function AvailableExams() {
  const { data, error, loading, reload } = useApi<{ needsProfile: boolean; exams: LiveExam[] }>("/api/student/exams/live");
  const [entering, setEntering] = useState<LiveExam | null>(null);
  if (loading) return <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-52" />)}</div>;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  if (data?.needsProfile) return <CompleteCategoryCard onDone={() => reload()} />;
  if (!data?.exams.length)
    return <Card><EmptyState icon={BookOpenCheck} title="No live examinations right now" description="Examinations for your category appear here while they are live." /></Card>;
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="available-exams">
        {data.exams.map((e) => (
          <Card key={e.id} data-testid="live-exam-card" data-title={e.title} className="flex flex-col">
            <CardHeader>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="success" className="gap-1"><Radio className="size-3" /> LIVE</Badge>
                  {e.attempt === "completed" && <Badge variant="outline">Already Attempted</Badge>}
                </div>
                <CardTitle className="text-base">{e.title}</CardTitle>
                <CardDescription>{e.subjects.join(", ") || e.category}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3 text-sm">
              {e.examFor === "college" && (
                <p className="text-muted-foreground">{e.branches.join(", ")} · {e.years.join(", ")}{e.semesterLabel ? ` · ${e.semesterLabel}` : ""}</p>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                <span className="inline-flex items-center gap-1"><FileQuestion className="size-4" /> {e.totalQuestions} questions</span>
                <span className="inline-flex items-center gap-1"><Clock className="size-4" /> {formatDuration(e.durationMinutes)}</span>
                <span>{e.totalMarks} marks</span>
              </div>
              <p className="text-xs text-muted-foreground">Start: {e.startLabel}<br />End: {e.endLabel}</p>
              <div className="mt-auto">
                {e.attempt === "completed" ? (
                  <Button className="w-full" variant="outline" disabled><CheckCircle2 /> Already Attempted</Button>
                ) : (
                  <Button className="w-full" onClick={() => setEntering(e)} data-testid="enter-exam"><KeyRound /> {e.attempt === "in_progress" ? "Resume Examination" : "Enter Examination"}</Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {entering && <EnterCodeDialog exam={entering} onClose={() => setEntering(null)} />}
    </>
  );
}

function EnterCodeDialog({ exam, onClose }: { exam: LiveExam; onClose: () => void }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const verify = async () => {
    if (!code.trim()) return setErr("Enter Exam Code");
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ token: string }>(`/api/student/exams/${exam.id}/enter`, { method: "POST", json: { code: code.trim() } });
      router.push(`/exam/${r.token}`);
    } catch (e) {
      setErr((e as ApiError).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Enter Exam Access Code</DialogTitle>
          <DialogDescription>This examination is available for your academic category. Please enter the examination access code provided by your administrator.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <p className="text-sm font-medium">{exam.title}</p>
          {err && <div data-testid="enter-error"><Alert variant="danger">{err}</Alert></div>}
          <Input autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === "Enter" && verify()} placeholder="Enter Exam Code" aria-label="Exam Code" maxLength={20} className="h-11 text-center font-mono text-lg tracking-widest" data-testid="exam-code-input" />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={verify} loading={busy} data-testid="verify-continue">Verify &amp; Continue</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Older accounts without a category: the student picks it once; later changes go through the CET Entrance Cell. */
function CompleteCategoryCard({ onDone }: { onDone: () => void }) {
  const [category, setCategory] = useState("");
  const [year12, setYear12] = useState("");
  const [branchId, setBranchId] = useState("");
  const [year, setYear] = useState("");
  const [branches, setBranches] = useState<{ id: string; name: string; code: string }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/public/branches").then((r) => (r.ok ? r.json() : { items: [] })).then((d) => setBranches(d.items ?? [])).catch(() => setBranches([]));
  }, []);
  const thisYear = new Date().getFullYear();
  const save = async () => {
    setErr(null);
    setBusy(true);
    try {
      await api("/api/student/academic-profile", {
        method: "PUT",
        json: category === "12th_passed" ? { category, passingYear12: Number(year12) || null } : { category, branchId: branchId || null, academicYear: Number(year) || null },
      });
      toast.success("Academic details saved.");
      onDone();
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card data-testid="complete-category">
      <CardHeader>
        <div>
          <CardTitle>Complete your academic details</CardTitle>
          <CardDescription>Choose your category once to see your examinations. Later changes are made by the CET Entrance Cell.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        {err && <Alert variant="danger" className="sm:col-span-2">{err}</Alert>}
        <Field label="Academic Category" htmlFor="cc-cat" required className="sm:col-span-2">
          <Select id="cc-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Select your category</option>
            <option value="12th_passed">12th Passed</option>
            <option value="college">College Student (1st–4th Year)</option>
          </Select>
        </Field>
        {category === "12th_passed" && (
          <Field label="12th passing year" htmlFor="cc-y12" required>
            <Select id="cc-y12" value={year12} onChange={(e) => setYear12(e.target.value)}>
              <option value="">Select year</option>
              {Array.from({ length: 12 }, (_, i) => thisYear + 1 - i).map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </Field>
        )}
        {category === "college" && (
          <>
            <Field label="Branch" htmlFor="cc-branch" required>
              <Select id="cc-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Select branch</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </Select>
            </Field>
            <Field label="Current Year" htmlFor="cc-year" required>
              <Select id="cc-year" value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">Select year</option>
                {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{["1st", "2nd", "3rd", "4th"][y - 1]} Year</option>)}
              </Select>
            </Field>
          </>
        )}
        <div className="sm:col-span-2"><Button onClick={save} loading={busy} disabled={!category}>Save details</Button></div>
      </CardContent>
    </Card>
  );
}
