import Link from "next/link";
import { cn } from "@/lib/utils";

/** Students: one place for student accounts and CET registrations (payment, Login ID, emails). */
export function StudentsTabs({ active }: { active: "students" | "registrations" }) {
  const tabs = [
    { id: "students", label: "Students", href: "/admin/students" },
    { id: "registrations", label: "CET Registrations & Payments", href: "/admin/entrance/registrations" },
  ] as const;
  return (
    <div className="mb-5 flex gap-2 border-b" role="tablist" aria-label="Students" data-testid="students-tabs">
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
