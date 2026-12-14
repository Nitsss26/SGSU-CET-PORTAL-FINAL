"use client";

import { useState } from "react";
import { CheckCircle2, PenLine, Plus, Power, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { api, ApiError } from "@/lib/client-api";
import { QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { DifficultyBadge } from "@/components/shared/status";
import { MathText, previewText } from "@/components/question/math-text";
import Link from "next/link";

interface Contributor { id: string; fullName: string; email: string; status: string; drafts: number; pending: number; verified: number; rejected: number }
interface Submission { id: string; subject: string; topic: string; difficulty: string; questionType: QuestionType; questionText: string; contributor: string; submittedAt: string | null; issues: string[] }

/** Question Contributor accounts and the queue of their submissions awaiting verification. */
export function Contributors() {
  const list = useApi<{ items: Contributor[] }>("/api/admin/contributors");
  const subs = useApi<{ items: Submission[] }>("/api/admin/contributors/submissions");
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      await api("/api/admin/contributors", { method: "POST", json: form });
      toast.success("Contributor account created. Share the email and password with them.");
      setForm({ fullName: "", email: "", password: "" });
      await list.reload(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(c: Contributor) {
    try {
      await api(`/api/admin/contributors/${c.id}`, { method: "PATCH", json: { status: c.status === "active" ? "disabled" : "active" } });
      await list.reload(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    }
  }
  async function decide(id: string, action: "verify" | "reject") {
    try {
      await api(`/api/admin/questions/${id}`, { method: "PATCH", json: action === "verify" ? { action } : { action, reason: "Returned to the contributor for changes." } });
      toast.success(action === "verify" ? "Question verified. It can now be used in examinations." : "Question returned to the contributor.");
      await Promise.all([subs.reload(true), list.reload(true)]);
    } catch (e) {
      toast.error((e as ApiError).message);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Question Contributors" description="Contributors can add, upload and edit their own questions. Nothing they submit is used in an examination until you verify it." />
      <Card>
        <CardHeader><div><CardTitle>Submissions awaiting verification</CardTitle><CardDescription>Open a question to review it in full, or verify / return it here.</CardDescription></div></CardHeader>
        {subs.loading && !subs.data ? (
          <TableSkeleton rows={3} cols={5} />
        ) : subs.error ? (
          <ErrorState message={subs.error.message} onRetry={() => subs.reload()} />
        ) : !subs.data?.items.length ? (
          <CardContent><p className="text-sm text-muted-foreground">No submissions are waiting.</p></CardContent>
        ) : (
          <Table data-testid="submissions">
            <THead><TR><TH>Question</TH><TH>Contributor</TH><TH>Subject · Topic</TH><TH>Type</TH><TH>Difficulty</TH><TH /></TR></THead>
            <TBody>
              {subs.data.items.map((q) => (
                <TR key={q.id}>
                  <TD className="max-w-md"><Link href={`/admin/questions/${q.id}/edit`} className="hover:underline"><MathText text={previewText(q.questionText, 100)} className="line-clamp-2 whitespace-normal" /></Link>{q.issues.length > 0 && <span className="block text-xs text-danger">{q.issues[0]}</span>}</TD>
                  <TD className="text-sm">{q.contributor}</TD>
                  <TD className="text-sm">{q.subject}<span className="block text-xs text-muted-foreground">{q.topic}</span></TD>
                  <TD className="text-xs">{QUESTION_TYPE_LABELS[q.questionType]}</TD>
                  <TD><DifficultyBadge difficulty={q.difficulty} /></TD>
                  <TD className="whitespace-nowrap text-right">
                    <Button size="xs" onClick={() => decide(q.id, "verify")} disabled={q.issues.length > 0}><CheckCircle2 /> Verify</Button>
                    <Button size="xs" variant="ghost" onClick={() => decide(q.id, "reject")}><XCircle /> Return</Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle>Contributors</CardTitle></CardHeader>
          {list.loading && !list.data ? (
            <TableSkeleton rows={3} cols={5} />
          ) : list.error ? (
            <ErrorState message={list.error.message} onRetry={() => list.reload()} />
          ) : !list.data?.items.length ? (
            <EmptyState icon={PenLine} title="No contributors yet" description="Create an account for each person who will write questions." />
          ) : (
            <Table data-testid="contributors">
              <THead><TR><TH>Name</TH><TH>Email</TH><TH className="text-right">Drafts</TH><TH className="text-right">Submitted</TH><TH className="text-right">Verified</TH><TH>Status</TH><TH /></TR></THead>
              <TBody>
                {list.data.items.map((c) => (
                  <TR key={c.id}>
                    <TD className="font-medium">{c.fullName}</TD>
                    <TD className="text-muted-foreground">{c.email}</TD>
                    <TD className="text-right tabular-nums">{c.drafts}</TD>
                    <TD className="text-right tabular-nums">{c.pending}</TD>
                    <TD className="text-right tabular-nums">{c.verified}</TD>
                    <TD>{c.status === "active" ? <Badge variant="success">Active</Badge> : <Badge>Disabled</Badge>}</TD>
                    <TD className="text-right"><Button size="xs" variant="ghost" onClick={() => toggle(c)}><Power /> {c.status === "active" ? "Disable" : "Enable"}</Button></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader><CardTitle>Add contributor</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Full name" htmlFor="c-name"><Input id="c-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
            <Field label="Email" htmlFor="c-email"><Input id="c-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Temporary password" htmlFor="c-pass" hint="At least 8 characters with a letter and a number. They can change it after signing in."><Input id="c-pass" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
            <Button onClick={create} loading={busy} disabled={!form.fullName || !form.email || !form.password} data-testid="contributor-create"><Plus /> Create account</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
