"use client";

import { useEffect, useState } from "react";
import { Download, Eye } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

const FIELDS: [string, string][] = [
  ["questionType", "single_correct, multiple_correct, numerical, or paragraph (JSON/JSONL: with a questions list)"],
  ["subject / chapter / topic", "Subject must be one of the configured subjects"],
  ["difficulty", "Easy, Medium or Hard"],
  ["question", "Question text; $…$ for inline formulas, $$…$$ for display formulas"],
  ["options", "JSON: a list of 3 or 4 options. CSV: option_1 … option_4"],
  ["optionCount", "3 for three-option questions (otherwise four are required)"],
  ["correctAnswers", "Zero-based positions of the correct options, e.g. [1] or [0, 2]. CSV: 0|2"],
  ["numericalAnswer / numericalTolerance", "For numerical questions; scientific notation such as 6.02e23 is accepted"],
  ["explanation", "Solution shown after submission (if the examination allows review)"],
  ["marks / negativeMarks", "Optional reference marks"],
  ["passageKey / passage", "CSV/JSONL rows with the same passageKey share one passage"],
];

/** Downloadable sample files for question uploads (all three formats contain every supported question type). */
export function SampleFormats({ showFields = true }: { showFields?: boolean }) {
  const [view, setView] = useState<"json" | "jsonl" | "csv" | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const open = view !== null;
  const current = view ? text[view] : undefined;
  useEffect(() => {
    if (!view || current !== undefined) return;
    let live = true;
    fetch(`/samples/sgsu-sample-questions.${view}`)
      .then((r) => r.text())
      .then((body) => {
        let pretty = body;
        if (view === "json") {
          try { pretty = JSON.stringify(JSON.parse(body), null, 2); } catch { /* keep raw */ }
        }
        if (live) setText((t) => ({ ...t, [view]: pretty }));
      })
      .catch(() => live && setText((t) => ({ ...t, [view]: "Could not load the sample." })));
    return () => { live = false; };
  }, [view, current]);
  return (
    <div className="space-y-4">
      <Dialog open={open} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>{view?.toUpperCase()} sample</DialogTitle>
            <DialogDescription>Copy this layout for your own file, or download it and replace the questions.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <pre className="max-h-[60vh] overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed" data-testid="sample-preview">{view ? (current ?? "Loading…") : ""}</pre>
          </DialogBody>
        </DialogContent>
      </Dialog>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Sample formats</CardTitle>
            <CardDescription>View or download a ready example of the file layout. Each file has a single-correct, three-option, multiple-correct, numerical and paragraph-based example.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-3">
          {(["json", "jsonl", "csv"] as const).map((f) => (
            <div key={f} className="flex items-center justify-between gap-2 rounded-md border p-3">
              <span className="text-sm font-semibold">{f.toUpperCase()} sample</span>
              <span className="flex gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => setView(f)} data-testid={`sample-view-${f}`}><Eye /> View</Button>
                <Button variant="outline" size="sm" asChild>
                  <a href={`/samples/sgsu-sample-questions.${f}`} download data-testid={`sample-${f}`}><Download /> Download</a>
                </Button>
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
      {showFields && <Card>
        <CardHeader><CardTitle>What each field means</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <THead><TR><TH>Field</TH><TH>Meaning</TH></TR></THead>
            <TBody>{FIELDS.map(([f, d]) => <TR key={f}><TD className="font-mono text-xs">{f}</TD><TD className="text-sm">{d}</TD></TR>)}</TBody>
          </Table>
        </CardContent>
      </Card>}
    </div>
  );
}
