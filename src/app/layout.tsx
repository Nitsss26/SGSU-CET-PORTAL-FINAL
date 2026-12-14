import { SupportChat } from "@/components/support/support-chat";
import type { Metadata, Viewport } from "next";
import { withInstitution } from "@/lib/branding";
import localFont from "next/font/local";
import "katex/dist/katex.min.css";
import "./globals.css";
import { Providers } from "@/components/layout/providers";
import { getBranding } from "@/services/system-settings.service";
import { GoogleTagManager } from "@next/third-parties/google"

/**
 * Poppins, self-hosted through next/font (preloaded, font-display: swap, size-adjusted fallback).
 * The files come from the @fontsource/poppins package, so builds do not depend on Google Fonts.
 * Mathematics keeps KaTeX's own fonts.
 */
const poppins = localFont({
  src: [
    { path: "../../node_modules/@fontsource/poppins/files/poppins-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/poppins/files/poppins-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../node_modules/@fontsource/poppins/files/poppins-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../../node_modules/@fontsource/poppins/files/poppins-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-poppins",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "Segoe UI", "sans-serif"],
});


export async function generateMetadata(): Promise<Metadata> {
  const { moduleName } = await getBranding();
  return {
    title: { default: withInstitution(moduleName), template: `%s · ${withInstitution(moduleName)}` },
    description: `${moduleName}: online examinations of Scope Global Skills University, Bhopal.`,
    applicationName: withInstitution(moduleName),
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f9fc" },
    { media: "(prefers-color-scheme: dark)", color: "#101014" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const branding = await getBranding();
  return (
    <html lang="en-IN" className={poppins.variable} suppressHydrationWarning>
      <GoogleTagManager gtmId="GTM-TWMW8L62" />
      <body>
        <Providers branding={branding}>
          {children}
          <SupportChat />
        </Providers>
      </body>
    </html>
  );
}
