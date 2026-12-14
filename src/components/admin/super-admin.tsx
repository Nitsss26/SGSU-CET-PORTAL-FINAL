"use client";

import { useMemo, useState } from "react";
import { Copy, Download, Eye, EyeOff, FileSpreadsheet, KeyRound, Plus, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, type ApiError } from "@/lib/client-api";
import { useApi } from "@/hooks/use-api";
import { formatInZone } from "@/lib/timezone";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface AdminRow {
  id: string; fullName: string; email: string; status: "active" | "disabled"; isSuperAdmin: boolean; password: string | null;
  passwordChangedAt: string | null; passwordChangedBy: string | null; createdAt: string; lastLoginAt: string | null; lastActivityAt: string | null; actions: number; logins: number;
}

const when = (v: string | null) => (v ? formatInZone(v) : "—");

function PasswordCell({ value }: { value: string | null }) {
  const [show, setShow] = useState(false);
  if (!value) return <span className="text-xs text-muted-foreground">Not stored yet – set a new password</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <code className="rounded bg-muted px-2 py-0.5 font-mono text-sm" data-testid="admin-password">{show ? value : "••••••••••"}</code>
      <Button size="icon-sm" variant="ghost" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)} data-testid="toggle-password">{show ? <EyeOff /> : <Eye />}</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Copy password" onClick={() => void navigator.clipboard?.writeText(value).then(() => toast.success("Password copied."))}><Copy /></Button>
    </span>
  );
}

