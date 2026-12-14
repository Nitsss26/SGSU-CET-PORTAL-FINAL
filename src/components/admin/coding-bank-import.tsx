"use client";

import { useState } from "react";
import { Code2 } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/client-api";
import { Button } from "@/components/ui/button";

/** File of the 1,000 execution-verified Coding / DSA MCQs shipped with the portal. */
export const CODING_BANK_FILE = "coding/sgsu_coding_verified.jsonl";

/** One-click import of the verified Coding / DSA bank into the Question Bank. Safe to run again: duplicates are skipped. */
export function CodingBankBanner({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await api("/api/admin/import/local/confirm", { method: "POST", json: { files: [CODING_BANK_FILE], updateExisting: false, skipFlagged: false, applyCuration: true } });
      toast.success("Coding & DSA questions added to the Question Bank.");
      onDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not add the coding questions.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent-soft/40 p-4" data-testid="coding-bank-banner">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent-soft-foreground"><Code2 className="size-[18px]" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-semibold">1,000 ready Coding &amp; DSA questions are available</p>
        <p className="text-[13px] text-muted-foreground">Multiple-choice questions on arrays, strings, linked lists, stacks, trees, graphs, sorting, recursion, DP and more (Python, C, C++, Java). Every answer was checked by actually running the code.</p>
      </div>
      <Button onClick={run} loading={busy} data-testid="coding-bank-import">Add them to the Question Bank</Button>
    </div>
  );
}
