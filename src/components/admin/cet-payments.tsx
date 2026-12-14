"use client";

import { useMemo, useState } from "react";
import { BadgePercent, CalendarDays, CalendarRange, Download, FileSpreadsheet, IndianRupee, RotateCcw, Search, Wallet } from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { formatInZone } from "@/lib/timezone";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

interface Row {
  id: string; paidAt: string; fullName: string; applicationNumber: string; mobile: string; course: string; branch: string; qualificationLabel: string;
  examination: string; slot: string; originalAmount: number; discountPercent: number; discountAmount: number; couponCode: string | null; amount: number;
  provider: string; providerLabel: string; reference: string; isTest: boolean;
}
export interface PaymentTotals {
  count: number; amount: number; liveAmount: number; testAmount: number; liveCount: number; todayAmount: number; weekAmount: number; discountGiven: number; originalAmount: number;
  byProvider: { provider: string; label: string; count: number; amount: number }[];
}
interface Data { rows: Row[]; totals: PaymentTotals; options: { entrances: { id: string; title: string }[] } }

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function MoneyStat({ icon: Icon, label, value, sub, tone = "primary" }: { icon: typeof Wallet; label: string; value: string; sub?: string; tone?: "primary" | "success" | "warning" }) {
  const c = { primary: "bg-primary-soft text-primary dark:text-primary-soft-foreground", success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning" }[tone];
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${c}`}><Icon className="size-5" aria-hidden /></span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="text-xl font-semibold tabular-nums">{value}</p>
          {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

const EMPTY = { from: "", to: "", entranceExamId: "", provider: "", mode: "", search: "" };

export function CetPayments() {
  const [f, setF] = useState(EMPTY);
  const query = useMemo(() => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString(), [f]);
  const { data, error, loading, reload } = useApi<Data>(`/api/admin/cet/payments${query ? `?${query}` : ""}`);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const url = (format: string) => `/api/admin/cet/payments?${new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), format })}`;
  const t = data?.totals;
  const active = Object.values(f).some(Boolean);
  return (
    <div className="space-y-5">
      {t && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="payment-totals">
          <MoneyStat icon={IndianRupee} label="Total collected" value={rupees(t.amount)} sub={`${t.count} paid · live ${rupees(t.liveAmount)} · test ${rupees(t.testAmount)}`} tone="success" />
          <MoneyStat icon={CalendarDays} label="Today" value={rupees(t.todayAmount)} />
          <MoneyStat icon={CalendarRange} label="Last 7 days" value={rupees(t.weekAmount)} />
          <MoneyStat icon={BadgePercent} label="Discount given" value={rupees(t.discountGiven)} sub={`Full fees would be ${rupees(t.originalAmount)}`} tone="warning" />
        </div>
      )}
      {t && t.byProvider.length > 0 && (
        <div className="flex flex-wrap gap-2 text-sm" data-testid="payment-by-mode">
          {t.byProvider.map((p) => <Badge key={p.provider} variant={p.provider === "razorpay" ? "success" : "default"}>{p.label}: {p.count} · {rupees(p.amount)}</Badge>)}
        </div>
      )}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Input aria-label="From date" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} />
            <Input aria-label="To date" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} />
            <Select aria-label="Entrance examination" value={f.entranceExamId} onChange={(e) => set({ entranceExamId: e.target.value })}>
              <option value="">All examinations</option>
              {data?.options.entrances.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </Select>
            <Select aria-label="Payment mode" value={f.provider} onChange={(e) => set({ provider: e.target.value })}>
              <option value="">Every payment mode</option>
              <option value="razorpay">Razorpay</option>
              <option value="mock">Demo (test)</option>
              <option value="waived">Waived (100% discount)</option>
            </Select>
            <Select aria-label="Live or test" value={f.mode} onChange={(e) => set({ mode: e.target.value })}>
              <option value="">Live + test</option>
              <option value="live">Live money only</option>
              <option value="test">Test only</option>
            </Select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input aria-label="Search payments" placeholder="Name, app. no., reference" value={f.search} onChange={(e) => set({ search: e.target.value })} className="pl-8" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p className="text-sm text-muted-foreground">{data ? `${data.rows.length} payment${data.rows.length === 1 ? "" : "s"}` : "Loading…"}</p>
            <div className="flex flex-wrap gap-2">
              {active && <Button variant="ghost" size="sm" onClick={() => setF(EMPTY)}><RotateCcw /> Clear filters</Button>}
              <Button asChild size="sm" variant="outline"><a href={url("csv")}><Download /> CSV</a></Button>
              <Button asChild size="sm"><a href={url("xlsx")} data-testid="payments-excel"><FileSpreadsheet /> Download Excel</a></Button>
            </div>
          </div>
        </CardContent>
      </Card>
      {loading && !data ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => void reload()} />
      ) : !data?.rows.length ? (
        <EmptyState title="No payments found" description={active ? "Nothing matches these filters." : "Payments appear here once students pay."} />
      ) : (
        <Card>
          <div className="max-h-[70vh] overflow-auto" data-testid="payments-table">
            <Table>
              <THead className="sticky top-0 z-10"><TR><TH>Paid on</TH><TH>Student</TH><TH>Examination / Slot</TH><TH>Fee</TH><TH>Paid</TH><TH>Mode</TH></TR></THead>
              <TBody>
                {data.rows.map((r, i) => (
                  <TR key={r.id} className={i % 2 ? "bg-muted/30" : ""}>
                    <TD className="whitespace-nowrap">{formatInZone(r.paidAt)}</TD>
                    <TD><span className="font-medium">{r.fullName}</span><span className="block text-xs text-muted-foreground">{r.applicationNumber} · {r.mobile}</span></TD>
                    <TD className="whitespace-normal">{r.examination}<span className="block text-xs text-muted-foreground">{r.slot}</span></TD>
                    <TD className="whitespace-nowrap tabular-nums">
                      {r.discountAmount > 0 ? <><s className="text-muted-foreground">{rupees(r.originalAmount)}</s> <span className="text-xs">−{r.discountPercent}%</span>{r.couponCode && <span className="block font-mono text-xs text-muted-foreground">{r.couponCode}</span>}</> : rupees(r.originalAmount)}
                    </TD>
                    <TD className="font-semibold tabular-nums">{rupees(r.amount)}</TD>
                    <TD><Badge variant={r.isTest ? "default" : "success"}>{r.providerLabel}</Badge><span className="block break-all font-mono text-[11px] text-muted-foreground">{r.reference}</span></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </Card>
      )}
    </div>
  );
}
