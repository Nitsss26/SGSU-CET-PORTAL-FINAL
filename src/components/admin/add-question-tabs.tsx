import Link from "next/link";
import { FileUp, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";

/** "Add Questions": two tabs — type one in manually, or import a file. */
export function AddQuestionTabs({ active }: { active: "manual" | "import" }) {
  const tabs = [
    { key: "manual", href: "/admin/questions/new", label: "Manually", icon: PenLine },
    { key: "import", href: "/admin/import/upload", label: "Import questions", icon: FileUp },
  ] as const;
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Add questions" data-testid="add-question-tabs">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} role="tab" aria-selected={active === t.key}
          className={cn("inline-flex h-11 items-center gap-2 rounded-lg px-5 text-[15px] font-semibold transition-colors", active === t.key ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted/60 text-foreground hover:bg-muted")}>
          <t.icon className="size-4" /> {t.label}
        </Link>
      ))}
    </div>
  );
}
