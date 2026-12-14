"use client";

import { useState } from "react";
import { MessageSquarePlus, Send } from "lucide-react";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const STATUS_TONE: Record<string, "warning" | "info" | "success" | "danger" | "default"> = { open: "warning", in_progress: "info", waiting_for_student: "warning", resolved: "success", rejected: "danger" };

interface Row { id: string; ticketId: string; issueLabel: string; examination: string; status: string; statusLabel: string; decisionLabel: string | null; createdAt: string }
interface Detail extends Row { description: string; decisionRemarks: string; messages: { from: string; mine: boolean; message: string; at: string }[] }

/** Student → My Support Requests. */
export function StudentSupport() {
  const { data, error, loading, reload } = useApi<{ tickets: Row[] }>("/api/support/tickets");
  const [openId, setOpenId] = useState<string | null>(null);
  if (loading) return <Skeleton className="h-40" />;
  if (error) return <Card><ErrorState message={error.message} onRetry={() => reload()} /></Card>;
  const rows = data?.tickets ?? [];
  return (
    <div className="space-y-4" data-testid="my-support">
      <Alert variant="info" title="Need help?">Use the <strong>Need any help?</strong> button at the bottom-right to get step-by-step help or raise a new request.</Alert>
      {!rows.length ? (
        <Card><EmptyState icon={MessageSquarePlus} title="No support requests yet" description="Requests you raise from the help assistant appear here with the CET Entrance Cell's replies." /></Card>
      ) : (
        <div className="space-y-3">
          {rows.map((t) => (
            <Card key={t.id}>
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left" onClick={() => setOpenId(openId === t.id ? null : t.id)} aria-expanded={openId === t.id}>
                <span>
                  <span className="font-mono text-xs text-muted-foreground">{t.ticketId}</span>
                  <span className="block font-semibold">{t.issueLabel}</span>
                  <span className="block text-xs text-muted-foreground">{t.examination ? `${t.examination} · ` : ""}Submitted {formatDateTime(t.createdAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  {t.decisionLabel && <Badge variant="primary">{t.decisionLabel}</Badge>}
                  <Badge variant={STATUS_TONE[t.status] ?? "default"}>{t.statusLabel}</Badge>
                  <span className="rounded-md border px-2.5 py-1 text-xs font-medium">{openId === t.id ? "Hide" : "View"}</span>
                </span>
              </button>
              {openId === t.id && <TicketThread id={t.id} onChanged={() => void reload(true)} />}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function TicketThread({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { data, error, loading, reload } = useApi<{ ticket: Detail }>(`/api/support/tickets/${id}`);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (loading) return <CardContent><Skeleton className="h-24" /></CardContent>;
  if (error) return <CardContent><Alert variant="danger">{error.message}</Alert></CardContent>;
  const t = data!.ticket;
  const closed = t.status === "resolved" || t.status === "rejected";
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/support/tickets/${id}/messages`, { method: "POST", json: { message: msg } });
      setMsg("");
      await reload(true);
      onChanged();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <CardContent className="space-y-3 border-t pt-4">
      {t.decisionLabel && <Alert variant="info" title={`Decision: ${t.decisionLabel}`}>{t.decisionRemarks || "The CET Entrance Cell has reviewed your request."}</Alert>}
      <ul className="space-y-2">
        {t.messages.map((m, i) => (
          <li key={i} className={cn("max-w-[90%] rounded-lg px-3 py-2 text-sm", m.mine ? "ml-auto bg-primary-soft" : "bg-muted")}>
            <span className="block text-xs font-semibold text-muted-foreground">{m.from} · {formatDateTime(m.at)}</span>
            <span className="whitespace-pre-line">{m.message}</span>
          </li>
        ))}
      </ul>
      {closed ? (
        <p className="text-sm text-muted-foreground">This request is closed. Raise a new request from the help assistant if you still need help.</p>
      ) : (
        <form onSubmit={send} className="space-y-2">
          <label htmlFor={`add-${id}`} className="text-sm font-medium">Add more information</label>
          <textarea id={`add-${id}`} rows={2} maxLength={4000} value={msg} onChange={(e) => setMsg(e.target.value)} className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" placeholder="Do not write your password here." />
          {err && <p className="text-sm text-danger">{err}</p>}
          <Button size="sm" type="submit" loading={busy} disabled={!msg.trim()}><Send /> Send</Button>
        </form>
      )}
    </CardContent>
  );
}
