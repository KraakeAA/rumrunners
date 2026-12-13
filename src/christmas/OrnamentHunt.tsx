"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import OrnamentArt from "@/christmas/OrnamentArt";
import { christmasOn, type OrnamentKind } from "@/christmas/config";

// While you play, an ornament now and then appears somewhere on the screen. Tap it to collect it.
// The server decides when one turns up and what it is worth; this only shows it.

type Spawn = { id: string; kind: OrnamentKind; value: number; until: number; x: number; y: number };

export default function OrnamentHunt() {
  const [spawn, setSpawn] = useState<Spawn | null>(null);
  const [popup, setPopup] = useState<{ text: string; x: number; y: number; id: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const busy = useRef(false);
  const lastId = useRef("");
  const pathname = usePathname();

  const check = useCallback(async (newScreen: boolean) => {
    if (document.hidden || busy.current || !christmasOn()) return;
    busy.current = true;
    try {
      const r = await fetch(newScreen ? "/api/ornaments?screen=1" : "/api/ornaments", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (typeof d.count === "number") window.dispatchEvent(new CustomEvent("rr-ornaments", { detail: d.count }));
      if (d.spawn && typeof d.spawn.msLeft === "number" && d.spawn.msLeft > 1500) {
        const until = Date.now() + d.spawn.msLeft;
        const id = `${d.spawn.kind}-${Math.round(d.spawn.msLeft / 1000 + Date.now() / 1000)}`;
        // Anywhere on the screen, clear of the top bar and the footer.
        const w = window.innerWidth;
        const h = window.innerHeight;
        const x = 16 + Math.random() * Math.max(10, w - 80);
        const y = 96 + Math.random() * Math.max(10, h - 96 - 140);
        // The same ornament just moves to a new spot when you change screen.
        setSpawn((cur) => (cur && cur.kind === d.spawn.kind && Math.abs(cur.until - until) < 3000 ? { ...cur, x, y } : { id, kind: d.spawn.kind, value: d.spawn.value, until, x, y }));
        lastId.current = id;
      } else if (newScreen) {
        setSpawn(null);
      }
    } catch {
      // Try again next time.
    } finally {
      busy.current = false;
    }
  }, []);

  // Every new screen: see whether an ornament turns up.
  useEffect(() => {
    if (!christmasOn()) return;
    const t = window.setTimeout(() => void check(true), 600);
    return () => window.clearTimeout(t);
  }, [check, pathname]);

  useEffect(() => {
    if (!christmasOn()) return;
    const onShow = () => void check(false);
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [check]);

  // Count down so the ornament can blink when it is about to go, and then go.
  useEffect(() => {
    if (!spawn) return;
    const t = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= spawn.until) setSpawn(null);
    }, 250);
    return () => window.clearInterval(t);
  }, [spawn]);

  useEffect(() => {
    if (!popup) return;
    const t = window.setTimeout(() => setPopup(null), 1300);
    return () => window.clearTimeout(t);
  }, [popup]);

  async function collect() {
    const s = spawn;
    if (!s) return;
    setSpawn(null);
    try {
      const r = await fetch("/api/ornaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "collect" })
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.gained === "number") {
        setPopup({ text: `+${d.gained} ornament${d.gained === 1 ? "" : "s"}`, x: s.x, y: s.y, id: Date.now() });
        if (typeof d.count === "number") window.dispatchEvent(new CustomEvent("rr-ornaments", { detail: d.count }));
      } else {
        setPopup({ text: d.error || "Missed it.", x: s.x, y: s.y, id: Date.now() });
      }
    } catch {
      setPopup({ text: "Missed it.", x: s.x, y: s.y, id: Date.now() });
    }
  }

  const left = spawn ? spawn.until - now : 0;
  const fading = spawn !== null && left < 5000;

  return (
    <>
      <style>{`
        @keyframes rr-orn-swing { 0%,100% { transform: rotate(-9deg); } 50% { transform: rotate(9deg); } }
        @keyframes rr-orn-in { from { opacity: 0; transform: translateY(-30px) scale(.6); } to { opacity: 1; transform: none; } }
        @keyframes rr-orn-blink { 0%,100% { opacity: 1; } 50% { opacity: .25; } }
        @keyframes rr-orn-up { from { opacity: 1; transform: translateY(0); } to { opacity: 0; transform: translateY(-46px); } }
      `}</style>
      {spawn && (
        <button
          key={spawn.id}
          type="button"
          onClick={() => void collect()}
          aria-label="Collect the ornament"
          style={{
            position: "fixed",
            left: spawn.x,
            top: spawn.y,
            zIndex: 46,
            width: 56,
            height: 72,
            padding: 0,
            border: 0,
            background: "transparent",
            cursor: "pointer",
            touchAction: "manipulation",
            animation: "rr-orn-in .5s ease-out",
            filter: `drop-shadow(0 0 8px ${spawn.kind === "gold" ? "rgba(255,214,90,.95)" : spawn.kind === "blue" ? "rgba(120,180,255,.85)" : spawn.kind === "green" ? "rgba(110,230,140,.85)" : "rgba(255,120,130,.85)"})`
          }}
        >
          <span style={{ display: "block", transformOrigin: "50% 6%", animation: `rr-orn-swing 2.2s ease-in-out infinite${fading ? ", rr-orn-blink .5s linear infinite" : ""}` }}>
            <OrnamentArt kind={spawn.kind} size={48} />
          </span>
        </button>
      )}
      {popup && (
        <div
          key={popup.id}
          aria-live="polite"
          style={{
            position: "fixed",
            left: Math.max(8, Math.min(popup.x - 10, (typeof window !== "undefined" ? window.innerWidth : 360) - 150)),
            top: popup.y,
            zIndex: 47,
            pointerEvents: "none",
            padding: "2px 8px",
            borderRadius: 10,
            background: "rgba(0,0,0,.7)",
            color: "#ffe27a",
            fontWeight: 800,
            fontSize: 14,
            fontFamily: "system-ui, sans-serif",
            textShadow: "0 1px 2px #000",
            animation: "rr-orn-up 1.3s ease-out forwards"
          }}
        >
          {popup.text}
        </div>
      )}
    </>
  );
}
