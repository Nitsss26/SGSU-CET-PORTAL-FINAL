"use client";

import Link from "next/link";
import { useState } from "react";
import { FilePlus2, FileUp, PenLine } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { ApiError, qs } from "@/lib/client-api";
import { QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/constants";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { DifficultyBadge } from "@/components/shared/status";
import { MathText, previewText } from "@/components/question/math-text";

interface Mine {
  id: string;
  subject: string;
  topic: string;
  difficulty: string;
  questionType: QuestionType;
  questionText: string;
  verificationStatus: "draft" | "pending" | "verified" | "rejected";
  rejectionReason?: string;
  issues: string[];
  updatedAt: string;
}

const STATUS: Record<Mine["verificationStatus"], { label: string; variant: "default" | "warning" | "success" | "danger" }> = {
  draft: { label: "Draft", variant: "default" },
  pending: { label: "Submitted · awaiting verification", variant: "warning" },
  verified: { label: "Verified", variant: "success" },
  rejected: { label: "Returned", variant: "danger" },
};

export function MyQuestions() {
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useApi<{ items: Mine[] }>(`/api/contributor/questions${qs({ status })}`);
  return (
    <div className="space-y-5">
      <PageHeader
        title="My Questions"
        description="Questions you have written or uploaded. Administrators verify submissions before they can be used in examinations."
        actions={
          <>
            <Button variant="outline" asChild><Link href="/contributor/import"><FileUp /> Upload</Link></Button>
            <Button asChild><Link href="/contributor/new"><FilePlus2 /> Add question</Link></Button>
          </>
        }
      />
      <Card>
        <div className="border-b p-3">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-56" aria-label="Status">
            <option value="">All statuses</option>
            <option value="draft">Drafts</option>
            <option value="pending">Submitted</option>
            <option value="verified">Verified</option>
            <option value="rejected">Returned</option>
          </Select>
        </div>
        {loading && !data ? (
          <TableSkeleton rows={5} cols={5} />
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => reload()} />
        ) : !data?.items.length ? (
          <EmptyState icon={PenLine} title="No questions yet" description="Add a question or upload a file." action={<Button asChild><Link href="/contributor/new"><FilePlus2 /> Add question</Link></Button>} />
        ) : (
          <Table data-testid="my-questions">
            <THead><TR><TH>Question</TH><TH>Subject · Topic</TH><TH>Type</TH><TH>Difficulty</TH><TH>Status</TH><TH /></TR></THead>
            <TBody>
              {data.items.map((q) => (
                <TR key={q.id}>
                  <TD className="max-w-md"><MathText text={previewText(q.questionText, 100)} className="line-clamp-2 whitespace-normal" />{q.issues.length > 0 && <span className="block text-xs text-danger">{q.issues[0]}</span>}</TD>
                  <TD className="text-sm">{q.subject}<span className="block text-xs text-muted-foreground">{q.topic}</span></TD>
                  <TD className="text-xs">{QUESTION_TYPE_LABELS[q.questionType]}</TD>
                  <TD><DifficultyBadge difficulty={q.difficulty} /></TD>
                  <TD><Badge variant={STATUS[q.verificationStatus].variant}>{STATUS[q.verificationStatus].label}</Badge>{q.verificationStatus === "rejected" && q.rejectionReason && <span className="block max-w-48 text-xs text-muted-foreground">{q.rejectionReason}</span>}</TD>
                  <TD className="text-right">{q.verificationStatus !== "verified" && <Button size="xs" variant="ghost" asChild><Link href={`/contributor/${q.id}`}>Edit</Link></Button>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

export function ContributorUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ stats: { successfullyImported: number; alreadyImported: number; skippedFlagged: number; totalRecords: number }; parseErrors: { line: number; message: string }[] } | null>(null);
  async function upload() {
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/contributor/import", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) throw new ApiError(res.status, body?.error?.code ?? "ERROR", body?.error?.message ?? "Upload failed.");
      setResult(body);
      toast.success(`${body.stats.successfullyImported} question(s) submitted for verification.`);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Upload Questions" description="JSON, JSONL or CSV in the sample format. Uploaded questions wait for an administrator's verification." />
      <Card>
        <CardContent className="space-y-4 pt-5">
          <input type="file" accept=".json,.jsonl,.csv" aria-label="Question file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
          <div className="flex gap-2">
            <Button onClick={upload} loading={busy} disabled={!file}><FileUp /> Upload</Button>
            <Button variant="ghost" asChild><Link href="/contributor/formats">Sample formats</Link></Button>
          </div>
          {result && (
            <Alert variant={result.stats.successfullyImported ? "success" : "warning"} title={`${result.stats.successfullyImported} submitted · ${result.stats.alreadyImported} already in the bank · ${result.stats.skippedFlagged} skipped (problems)`}>
              {result.parseErrors.length > 0 && <ul className="list-disc pl-5">{result.parseErrors.slice(0, 10).map((e) => <li key={`${e.line}${e.message}`}>Line {e.line}: {e.message}</li>)}</ul>}
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
