"use client";

import { useEffect } from "react";
import { browserFingerprint } from "@/lib/fingerprint";

const IDLE_MS = 5 * 60 * 1000;

// Tells the game every 30 seconds that it is open, and whether the person has touched it in the last 5 minutes.
export default function PresenceHeartbeat() {
  useEffect(() => {
    let lastTouch = Date.now();

    const sendHeartbeat = async () => {
      try {
        const r = await fetch("/api/presence", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: Date.now() - lastTouch < IDLE_MS, fp: await browserFingerprint() })
        });
        // New achievements come back here; the popup listens for this.
        const j = await r.json().catch(() => null);
        if (j && Array.isArray(j.achievements) && j.achievements.length) window.dispatchEvent(new CustomEvent("rr-achievement", { detail: j.achievements }));
      } catch {
        // Retry on the next heartbeat.
      }
    };

    // Any tap, key press or scroll counts. Coming back after being idle says so straight away.
    const touched = () => {
      const wasIdle = Date.now() - lastTouch >= IDLE_MS;
      lastTouch = Date.now();
      if (wasIdle) sendHeartbeat();
    };
    const events = ["pointerdown", "keydown", "touchstart", "scroll", "wheel"];
    events.forEach((e) => window.addEventListener(e, touched, { passive: true, capture: true }));

    sendHeartbeat();

    const interval = window.setInterval(sendHeartbeat, 60000);

    return () => {
      window.clearInterval(interval);
      events.forEach((e) => window.removeEventListener(e, touched, true));
    };
  }, []);

  return null;
}
