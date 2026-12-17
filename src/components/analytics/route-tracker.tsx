"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { trackPageView } from "@/lib/analytics";

/**
 * Tracks Next.js App Router client-side navigations for GTM and Meta Pixel.
 * Skips the initial mount (handled by GTM Container Loaded / Meta Pixel init),
 * and waits for Next.js to update <title> before pushing `page_view` to dataLayer.
 */
export function RouteTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const url = search ? `${pathname}?${search}` : pathname;
  const isFirst = useRef(true);
  const lastTitle = useRef<string>("");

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

    // Fallback in case the new route shares the same title or updates synchronously.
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
 * If Meta Pixel is instead injected via GTM, RouteTracker still fires fbq("track", "PageView")
 * on every client-side route change whenever window.fbq is present.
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
