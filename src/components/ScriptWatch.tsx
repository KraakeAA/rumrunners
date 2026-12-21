"use client";

import { useEffect } from "react";

// Part of the game's script defence. It counts how many taps were real (a finger or mouse) and how many were fired by
// a program, and tells the server every 30 seconds. It shows nothing and never changes how the game plays.
export default function ScriptWatch() {
  useEffect(() => {
    let real = 0;
    let fake = 0;
    let stopUntil = 0;
    const count = (e: Event) => {
      if (e.isTrusted) real++;
      else fake++;
    };
    document.addEventListener("click", count, true);
    document.addEventListener("pointerdown", count, true);

    async function beat() {
      if (document.hidden || Date.now() < stopUntil) return;
      const body = { real, fake, webdriver: (navigator as Navigator & { webdriver?: boolean }).webdriver === true };
      real = 0;
      fake = 0;
      try {
        const r = await fetch("/api/pulse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
        // Signed out (login page): stay quiet for half a minute, then try again so a fresh login is picked up quickly.
        if (r.status === 401) stopUntil = Date.now() + 30_000;
      } catch {
        /* try again next time */
      }
    }
    const first = window.setTimeout(beat, 5000);
    const t = window.setInterval(beat, 30000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
      document.removeEventListener("click", count, true);
      document.removeEventListener("pointerdown", count, true);
    };
  }, []);
  return null;
}
