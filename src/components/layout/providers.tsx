"use client";

import { BrandingProvider } from "./branding";
import type { Branding } from "@/lib/branding";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";

export function Providers({ children, branding }: { children: React.ReactNode; branding: Branding }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="sgsu-theme" disableTransitionOnChange>
      <BrandingProvider value={branding}>{children}</BrandingProvider>
      <Toaster position="top-right" richColors closeButton toastOptions={{ className: "text-[14.5px]" }} />
    </ThemeProvider>
  );
}
