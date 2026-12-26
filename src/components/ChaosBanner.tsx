"use client";

import { useEffect, useState } from "react";

// A full-screen "CHAOS MODE" card with a skull, what it does, and a button. It comes up on every screen when a round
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
        // Once per round on each device, whenever they next have the game open while chaos is on.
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
  const rows: { icon: string; text: string }[] = [
    { icon: "£", text: "5× XP and money on everything" },
    { icon: "⏱", text: "Short timers, so you can go again" },
    { icon: "🔫", text: "Full kit when you start or come back" }
  ];
  return (
    <div
      onClick={() => setPopup(false)}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        background: "radial-gradient(circle at 50% 40%, rgba(120, 8, 8, 0.9), rgba(12, 2, 2, 0.97))",
        fontFamily: "Georgia, serif"
      }}
    >
      <style>{`
        @keyframes rr-chaos-in { from { transform: scale(0.85); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        @keyframes rr-chaos-glow { 0%, 100% { box-shadow: 0 0 18px rgba(200, 30, 30, 0.45), inset 0 0 0 1px rgba(228, 192, 77, 0.25); } 50% { box-shadow: 0 0 40px rgba(230, 40, 40, 0.8), inset 0 0 0 1px rgba(228, 192, 77, 0.4); } }
        @keyframes rr-chaos-bar { from { transform: scaleX(1); } to { transform: scaleX(0); } }
      `}</style>
      <div
        style={{
          width: "100%",
          maxWidth: 320,
          boxSizing: "border-box",
          padding: "20px 18px 16px",
          textAlign: "center",
          color: "#f1e6c8",
          border: "1px solid #a08340",
          borderRadius: 14,
          background: "linear-gradient(180deg, #2b0e0e, #140707)",
          animation: "rr-chaos-in 0.35s ease-out, rr-chaos-glow 2s ease-in-out infinite"
        }}
      >
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style={{ display: "block", margin: "0 auto 6px" }}>
          <path d="M10 52L54 14M54 52L10 14" stroke="#a08340" strokeWidth="4" strokeLinecap="round" />
          <path d="M32 8c-11 0-19 8-19 18 0 6 3 10 7 13v7h6v-4h3v4h6v-4h3v4h6v-7c4-3 7-7 7-13 0-10-8-18-19-18z" fill="#f1e6c8" stroke="#140707" strokeWidth="2" />
          <ellipse cx="24" cy="28" rx="5" ry="6" fill="#8c1414" />
          <ellipse cx="40" cy="28" rx="5" ry="6" fill="#8c1414" />
          <path d="M32 34l-3 6h6z" fill="#140707" />
        </svg>
        <div style={{ fontSize: 11, letterSpacing: 4, color: "#e4c04d" }}>ROUND STARTED</div>
        <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: 3, lineHeight: 1.1, margin: "2px 0 12px", color: "#ff5a5a", textShadow: "0 0 16px rgba(255, 0, 0, 0.75)" }}>CHAOS MODE</div>
        <div style={{ height: 1, margin: "0 auto 12px", width: "70%", background: "linear-gradient(90deg, transparent, #a08340, transparent)" }} />
        <div style={{ display: "grid", gap: 7, textAlign: "left", margin: "0 4px 14px" }}>
          {rows.map((r) => (
            <div key={r.text} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5, lineHeight: 1.25 }}>
              <span style={{ width: 24, height: 24, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 7, border: "1px solid #a08340", background: "rgba(160, 131, 64, 0.15)", color: "#e4c04d", fontSize: 13 }}>{r.icon}</span>
              <span>{r.text}</span>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 12.5, fontStyle: "italic", color: "#d6b3a8", marginBottom: 12 }}>Shoot, die, come back and shoot again.</div>
        <button
          type="button"
          onClick={() => setPopup(false)}
          style={{ width: "100%", padding: "9px 0", border: "1px solid #e4c04d", borderRadius: 9, background: "linear-gradient(180deg, #b0904a, #6e5624)", color: "#1d1606", fontFamily: "inherit", fontSize: 14, fontWeight: 700, letterSpacing: 1, cursor: "pointer" }}
        >
          Let&apos;s go
        </button>
        <div style={{ height: 3, marginTop: 10, borderRadius: 2, background: "rgba(255, 255, 255, 0.08)", overflow: "hidden" }}>
          <div style={{ height: "100%", background: "#a08340", transformOrigin: "left", animation: "rr-chaos-bar 10s linear forwards" }} />
        </div>
      </div>
    </div>
  );
}
