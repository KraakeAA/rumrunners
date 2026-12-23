"use client";

import { useState } from "react";
import { TIER_COLOR, type Tier } from "@/lib/achievements";

// One round badge: the picture inside a ring in the tier's colour (bronze, silver or gold).
export default function AchievementBadge({ file, tier, size = 50, dim = false }: { file: string; tier: Tier; size?: number; dim?: boolean }) {
  const [bad, setBad] = useState(false);
  const c = TIER_COLOR[tier];
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        flex: "0 0 auto",
        boxSizing: "border-box",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        border: `2px solid ${c}`,
        background: "radial-gradient(circle at 50% 25%,#2c4034,#121a15)",
        boxShadow: `0 3px 10px rgba(0,0,0,.6), inset 0 0 0 2px #0d110f, inset 0 0 0 3px ${c}55`,
        opacity: dim ? 0.35 : 1,
        filter: dim ? "grayscale(.8)" : undefined
      }}
    >
      {bad ? (
        <span style={{ color: c, fontSize: size * 0.42, lineHeight: 1 }}>★</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/images/badges/${file}.webp`} alt="" width={size} height={size} style={{ width: "76%", height: "76%", objectFit: "contain" }} onError={() => setBad(true)} />
      )}
    </span>
  );
}
