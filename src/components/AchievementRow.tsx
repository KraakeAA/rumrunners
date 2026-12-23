"use client";

import AchievementBadge from "@/components/AchievementBadge";
import AchTip from "@/components/AchTip";
import type { AchView } from "@/lib/achievements";

// The achievements on the website profile. Hover (computer) or tap (phone) shows what each one is for.
export default function AchievementRow({ badges }: { badges: AchView[] }) {
  if (badges.length === 0) return <span style={{ color: "#8f8873" }}>No achievements yet.</span>;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, width: "100%" }}>
      {badges.map((b) => (
        <AchTip key={b.key} name={b.name} desc={b.desc} file={b.file} tier={b.tier}>
          <div style={{ width: 70, display: "grid", justifyItems: "center", gap: 3, textAlign: "center", fontSize: 10, color: "#d4cab2", cursor: "pointer" }}>
            <AchievementBadge file={b.file} tier={b.tier} size={46} />
            {b.name}
          </div>
        </AchTip>
      ))}
    </div>
  );
}
