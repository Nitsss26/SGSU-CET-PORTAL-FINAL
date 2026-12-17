"use client";

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: (...args: unknown[]) => void;
  }
}

export interface MetaEventOptions {
  name: string;
  params?: Record<string, unknown>;
  custom?: boolean;
}

/**
 * Push a virtual page view to GTM dataLayer and Meta Pixel (if loaded).
 * Used on client-side SPA route transitions where Next.js updates the URL without a full reload.
 */
export function trackPageView(url: string, title: string) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "page_view",
    page_path: url,
    page_location: window.location.href,
    page_title: title,
  });
  if (typeof window.fbq === "function") {
    window.fbq("track", "PageView");
  }
}

/**
 * Push a custom event to GTM dataLayer and optionally fire a Meta Pixel standard/custom event.
 * Ensures form submissions and JS-handled actions (which use preventDefault) are reliably tracked.
 */
export function trackEvent(
  event: string,
  params?: Record<string, unknown>,
  metaEvent?: MetaEventOptions,
) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event,
    page_path: window.location.pathname + window.location.search,
    page_title: document.title,
    ...params,
  });
  if (metaEvent && typeof window.fbq === "function") {
    window.fbq(metaEvent.custom ? "trackCustom" : "track", metaEvent.name, metaEvent.params ?? {});
  }
}

/**
 * Returns true the first time a given conversion key is seen in this browser session,
 * preventing duplicate conversion events if the user refreshes a /success page.
 */
export function markConversionOnce(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const storageKey = `sgsu_conv_${key}`;
    if (window.sessionStorage.getItem(storageKey)) return false;
    window.sessionStorage.setItem(storageKey, "1");
    return true;
  } catch {
    return true;
  }
}
