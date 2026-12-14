"use client";

import { useState } from "react";
import { GraduationCap, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CreateExam } from "./create-exam";
import { ExamTypeContext } from "./exam-type-context";

const LOCKED_MESSAGE = "This has been locked by the company.";

/** Create Examination: "TNP Examination" (locked by the company) and "Entrance Examination" (default). */
export function CreateExamTabs({ normalLocked }: { normalLocked: boolean }) {
  const [tab, setTab] = useState<"normal" | "entrance">(normalLocked ? "entrance" : "normal");
  const [lockedOpen, setLockedOpen] = useState(false);
  const tabs = [
    { id: "normal" as const, label: "TNP Examination", icon: Lock, locked: normalLocked },
    { id: "entrance" as const, label: "Entrance Examination", icon: GraduationCap, locked: false },
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b" role="tablist" aria-label="Examination type">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            data-testid={`exam-type-${t.id}`}
            onClick={() => (t.locked ? setLockedOpen(true) : setTab(t.id))}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-[15px] font-semibold transition-colors",
              tab === t.id ? "border-primary text-primary dark:text-primary-soft-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              t.locked && "opacity-70",
            )}
          >
            <t.icon className="size-4" aria-hidden />
            {t.label}
            {t.locked ? <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold">🔒 Locked</span> : t.id === "entrance" && <span className="rounded bg-success-soft px-1.5 py-0.5 text-[11px] font-semibold text-success">Active</span>}
          </button>
        ))}
      </div>
      <ExamTypeContext.Provider value={tab}>
        <CreateExam key={tab} />
      </ExamTypeContext.Provider>
      <Dialog open={lockedOpen} onOpenChange={setLockedOpen}>
        <DialogContent data-testid="normal-locked-dialog">
          <DialogHeader>
            <DialogTitle>🔒 {LOCKED_MESSAGE}</DialogTitle>
            <DialogDescription>TNP Examination creation is currently unavailable. Existing examinations, their links and results keep working.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setLockedOpen(false)}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
