"use client";

import { useEffect, useState } from "react";
import AchievementBadge from "@/components/AchievementBadge";
import type { AchView } from "@/lib/achievements";

// "Achievement unlocked": a small gold card at the top of the screen. The heartbeat fires an "rr-achievement" event when the
// server reports new ones. If several arrive together they show one after another.
export default function AchievementPopup() {
  const [queue, setQueue] = useState<AchView[]>([]);

  useEffect(() => {
    const on = (e: Event) => {
      const list = (e as CustomEvent<AchView[]>).detail;
      if (Array.isArray(list) && list.length) setQueue((q) => [...q, ...list]);
    };
    window.addEventListener("rr-achievement", on);
    return () => window.removeEventListener("rr-achievement", on);
  }, []);

  const cur = queue[0];
  useEffect(() => {
    if (!cur) return;
    const t = window.setTimeout(() => setQueue((q) => q.slice(1)), 5000);
    return () => window.clearTimeout(t);
  }, [cur]);

  if (!cur) return null;
  return (
    <div
      key={cur.key}
      onClick={() => setQueue((q) => q.slice(1))}
      role="status"
      style={{
        position: "fixed",
        top: "calc(env(safe-area-inset-top) + 10px)",
        left: 10,
        right: 10,
        zIndex: 9500,
        maxWidth: 380,
        margin: "0 auto",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 14px",
        borderRadius: 16,
        border: "2px solid #b0904a",
        background: "linear-gradient(180deg,#2a3a2c,#141c17)",
        boxShadow: "0 8px 28px rgba(0,0,0,.8), 0 0 18px rgba(176,144,74,.35)",
        color: "#f1e8d3",
        fontFamily: "Georgia, serif",
        cursor: "pointer"
      }}
    >
      <AchievementBadge file={cur.file} tier={cur.tier} size={58} />
      <div style={{ minWidth: 0 }}>
        <div style={{ font: "700 10px Arial", letterSpacing: 1.8, textTransform: "uppercase", color: "#e4c482" }}>Achievement unlocked</div>
        <div style={{ fontSize: 18, color: "#fbf3dc", lineHeight: 1.15 }}>{cur.name}</div>
        <div style={{ font: "12px Arial", color: "#c9bfa6", marginTop: 2 }}>{cur.desc}</div>
      </div>
    </div>
  );
}