export function SuperAdmins({ selfId }: { selfId: string }) {
  const { data, error, loading, reload } = useApi<{ admins: AdminRow[] }>("/api/admin/super/admins");
  const [pwFor, setPwFor] = useState<AdminRow | null>(null);
  const [adding, setAdding] = useState(false);

  async function patch(a: AdminRow, body: Record<string, unknown>, done: string) {
    try {
      await api(`/api/admin/super/admins/${a.id}`, { method: "PATCH", json: body });
      toast.success(done);
      await reload(true);
    } catch (x) {
      toast.error((x as ApiError).message);
    }
  }

  return (
    <div className="space-y-5">
      <Alert variant="info">
        <ShieldCheck className="mr-1 inline size-4" /> Administrator passwords are stored encrypted and shown only here, to the super admin. Students&apos; passwords are never shown to anyone.
      </Alert>
      <div className="flex justify-end">
        <Button onClick={() => setAdding(true)} data-testid="add-admin"><Plus /> Add administrator</Button>
      </div>
      {loading && !data ? (
        <Skeleton className="h-48" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => void reload()} />
      ) : !data?.admins.length ? (
        <EmptyState title="No administrators" />
      ) : (
        <Card>
          <div className="overflow-x-auto" data-testid="admins-table">
            <Table>
              <THead>
                <TR><TH>Administrator</TH><TH>Password</TH><TH>Password changed</TH><TH>Last sign-in / usage</TH><TH>Actions</TH></TR>
              </THead>
              <TBody>
                {data.admins.map((a) => (
                  <TR key={a.id} data-testid="admin-row">
                    <TD>
                      <span className="font-medium">{a.fullName}</span>
                      <span className="block text-xs text-muted-foreground">{a.email}</span>
                      <span className="mt-1 flex gap-1">
                        {a.isSuperAdmin && <Badge variant="info">Super admin</Badge>}
                        {a.id === selfId && <Badge variant="outline">You</Badge>}
                      </span>
                    </TD>
                    <TD><PasswordCell value={a.password} /></TD>
                    <TD className="whitespace-nowrap">{when(a.passwordChangedAt)}{a.passwordChangedBy && <span className="block text-xs text-muted-foreground">by {a.passwordChangedBy}</span>}</TD>
                    <TD className="whitespace-nowrap">{when(a.lastLoginAt)}<span className="block text-xs text-muted-foreground">{a.logins} sign-ins · {a.actions} actions</span></TD>
                    <TD>
                      <div className="flex max-w-[220px] flex-wrap items-center gap-1">
                        <Badge variant={a.status === "active" ? "success" : "danger"}>{a.status === "active" ? "Active" : "Disabled"}</Badge>
                        <Button size="xs" variant="outline" onClick={() => setPwFor(a)} data-testid="set-password"><KeyRound /> Password</Button>
                        {a.id !== selfId && (
                          <>
                            <Button size="xs" variant="outline" onClick={() => void patch(a, { status: a.status === "active" ? "disabled" : "active" }, a.status === "active" ? `${a.fullName} disabled.` : `${a.fullName} enabled.`)}>{a.status === "active" ? "Disable" : "Enable"}</Button>
                            <Button size="xs" variant="ghost" onClick={() => void patch(a, { isSuperAdmin: !a.isSuperAdmin }, a.isSuperAdmin ? "Super admin access removed." : `${a.fullName} is now a super admin.`)}>{a.isSuperAdmin ? "Remove super" : "Make super"}</Button>
                          </>
                        )}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </Card>
      )}
      {pwFor && <PasswordDialog admin={pwFor} onClose={() => setPwFor(null)} onDone={() => void reload(true)} />}
      {adding && <AddAdminDialog onClose={() => setAdding(false)} onDone={() => void reload(true)} />}
    </div>
  );
}

function PasswordDialog({ admin, onClose, onDone }: { admin: AdminRow; onClose: () => void; onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  async function save(generate: boolean) {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ password: string }>(`/api/admin/super/admins/${admin.id}`, { method: "PATCH", json: generate ? { generatePassword: true } : { password: pw } });
      setResult(r.password);
      onDone();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
      <DialogHeader><DialogTitle>Password – {admin.fullName}</DialogTitle><DialogDescription>The administrator is signed out everywhere and must use the new password.</DialogDescription></DialogHeader>
      {result ? (
        <div className="space-y-3">
          <p className="text-sm">New password for <strong>{admin.email}</strong>:</p>
          <code className="block rounded-lg bg-muted px-3 py-2 text-center font-mono text-lg" data-testid="new-password">{result}</code>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => void navigator.clipboard?.writeText(result).then(() => toast.success("Password copied."))}><Copy /> Copy</Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label="New password" htmlFor="sa-pw" hint="At least 8 characters with a letter and a number.">
            <Input id="sa-pw" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" />
          </Field>
          {err && <Alert variant="danger">{err}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => void save(true)} disabled={busy} data-testid="generate-password"><RotateCcw /> Generate a password</Button>
            <Button onClick={() => void save(false)} loading={busy} disabled={pw.length < 8} data-testid="save-password">Set this password</Button>
          </div>
        </div>
      )}
      </DialogContent>
    </Dialog>
  );
}

function AddAdminDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ fullName: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<{ email: string; password: string } | null>(null);
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ email: string; password: string }>("/api/admin/super/admins", { method: "POST", json: { ...f, password: f.password || null } });
      setMade(r);
      onDone();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
      <DialogHeader><DialogTitle>Add administrator</DialogTitle></DialogHeader>
      {made ? (
        <div className="space-y-3 text-sm">
          <p>Administrator created. Sign-in details:</p>
          <p>Email: <strong>{made.email}</strong></p>
          <p>Password: <code className="rounded bg-muted px-2 py-0.5 font-mono" data-testid="created-admin-password">{made.password}</code></p>
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label="Full name" htmlFor="na-name"><Input id="na-name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
          <Field label="Email" htmlFor="na-email"><Input id="na-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Password" htmlFor="na-pw" hint="Leave empty to generate one."><Input id="na-pw" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="off" /></Field>
          {err && <Alert variant="danger">{err}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={() => void save()} loading={busy} disabled={f.fullName.trim().length < 2 || !f.email.includes("@")} data-testid="create-admin">Create administrator</Button>
          </div>
        </div>
      )}
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Activity ------------------------------ */

interface ActivityRow { id: string; at: string; adminId: string; admin: string; email: string; action: string; label: string; target: string; detail: string }

const ACTION_GROUPS = [
  { value: "", label: "Every activity" },
  { value: "login", label: "Sign-ins" },
  { value: "admin.", label: "Admin accounts & passwords" },
  { value: "cet.registration", label: "Student bookings (discount, reschedule, reminder)" },
  { value: "cet.document", label: "Student documents" },
  { value: "cet.coupon", label: "Discount codes" },
  { value: "cet.entrance", label: "Entrance examinations" },
  { value: "exam.", label: "Examinations" },
  { value: "question.", label: "Questions" },
  { value: "students.", label: "Students list" },
];

export function AdminActivity() {
  const [f, setF] = useState({ adminId: "", action: "", from: "", to: "", search: "" });
  const query = useMemo(() => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString(), [f]);
  const { data, error, loading, reload } = useApi<{ rows: ActivityRow[]; admins: { id: string; name: string }[] }>(`/api/admin/super/activity${query ? `?${query}` : ""}`);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const url = (format: string) => `/api/admin/super/activity?${new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), format })}`;
  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Select aria-label="Administrator" value={f.adminId} onChange={(e) => set({ adminId: e.target.value })}>
              <option value="">All administrators</option>
              {data?.admins.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
            <Select aria-label="Activity type" value={f.action} onChange={(e) => set({ action: e.target.value })}>
              {ACTION_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </Select>
            <Input aria-label="From date" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} />
            <Input aria-label="To date" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} />
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input aria-label="Search activity" placeholder="Search" value={f.search} onChange={(e) => set({ search: e.target.value })} className="pl-8" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p className="text-sm text-muted-foreground">{data ? `${data.rows.length} activities` : "Loading…"}</p>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline"><a href={url("csv")}><Download /> CSV</a></Button>
              <Button asChild size="sm"><a href={url("xlsx")} data-testid="activity-excel"><FileSpreadsheet /> Download Excel</a></Button>
            </div>
          </div>
        </CardContent>
      </Card>
      {loading && !data ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => void reload()} />
      ) : !data?.rows.length ? (
        <EmptyState title="No activity found" description="Change the filters to see more." />
      ) : (
        <Card>
          <div className="max-h-[70vh] overflow-auto" data-testid="activity-table">
            <Table>
              <THead className="sticky top-0 z-10"><TR><TH>When</TH><TH>Administrator</TH><TH>Activity</TH><TH>Details</TH></TR></THead>
              <TBody>
                {data.rows.map((r, i) => (
                  <TR key={r.id} className={i % 2 ? "bg-muted/30" : ""}>
                    <TD className="whitespace-nowrap">{formatInZone(r.at)}</TD>
                    <TD><span className="font-medium">{r.admin}</span><span className="block text-xs text-muted-foreground">{r.email}</span></TD>
                    <TD>{r.label}</TD>
                    <TD className="max-w-md whitespace-normal break-words text-xs text-muted-foreground">{r.detail || r.target}</TD>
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

