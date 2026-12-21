"use client";

import { useEffect } from "react";

// Part of the game's script defence. It counts how many taps were real (a finger or mouse) and how many were fired by
// a program, and tells the server every 30 seconds. It also fetches a small signed "ticket" and sends it with the actions
// a scripter would repeat (crimes, auto theft, the gym), so the server can tell a loaded game page from a program calling
// it directly. It shows nothing and never changes how the game plays.
export default function ScriptWatch() {
  useEffect(() => {
    let real = 0;
    let fake = 0;
    let stopUntil = 0;
    let ticket = "";
    let ticketAt = 0;
    let ticketRetryAt = 0;
    const count = (e: Event) => {
      if (e.isTrusted) real++;
      else fake++;
    };
    document.addEventListener("click", count, true);
    document.addEventListener("pointerdown", count, true);

    const original = window.fetch.bind(window);

    // Fetches a new ticket when there is none or it is getting old. Never throws; signed out just means no ticket yet.
    async function refreshTicket() {
      const now = Date.now();
      if (ticket && now - ticketAt < 15 * 60_000) return;
      if (now < ticketRetryAt) return;
      try {
        const r = await original("/api/actiontoken", { cache: "no-store" });
        if (r.ok) {
          const d = (await r.json().catch(() => ({}))) as { t?: string };
          if (typeof d.t === "string") {
            ticket = d.t;
            ticketAt = Date.now();
            return;
          }
        }
        ticketRetryAt = Date.now() + 30_000;
      } catch {
        ticketRetryAt = Date.now() + 30_000;
      }
    }

    // Adds the ticket to the game's own calls that change something. Anything else is passed through untouched.
    const wrapped: typeof window.fetch = async (input, init) => {
      try {
        const asRequest = typeof Request !== "undefined" && input instanceof Request ? input : null;
        const url = asRequest ? asRequest.url : input instanceof URL ? input.href : String(input);
        const method = (init?.method ?? asRequest?.method ?? "GET").toUpperCase();
        if (method !== "GET" && method !== "HEAD") {
          const u = new URL(url, window.location.href);
          if (u.origin === window.location.origin && u.pathname.startsWith("/api/")) {
            await refreshTicket();
            if (ticket) {
              const h = new Headers(init?.headers ?? asRequest?.headers);
              h.set("x-rr-t", ticket);
              return original(input, { ...init, headers: h });
            }
          }
        }
      } catch {
        /* fall through and send the call as it was */
      }
      return original(input, init);
    };
    window.fetch = wrapped;
    void refreshTicket();

    async function beat() {
      void refreshTicket();
      if (document.hidden || Date.now() < stopUntil) return;
      const body = { real, fake, webdriver: (navigator as Navigator & { webdriver?: boolean }).webdriver === true };
      real = 0;
      fake = 0;
      try {
        const r = await original("/api/pulse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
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
      if (window.fetch === wrapped) window.fetch = original;
    };
  }, []);
  return null;
}
