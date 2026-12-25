"use client";

import { useEffect, useState } from "react";

// A full-screen "CHAOS MODE ACTIVATED" message with skulls. It comes up on every screen when a round
// starts, stays for 10 seconds (or until tapped) and is then gone. Nothing is left on screen afterwards.
export default function ChaosBanner() {
  const [popup, setPopup] = useState(false);

  useEffect(() => {
    let alive = true;
    async function check() {
      try {
        const r = await fetch("/api/chaos", { cache: "no-store" });
        const d = await r.json();
        if (!alive || !d.on) return;
        // Only for a round that started in the last 30 minutes (so a phone that was asleep still gets it), and only once per round.
        if (Number(d.age) > 30 * 60_000) return;
        let seen = "";
        try {
          seen = window.localStorage.getItem("chaosSeen") ?? "";
        } catch {}
        if (seen === String(d.since)) return;
        try {
          window.localStorage.setItem("chaosSeen", String(d.since));
        } catch {}
        setPopup(true);
      } catch {}
    }
    check();
    const t = window.setInterval(check, 10_000);
    const wake = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  useEffect(() => {
    if (!popup) return;
    const t = window.setTimeout(() => setPopup(false), 10_000);
    return () => window.clearTimeout(t);
  }, [popup]);

  if (!popup) return null;
  return (
    <div
      onClick={() => setPopup(false)}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100000,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        padding: 24,
        textAlign: "center",
        background: "radial-gradient(circle, rgba(140,0,0,0.94), rgba(30,0,0,0.98))",
        color: "#fff",
        fontFamily: "Georgia, serif"
      }}
    >
      <div style={{ fontSize: 54 }}>💀 💀 💀</div>
      <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 3, color: "#ff5a5a", textShadow: "0 0 18px #ff0000" }}>CHAOS MODE ACTIVATED</div>
      <div style={{ fontSize: 15, maxWidth: 300, lineHeight: 1.4 }}>
        The city has gone mad. Everyone is armed, rich and out for blood. Shoot, die, come back and shoot again.
      </div>
      <div style={{ fontSize: 54 }}>💀 💀 💀</div>
    </div>
  );
}
