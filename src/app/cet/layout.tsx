import Link from "next/link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { getBranding } from "@/services/system-settings.service";

/** Public SGSU CET pages (registration, payment, examination link). */
export default async function CetLayout({ children }: { children: React.ReactNode }) {
  const { gogLogo } = await getBranding();
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/cet/register" className="flex items-center gap-2" aria-label="SGSU-CET Portal">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/branding/sgsu-logo-transparent.png" alt="Scope Global Skills University" className="h-9 w-auto" />
            {gogLogo && (
              <>
                <span className="text-sm font-semibold text-muted-foreground" aria-hidden>×</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={gogLogo} alt="Geeks of Gurukul" className="h-9 w-auto" />
              </>
            )}
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm font-semibold text-primary sm:inline dark:text-primary-soft-foreground">SGSU-CET Portal</span>
            <Link href="/login" className="text-sm font-medium text-primary hover:underline">Student login</Link>
            <ThemeToggle />
          </div>
        </div>
        <div className="h-1 bg-accent" aria-hidden />
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}