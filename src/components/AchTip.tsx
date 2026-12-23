"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import AchievementBadge from "@/components/AchievementBadge";
import { TIER_COLOR, type Tier } from "@/lib/achievements";

const TIER_NAME: Record<Tier, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold" };

// Wraps one achievement badge. On a computer, hovering shows a little box with its name and what it is for.
// On a phone or in the app, tapping it shows the same box (tap anywhere else to close it).
export default function AchTip({
  name,
  desc,
  file,
  tier,
  earned = true,
  children,
  style
}: {
  name: string;
  desc: string;
  file: string;
  tier: Tier;
  earned?: boolean;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);

  const open = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const w = 250;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    if (r.top > 150) setPos({ left, bottom: window.innerHeight - r.top + 8 });
    else setPos({ left, top: r.bottom + 8 });
  }, []);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const away = (e: Event) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return;
      close();
    };
    document.addEventListener("pointerdown", away);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  const canHover = () => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
  const c = TIER_COLOR[tier];

  return (
    <div
      ref={ref}
      style={{ display: "block", ...style }}
      onMouseEnter={() => canHover() && open()}
      onMouseLeave={() => canHover() && setPos(null)}
      onClick={() => (canHover() ? open() : pos ? setPos(null) : open())}
    >
      {children}
      {pos &&
        createPortal(
          <div
            style={{
              position: "fixed",
              left: pos.left,
              top: pos.top,
              bottom: pos.bottom,
              width: 250,
              zIndex: 9600,
              boxSizing: "border-box",
              display: "flex",
              gap: 10,
              alignItems: "center",
              padding: "10px 12px",
              border: "1.5px solid #b0904a",
              borderRadius: 14,
              background: "radial-gradient(ellipse at 0 0,#2a3a2c,#101713)",
              boxShadow: "0 8px 26px rgba(0,0,0,.75)",
              fontFamily: "Georgia, serif",
              color: "#f1e8d3",
              pointerEvents: "none"
            }}
          >
            <AchievementBadge file={file} tier={tier} size={46} dim={!earned} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, color: "#f3e6bd", lineHeight: 1.15 }}>{name}</div>
              <div style={{ font: "700 10px Arial", letterSpacing: 1.4, textTransform: "uppercase", color: c, margin: "2px 0 3px" }}>
                {TIER_NAME[tier]}
                {earned ? "" : " · not earned yet"}
              </div>
              <div style={{ font: "12px/1.3 Arial", color: "#d4cab2" }}>{desc}</div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
