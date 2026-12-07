"use client";

import { useEffect, useRef, useState } from "react";

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(r).padStart(2, "0")}s`;
}

// Whether Dolly's "half timers" favour is running, and how many milliseconds of it are left. Ticks every second.
export function useHalfTimers() {
  const [ms, setMs] = useState(0);
  const at = useRef(Date.now());
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch("/api/brothel", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d && typeof d.halfMs === "number") {
          at.current = Date.now();
          setMs(d.halfMs);
        }
      })
      .catch(() => {});
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);

  const left = Math.max(0, ms - (Date.now() - at.current));
  return { active: left > 0, left };
}

// A small gold note shown while the favour is running. Shows nothing otherwise.
export default function HalfTimerBadge({ what }: { what: string }) {
  const { active, left } = useHalfTimers();
  if (!active) return null;
  return (
    <div style={{ display: "flex", justifyContent: "center", margin: "6px 0" }}>
      <span
        style={{
          padding: "2px 10px",
          borderRadius: 999,
          border: "1px solid #6b5a30",
          background: "rgba(176,144,74,0.12)",
          color: "#d9cfae",
          fontFamily: "Georgia, serif",
          fontSize: 11
        }}
      >
        Dolly&apos;s favour: {what} waits halved · <b style={{ color: "#ffe08a", fontWeight: 400 }}>{mmss(left)} left</b>
      </span>
    </div>
  );
}
