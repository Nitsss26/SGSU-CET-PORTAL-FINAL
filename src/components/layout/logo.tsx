"use client";

/* eslint-disable @next/next/no-img-element */
import { useBranding } from "./branding";
import { cn } from "@/lib/utils";

/**
 * Geeks of Gurukul × Scope Global Skills University. The GoG logo appears only after its official file
 * is uploaded in System Settings (no substitute is drawn); until then the SGSU wordmark stands alone.
 */
export function Logo({ className, height = 34 }: { className?: string; height?: number }) {
  const { gogLogo } = useBranding();
  const width = Math.round((367 / 66) * height);
  return (
    <span className={cn("inline-flex items-center gap-2", className)} data-testid="brand-logo">
      {gogLogo && (
        <>
          {/* Both logos are drawn at the same height. */}
          <img src={gogLogo} alt="Geeks of Gurukul" height={height} style={{ height, width: "auto" }} className="block" data-testid="gog-logo" />
          <span className="text-sm font-semibold text-muted-foreground" aria-hidden>×</span>
        </>
      )}
      <img src="/branding/sgsu-logo-transparent.png" alt="Scope Global Skills University" width={width} height={height} className="block dark:hidden" style={{ height, width: "auto" }} />
      <img src="/branding/sgsu-logo-dark.png" alt="Scope Global Skills University" width={width} height={height} className="hidden dark:block" style={{ height, width: "auto" }} />
    </span>
  );
}

export function LogoMark({ size = 28, className, single }: { size?: number; className?: string; single?: boolean }) {
  const { gogLogo: logo } = useBranding();
  const gogLogo = single ? null : logo;
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {gogLogo && (
        <>
          <img src={gogLogo} alt="Geeks of Gurukul" height={Math.round(size * 1.35)} style={{ height: Math.round(size * 1.35), width: "auto", maxWidth: size * 3.4 }} className="block" />
          <span className="text-xs font-semibold text-muted-foreground" aria-hidden>×</span>
        </>
      )}
      <img src="/branding/sgsu-mark.png" alt="SGSU" width={size} height={size} className="block" />
    </span>
  );
}