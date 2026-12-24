"use client";

import { useEffect, useRef, useState } from "react";

// For app-only screens that must fit the phone above the tab bar with no page scroll.
// Put `ref` on the screen's root element and give it `height: h`. The page itself will not scroll while the screen is open.
export function useAppFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    // Only the real app (or the ?app=1 preview) locks the page. Desktop and ordinary browsers must still scroll.
    const inApp = html.getAttribute("data-app") === "1";
    if (inApp) {
      html.style.overflow = "hidden";
      body.style.overflow = "hidden";
    }
    const fit = () => {
      if (inApp && window.scrollY !== 0) window.scrollTo(0, 0);
      const bar = document.querySelector(".rr-app-bar");
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      const top = root.getBoundingClientRect().top;
      setH(Math.max(300, Math.floor(barTop - top - 4)));
    };
    fit();
    const ticks = [150, 400, 900, 1800].map((ms) => window.setTimeout(fit, ms));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(body);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      ticks.forEach((x) => window.clearTimeout(x));
      ro?.disconnect();
      vv?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      if (inApp) {
        html.style.overflow = prevHtml;
        body.style.overflow = prevBody;
      }
    };
  }, []);

  return { ref, h };
}
