"use client";

import { useState } from "react";
import { Copy, Download, Plus, Sparkles, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { formatInZone, utcToZonedInput, zonedInputToUtc } from "@/lib/timezone";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

interface Coupon {
  id: string; code: string; kind: "common" | "single"; percent: number; examination: string; entranceExamId: string | null;
  maxUses: number | null; usedCount: number; appliedBy: number; student: string | null; expiresAt: string | null;
  isActive: boolean; state: "active" | "inactive" | "expired" | "used_up"; note: string; batchId: string | null; createdAt: string;
}

const STATE: Record<Coupon["state"], { label: string; tone: "success" | "default" | "warning" | "danger" }> = {
  active: { label: "Active", tone: "success" },
  inactive: { label: "Switched off", tone: "default" },
  expired: { label: "Expired", tone: "warning" },
  used_up: { label: "Used up", tone: "danger" },
};

function downloadCsv(name: string, rows: Coupon[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["Code", "Type", "Discount %", "Examination", "Uses", "Max uses", "Expires (IST)", "Status", "Student", "Note"].map(esc).join(",")];
  for (const c of rows)
    lines.push([c.code, c.kind === "single" ? "One-time" : "Common", c.percent, c.examination, c.usedCount, c.maxUses ?? "Unlimited", c.expiresAt ? formatInZone(c.expiresAt) : "No expiry", STATE[c.state].label, c.student ?? "", c.note].map(esc).join(","));
  const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function CetCoupons() {
  const { data, error, loading, reload } = useApi<{ coupons: Coupon[] }>("/api/admin/cet/coupons");
  const entrances = useApi<{ entrances: { id: string; title: string }[] }>("/api/admin/cet/entrance");
  const [kind, setKind] = useState<"common" | "single">("common");
  const [f, setF] = useState(() => ({ code: "", count: 10, prefix: "", percent: 50, maxUses: "", expiresAt: utcToZonedInput(new Date(Date.now() + 30 * 86_400_000)), noExpiry: false, entranceExamId: "", note: "" }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [showAuto, setShowAuto] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  async function create() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ created: string[]; batchId: string | null }>("/api/admin/cet/coupons", {
        method: "POST",
        json: {
          kind,
          code: kind === "common" ? f.code : "",
          count: f.count,
          prefix: f.prefix,
          percent: Number(f.percent),
          maxUses: kind === "common" && f.maxUses ? Number(f.maxUses) : null,
          expiresAt: f.noExpiry ? null : zonedInputToUtc(f.expiresAt),
          entranceExamId: f.entranceExamId || null,
          note: f.note,
        },
      });
      setMade(r.created);
      toast.success(kind === "common" ? `Code ${r.created[0]} created.` : `${r.created.length} one-time codes created.`);
      if (kind === "common") set({ code: "" });
      await reload(true);
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(c: Coupon) {
    try {
      await api(`/api/admin/cet/coupons/${c.id}`, { method: "PATCH", json: { isActive: !c.isActive } });
      toast.success(c.isActive ? `${c.code} switched off.` : `${c.code} switched on.`);
      await reload(true);
    } catch (x) {
      toast.error((x as ApiError).message);
    }
  }

  const rows = (data?.coupons ?? []).filter((c) => showAuto || c.batchId !== "AUTO").filter((c) => !filter || c.code.includes(filter.toUpperCase()) || c.note.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="space-y-6">
      <AutoOfferCard onSaved={() => void reload(true)} />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><TicketPercent className="size-5" /> Create discount code</CardTitle>
          <CardDescription>The student enters the code on the payment step. If the student also has an admin discount, the higher of the two is applied (never both).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Code type">
            <Button type="button" size="sm" variant={kind === "common" ? "default" : "outline"} aria-pressed={kind === "common"} onClick={() => setKind("common")} data-testid="coupon-kind-common">Common code (e.g. MERIT50)</Button>
            <Button type="button" size="sm" variant={kind === "single" ? "default" : "outline"} aria-pressed={kind === "single"} onClick={() => setKind("single")} data-testid="coupon-kind-single">One-time codes (1 student each)</Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kind === "common" ? (
              <>
                <Field label="Code" htmlFor="cp-code" hint="Letters, digits or hyphens."><Input id="cp-code" value={f.code} maxLength={30} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })} placeholder="MERIT50" /></Field>
                <Field label="Maximum uses" htmlFor="cp-max" hint="Leave empty for unlimited."><Input id="cp-max" type="number" min={1} value={f.maxUses} onChange={(e) => set({ maxUses: e.target.value })} placeholder="e.g. 100" /></Field>
              </>
            ) : (
              <>
                <Field label="How many codes" htmlFor="cp-count"><Input id="cp-count" type="number" min={1} max={500} value={f.count} onChange={(e) => set({ count: Number(e.target.value) })} /></Field>
                <Field label="Prefix (optional)" htmlFor="cp-prefix" hint="e.g. SCHOL → SCHOL-50-K7Q2MX"><Input id="cp-prefix" maxLength={10} value={f.prefix} onChange={(e) => set({ prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} placeholder="SGSU" /></Field>
              </>
            )}
            <Field label="Discount (%)" htmlFor="cp-pct"><Input id="cp-pct" type="number" min={1} max={100} value={f.percent} onChange={(e) => set({ percent: Number(e.target.value) })} /></Field>
            <Field label="Valid for" htmlFor="cp-exam">
              <Select id="cp-exam" value={f.entranceExamId} onChange={(e) => set({ entranceExamId: e.target.value })}>
                <option value="">All entrance examinations</option>
                {(entrances.data?.entrances ?? []).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </Select>
            </Field>
            <Field label="Expires on (IST)" htmlFor="cp-exp">
              <Input id="cp-exp" type="datetime-local" value={f.expiresAt} disabled={f.noExpiry} onChange={(e) => set({ expiresAt: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={f.noExpiry} onChange={(e) => set({ noExpiry: e.target.checked })} /> No expiry</label>
            <Field label="Note (internal)" htmlFor="cp-note"><Input id="cp-note" maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Toppers of DPS" /></Field>
          </div>
          {err && <Alert variant="danger">{err}</Alert>}
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void create()} loading={busy} data-testid="create-coupon"><Plus /> {kind === "common" ? "Create code" : `Generate ${f.count || 0} codes`}</Button>
          </div>
          {made.length > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3" data-testid="created-codes">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{made.length === 1 ? "New code" : `${made.length} new codes`}</p>
                <div className="flex gap-2">
                  <Button size="xs" variant="outline" onClick={() => void navigator.clipboard?.writeText(made.join("\n")).then(() => toast.success("Copied."))}><Copy /> Copy</Button>
                  {made.length > 1 && <Button size="xs" variant="outline" onClick={() => downloadCsv("discount-codes-new.csv", (data?.coupons ?? []).filter((c) => made.includes(c.code)))}><Download /> CSV</Button>}
                </div>
              </div>
              <p className="break-all font-mono text-sm">{made.slice(0, 50).join(", ")}{made.length > 50 ? " …" : ""}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>All discount codes</CardTitle>
            <CardDescription>A code counts as used once the student&apos;s payment is confirmed.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showAuto} onChange={(e) => setShowAuto(e.target.checked)} /> Show automatic codes</label>
            <Input aria-label="Search codes" placeholder="Search code or note" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-48" />
            <Button variant="outline" size="sm" onClick={() => downloadCsv("discount-codes.csv", rows)} disabled={!rows.length}><Download /> Download CSV</Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading && !data ? (
            <Skeleton className="h-32" />
          ) : error ? (
            <ErrorState message={error.message} onRetry={() => void reload()} />
          ) : !rows.length ? (
            <EmptyState title="No discount codes yet" description="Create a common code or generate one-time codes above." />
          ) : (
            <div className="overflow-x-auto" data-testid="coupons-table">
              <Table>
                <THead>
                  <TR><TH>Code</TH><TH>Type</TH><TH>Discount</TH><TH>Valid for</TH><TH>Used</TH><TH>Expires</TH><TH>Status</TH><TH /></TR>
                </THead>
                <TBody>
                  {rows.map((c) => (
                    <TR key={c.id} data-testid="coupon-row">
                      <TD className="font-mono font-medium">{c.code}{c.note && <p className="font-sans text-xs text-muted-foreground">{c.note}</p>}</TD>
                      <TD>{c.kind === "single" ? "One-time" : "Common"}</TD>
                      <TD className="tabular-nums">{c.percent}%</TD>
                      <TD className="max-w-48 truncate">{c.examination}</TD>
                      <TD className="tabular-nums">{c.usedCount} / {c.maxUses ?? "∞"}{c.student && <p className="text-xs text-muted-foreground">{c.student}</p>}</TD>
                      <TD className="whitespace-nowrap">{c.expiresAt ? formatInZone(c.expiresAt) : "No expiry"}</TD>
                      <TD><Badge variant={STATE[c.state].tone}>{STATE[c.state].label}</Badge></TD>
                      <TD><Button size="xs" variant="outline" onClick={() => void toggle(c)} data-testid="toggle-coupon">{c.isActive ? "Switch off" : "Switch on"}</Button></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface AutoOffer { enabled: boolean; percent: number; expiresAt: string | null; active: boolean; issued: number; used: number }

/** Automatic offer: switch on, set the % and last date – every student booking a slot gets a personal code. */
function AutoOfferCard({ onSaved }: { onSaved: () => void }) {
  const { data, reload } = useApi<AutoOffer>("/api/admin/cet/coupons/auto-offer");
  const [edit, setEdit] = useState<{ enabled: boolean; percent: number; expiresAt: string; noExpiry: boolean } | null>(null);
  const [defaultEnd] = useState(() => utcToZonedInput(new Date(Date.now() + 30 * 86_400_000)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const v = edit ?? (data ? { enabled: data.enabled, percent: data.percent, expiresAt: data.expiresAt ? utcToZonedInput(new Date(data.expiresAt)) : defaultEnd, noExpiry: !data.expiresAt } : null);
  async function save(next: NonNullable<typeof v>) {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/admin/cet/coupons/auto-offer", { method: "PUT", json: { enabled: next.enabled, percent: Number(next.percent), expiresAt: next.noExpiry ? null : zonedInputToUtc(next.expiresAt) } });
      toast.success(next.enabled ? `Automatic ${next.percent}% offer is on.` : "Automatic offer switched off.");
      setEdit(null);
      await reload(true);
      onSaved();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  if (!v) return <Skeleton className="h-40" />;
  return (
    <Card className={data?.active ? "border-success/60" : undefined} data-testid="auto-offer">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <Sparkles className="size-5 text-primary" /> Automatic offer for every student
          {data && <Badge variant={data.active ? "success" : "default"}>{data.active ? `On · ${data.percent}% off` : data.enabled ? "Ended (last date passed)" : "Off"}</Badge>}
        </CardTitle>
        <CardDescription>When on, every student who books a slot gets a personal one-time code (e.g. SGSU-40-K7Q2MX) and the discount is applied automatically – no typing needed. Switching it off removes the discount from students who have not paid yet.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Offer discount (%)" htmlFor="ao-pct"><Input id="ao-pct" type="number" min={1} max={100} value={v.percent} onChange={(e) => setEdit({ ...v, percent: Number(e.target.value) })} /></Field>
          <Field label="Last date (IST)" htmlFor="ao-exp"><Input id="ao-exp" type="datetime-local" value={v.expiresAt} disabled={v.noExpiry} onChange={(e) => setEdit({ ...v, expiresAt: e.target.value })} /></Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={v.noExpiry} onChange={(e) => setEdit({ ...v, noExpiry: e.target.checked })} /> No last date</label>
          {data && <p className="self-end pb-2 text-sm text-muted-foreground">{data.issued} codes given · {data.used} used</p>}
        </div>
        {err && <Alert variant="danger">{err}</Alert>}
        <div className="flex flex-wrap gap-2">
          {v.enabled ? (
            <>
              <Button onClick={() => void save({ ...v, enabled: true })} loading={busy} data-testid="auto-offer-save">Save changes</Button>
              <Button variant="outline" onClick={() => void save({ ...v, enabled: false })} disabled={busy} data-testid="auto-offer-off">Switch off</Button>
            </>
          ) : (
            <Button onClick={() => void save({ ...v, enabled: true })} loading={busy} data-testid="auto-offer-on"><Sparkles /> Switch on {v.percent}% offer</Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}