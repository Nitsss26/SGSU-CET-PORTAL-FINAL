"use client";

import { useState } from "react";
import { Building2, FileUp, Pencil, Plus, Power, Search } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/hooks/use-api";
import { useDebounce } from "@/hooks/use-debounce";
import { api, ApiError, qs } from "@/lib/client-api";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Alert, EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Sheet } from "@/components/ui/dialog";

interface Branch {
  id: string;
  name: string;
  code: string;
  department: string;
  program: string;
  description: string;
  status: "active" | "inactive";
  durationYears: number;
  semestersPerYear: number;
  studentCount?: number;
}

const PROGRAMS = [
  { name: "B.Tech", years: 4 },
  { name: "BCA", years: 3 },
  { name: "MCA", years: 2 },
  { name: "M.Tech", years: 2 },
  { name: "B.Sc", years: 3 },
  { name: "BBA", years: 3 },
  { name: "MBA", years: 2 },
  { name: "Diploma", years: 3 },
];

const BLANK: { name: string; code: string; department: string; program: string; description: string; status: "active" | "inactive"; durationYears: number; semestersPerYear: number } = { name: "", code: "", department: "", program: "", description: "", status: "active", durationYears: 4, semestersPerYear: 2 };

export function Branches() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const q = useDebounce(search, 300);
  const { data, error, loading, reload } = useApi<{ items: Branch[] }>(`/api/admin/branches${qs({ search: q, status })}`);
  const [editing, setEditing] = useState<(typeof BLANK & { id?: string }) | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  async function toggle(b: Branch) {
    try {
      await api(`/api/admin/branches/${b.id}`, { method: "PATCH", json: { action: "status", status: b.status === "active" ? "inactive" : "active" } });
      toast.success(b.status === "active" ? `${b.name} deactivated. It is no longer offered for new assignments.` : `${b.name} activated.`);
      await reload(true);
    } catch (e) {
      toast.error((e as ApiError).message);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Branches"
        description="The institution's official branch list. Only branches configured here appear in examination assignment and student profiles."
        breadcrumbs={[{ label: "Dashboard", href: "/admin" }, { label: "Branches" }]}
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}><FileUp /> Import list</Button>
            <Button onClick={() => setEditing({ ...BLANK })} data-testid="branch-add"><Plus /> Add branch</Button>
          </>
        }
      />
      <Card>
        <div className="flex flex-wrap gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, code, department or program" className="pl-8" aria-label="Search branches" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-40" aria-label="Status">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>
        {loading && !data ? (
          <TableSkeleton rows={5} cols={6} />
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => reload()} />
        ) : !data?.items.length ? (
          <EmptyState icon={Building2} title={q ? "No branches match" : "No branches yet"} description="Add the official branches one by one or import the list." action={<Button onClick={() => setEditing({ ...BLANK })}><Plus /> Add branch</Button>} />
        ) : (
          <Table data-testid="branches-table">
            <THead>
              <TR><TH>Branch</TH><TH>Code</TH><TH>Department</TH><TH>Program</TH><TH>Structure</TH><TH className="text-right">Students</TH><TH>Status</TH><TH /></TR>
            </THead>
            <TBody>
              {data.items.map((b) => (
                <TR key={b.id}>
                  <TD className="font-medium">{b.name}{b.description && <span className="block max-w-xs truncate text-xs font-normal text-muted-foreground">{b.description}</span>}</TD>
                  <TD className="font-mono text-xs">{b.code}</TD>
                  <TD className="text-muted-foreground">{b.department || "—"}</TD>
                  <TD className="text-muted-foreground">{b.program || "—"}</TD>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground">{b.durationYears} yr · {b.durationYears * b.semestersPerYear} sem</TD>
                  <TD className="text-right tabular-nums">{b.studentCount ?? 0}</TD>
                  <TD>{b.status === "active" ? <Badge variant="success">Active</Badge> : <Badge>Inactive</Badge>}</TD>
                  <TD className="whitespace-nowrap text-right">
                    <Button size="xs" variant="ghost" onClick={() => setEditing({ ...b })} aria-label={`Edit ${b.name}`}><Pencil /> Edit</Button>
                    <Button size="xs" variant="ghost" onClick={() => toggle(b)}><Power /> {b.status === "active" ? "Deactivate" : "Activate"}</Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      {editing && <BranchSheet value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(true); }} />}
      <ImportSheet open={importOpen} onOpenChange={setImportOpen} onDone={() => void reload(true)} />
    </div>
  );
}

function BranchSheet({ value, onClose, onSaved }: { value: typeof BLANK & { id?: string }; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(value);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const data = { name: v.name, code: v.code, department: v.department, program: v.program, description: v.description, status: v.status, durationYears: v.durationYears, semestersPerYear: v.semestersPerYear };
      if (v.id) await api(`/api/admin/branches/${v.id}`, { method: "PATCH", json: { action: "update", data } });
      else await api("/api/admin/branches", { method: "POST", json: data });
      toast.success(v.id ? "Branch updated." : "Branch added.");
      onSaved();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  const total = v.durationYears * v.semestersPerYear;
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={v.id ? `Edit ${value.name}` : "Add branch"}
      footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={v.name.trim().length < 2 || !v.code.trim()} data-testid="branch-save">Save branch</Button></div>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Program" htmlFor="b-prog">
          <Select id="b-prog" value={PROGRAMS.some((p) => p.name === v.program) ? v.program : v.program ? "__other" : ""} onChange={(e) => { const p = PROGRAMS.find((x) => x.name === e.target.value); setV({ ...v, program: e.target.value === "__other" ? "" : e.target.value, durationYears: p?.years ?? v.durationYears, semestersPerYear: 2 }); }}>
            <option value="">Choose…</option>
            {PROGRAMS.map((p) => <option key={p.name} value={p.name}>{p.name} ({p.years} years)</option>)}
          </Select>
        </Field>
        <Field label="Branch code" htmlFor="b-code" hint="Short code, e.g. CSE"><Input id="b-code" value={v.code} maxLength={20} onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase(), name: v.name || "" })} className="font-mono" /></Field>
        <div className="sm:col-span-2"><Field label="Branch name" htmlFor="b-name" hint="e.g. Computer Science Engineering"><Input id="b-name" value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field></div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {v.program ? `${v.program}: ${v.durationYears} years, ${total} semesters` : "Choose a program"}
      </p>
    </Sheet>
  );
}

function ImportSheet({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ created: number; updated: number; errors: string[] } | null>(null);
  async function run() {
    setBusy(true);
    try {
      const r = await api<{ created: number; updated: number; errors: string[] }>("/api/admin/branches/import", { method: "POST", json: { csv } });
      setResult(r);
      toast.success(`${r.created} added, ${r.updated} updated.`);
      onDone();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Import the official branch list" description="One branch per line: name, code, department, program, years, semesters per year. Existing codes are updated." footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button><Button onClick={run} loading={busy} disabled={!csv.trim()}>Import</Button></div>}>
      <Textarea rows={10} value={csv} onChange={(e) => setCsv(e.target.value)} className="font-mono text-xs" placeholder={"name,code,department,program,years,semesters\nComputer Science Engineering,CSE,Engineering,B.Tech,4,2"} aria-label="Branch list" />
      {result && (
        <Alert className="mt-3" variant={result.errors.length ? "warning" : "success"} title={`${result.created} added · ${result.updated} updated`}>
          {result.errors.length > 0 && <ul className="list-disc pl-5">{result.errors.slice(0, 20).map((e) => <li key={e}>{e}</li>)}</ul>}
        </Alert>
      )}
    </Sheet>
  );
}
