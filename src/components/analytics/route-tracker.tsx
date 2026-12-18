"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { trackPageView } from "@/lib/analytics";

/**
 * Forces full-page reloads on internal link navigations so GTM (Container Loaded,
 * DOM Ready, Window Loaded) and Meta Pixel fire reliably on every page change,
 * and also keeps a fallback SPA tracker for any client-only URL updates.
 */
export function RouteTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const url = search ? `${pathname}?${search}` : pathname;
  const isFirst = useRef(true);
  const lastTitle = useRef<string>("");

  // Intercept internal <a>/<Link> clicks in capture phase to perform a full document reload.
  useEffect(() => {
    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) {
        return;
      }

      let dest: URL;
      try {
        dest = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (dest.origin !== window.location.origin) return;
      if (dest.pathname === window.location.pathname && dest.search === window.location.search) return;
      if (window.location.pathname.startsWith("/attempt/")) return;

      e.preventDefault();
      e.stopPropagation();
      window.location.assign(dest.href);
    };

    document.addEventListener("click", onDocumentClick, true);
    return () => document.removeEventListener("click", onDocumentClick, true);
  }, []);

  // Fallback SPA tracker if any route changes without a full reload.
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      lastTitle.current = document.title;
      return;
    }

    const prevTitle = lastTitle.current;
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      lastTitle.current = document.title;
      trackPageView(url, document.title);
    };

    const titleEl = document.querySelector("title");
    const observer = titleEl
      ? new MutationObserver(() => {
          if (document.title && document.title !== prevTitle) {
            observer?.disconnect();
            fire();
          }
        })
      : null;

    if (observer && titleEl) {
      observer.observe(titleEl, { childList: true, characterData: true, subtree: true });
    }

    const timer = window.setTimeout(() => {
      observer?.disconnect();
      fire();
    }, 150);

    return () => {
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, [url]);

  return null;
}

/**
 * Optional Meta Pixel base script (activated when NEXT_PUBLIC_META_PIXEL_ID is configured).
 */
export function MetaPixel({ pixelId }: { pixelId?: string }) {
  if (!pixelId) return null;
  const safeId = pixelId.replace(/[^0-9]/g, "");
  if (!safeId) return null;
  return (
    <>
      <Script id="meta-pixel-init" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${safeId}');fbq('track','PageView');`}
      </Script>
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img height="1" width="1" style={{ display: "none" }} src={`https://www.facebook.com/tr?id=${safeId}&ev=PageView&noscript=1`} alt="" />
      </noscript>
    </>
  );
}
