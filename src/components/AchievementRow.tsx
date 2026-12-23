"use client";

import { useState } from "react";
import AchievementBadge from "@/components/AchievementBadge";
import type { AchView } from "@/lib/achievements";

// The achievements on the website profile. Hover (desktop) shows the name and what it is for, and tapping one (phones) shows it underneath.
export default function AchievementRow({ badges }: { badges: AchView[] }) {
  const [open, setOpen] = useState<string>("");
  const shown = badges.find((b) => b.key === open);
  if (badges.length === 0) return <span style={{ color: "#8f8873" }}>No achievements yet.</span>;
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10 }}>
        {badges.map((b) => (
          <button
            key={b.key}
            type="button"
            title={`${b.name}: ${b.desc}`}
            onClick={() => setOpen((cur) => (cur === b.key ? "" : b.key))}
            style={{
              width: 70,
              display: "grid",
              justifyItems: "center",
              gap: 3,
              textAlign: "center",
              fontSize: 10,
              color: "#d4cab2",
              background: open === b.key ? "#2c4034" : "transparent",
              border: open === b.key ? "1px solid #e4c482" : "1px solid transparent",
              borderRadius: 10,
              padding: "4px 0",
              cursor: "pointer",
              WebkitTapHighlightColor: "transparent"
            }}
          >
            <AchievementBadge file={b.file} tier={b.tier} size={46} />
            {b.name}
          </button>
        ))}
      </div>
      {shown && (
        <div style={{ marginTop: 8, textAlign: "center", fontSize: 13, color: "#e4c482" }}>
          <b>{shown.name}</b>: {shown.desc}
        </div>
      )}
    </div>
  );
}
