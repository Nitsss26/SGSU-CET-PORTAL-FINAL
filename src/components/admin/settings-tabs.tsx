import Link from "next/link";
import { cn } from "@/lib/utils";

/** Settings: Examination Defaults and System, one page with two tabs. */
export function SettingsTabs({ active }: { active: "defaults" | "system" }) {
  const tabs = [
    { id: "defaults", label: "Examination Defaults", href: "/admin/settings/exam-defaults" },
    { id: "system", label: "System", href: "/admin/settings" },
  ] as const;
  return (
    <div className="flex gap-2 border-b" role="tablist" aria-label="Settings" data-testid="settings-tabs">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          role="tab"
          aria-selected={active === t.id}
          className={cn("-mb-px border-b-2 px-4 py-2.5 text-[15px] font-semibold transition-colors", active === t.id ? "border-primary text-primary dark:text-primary-soft-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
