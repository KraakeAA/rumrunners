"use client";

// The app-only Auto Theft page: one big job card at a time, swipe or tap the pills to change job.
// AutoTheft.tsx works out the rows and handles the stealing; this only draws them.
import { useRef, useState } from "react";
import Link from "next/link";
import { MAX_THEFT_CHANCE } from "@/lib/era";
import HalfTimerBadge from "@/components/HalfTimerBadge";

export type AppTheftRow = {
  level: number;
  name: string;
  blurb: string;
  locked: boolean;
  unlock: string;
  energy: number;
  tired: boolean;
  wait: string;
  half: boolean;
  chance: number;
  label: string;
  disabled: boolean;
};

const PILLS = ["Back-Street", "Hot-Wire", "Garage", "Special"];

function JobPicture({ level }: { level: number }) {
  const [attempt, setAttempt] = useState(0);
  const files = [`level-${level}.webp`, `level-${level}.jpg`, `level-${level}.png`];
  if (attempt >= files.length) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/autotheft/${files[attempt]}`}
      alt=""
      onError={() => setAttempt((a) => a + 1)}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
}

// The gold ring: full circle is the top chance (the 50% cap).
function Ring({ chance, dim }: { chance: number; dim: boolean }) {
  const pct = Math.round(chance * 100);
  const C = 2 * Math.PI * 35;
  const fill = Math.min(1, chance / MAX_THEFT_CHANCE);
  return (
    <div style={{ position: "relative", width: 84, height: 84, flex: "0 0 84px", opacity: dim ? 0.4 : 1 }}>
      <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${pct}% chance of success`}>
        <circle cx="42" cy="42" r="35" fill="none" stroke="#2a2f29" strokeWidth="8" />
        <circle
          cx="42"
          cy="42"
          r="35"
          fill="none"
          stroke="#d9b24a"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - fill)}
          transform="rotate(-90 42 42)"
        />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontFamily: "Georgia, serif", fontSize: 20, fontWeight: 700, color: "#f7efdb" }}>{pct}%</span>
        <span style={{ fontFamily: "system-ui, sans-serif", fontSize: 9, letterSpacing: 1, color: "#b9ad85" }}>SUCCESS</span>
      </div>
    </div>
  );
}

function Tile({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "8px 12px",
        borderRadius: 10,
        background: "#1d2721",
        border: "1px solid #3d4a41",
        fontFamily: "system-ui, sans-serif",
        fontSize: 13,
        color: warn ? "#f09a8c" : "#e4dcc2",
      }}
    >
      <span style={{ color: "#b9ad85" }}>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export default function AutoTheftApp({ rows, currentCity, onSteal }: { rows: AppTheftRow[]; currentCity: string; onSteal: (level: number) => void }) {
  const [idx, setIdx] = useState(0);
  const touchX = useRef<number | null>(null);
  const i = Math.min(idx, rows.length - 1);
  const r = rows[i];
  if (!r) return null;
  const special = r.level === 4;

  function go(n: number) {
    setIdx(Math.max(0, Math.min(rows.length - 1, n)));
  }

  return (
    <div>
      <div style={{ textAlign: "center", margin: "4px 0 8px" }}>
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, lineHeight: 1.05, letterSpacing: 8, textIndent: 8, color: "#f0dca0", fontWeight: 700 }}>AUTO THEFT</div>
        <div style={{ marginTop: 6, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85", textTransform: "uppercase" }}>{currentCity} streets</div>
      </div>
      <HalfTimerBadge what="auto theft" />

      <div style={{ display: "flex", gap: 6, justifyContent: "center", margin: "0 0 10px", fontFamily: "system-ui, sans-serif", fontSize: 11 }}>
        {rows.map((row, n) => (
          <button
            key={row.level}
            type="button"
            onClick={() => go(n)}
            style={{
              padding: "6px 11px",
              borderRadius: 999,
              border: n === i ? "1px solid #b0904a" : "1px solid #3d4a41",
              background: n === i ? "#3a2f16" : "transparent",
              color: n === i ? "#f0dca0" : "#9a9275",
              fontSize: 11,
              opacity: row.locked ? 0.6 : 1,
              cursor: "pointer",
            }}
          >
            {PILLS[n] ?? row.name}
          </button>
        ))}
      </div>

      <div
        onTouchStart={(e) => {
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          touchX.current = null;
          if (start === null) return;
          const dx = e.changedTouches[0].clientX - start;
          if (dx < -45) go(i + 1);
          else if (dx > 45) go(i - 1);
        }}
        style={{ borderRadius: 18, overflow: "hidden", border: special ? "1px solid #b0904a" : "1px solid #5a4d28", background: "#141c18", boxShadow: "0 4px 14px rgba(0,0,0,0.5)" }}
      >
        <div style={{ position: "relative", height: 210, background: "linear-gradient(160deg,#4a3d28,#2a261c 60%,#14130f)" }}>
          <div style={{ position: "absolute", inset: 0, opacity: r.locked ? 0.4 : 1 }}>
            <JobPicture key={r.level} level={r.level} />
          </div>
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(12,19,16,0) 40%, #141c18 100%)" }} />
          {special && (
            <span style={{ position: "absolute", right: 12, top: 12, fontFamily: "system-ui, sans-serif", fontSize: 10, letterSpacing: 1, padding: "2px 9px", borderRadius: 999, border: "1px solid #b0904a", color: "#f0dca0", background: "rgba(12,19,16,0.75)" }}>RARE</span>
          )}
          <div style={{ position: "absolute", left: 14, right: 14, bottom: 10 }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 23, fontWeight: 700, lineHeight: 1.1, color: special ? "#f0dca0" : "#f7efdb", textShadow: "0 2px 6px #000" }}>{r.name}</div>
            <div style={{ fontFamily: "system-ui, sans-serif", fontSize: 12, fontStyle: "italic", color: "#cfc6a6", marginTop: 3, textShadow: "0 1px 3px #000" }}>{r.blurb}</div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 14px 6px" }}>
          <Ring chance={r.chance} dim={r.locked} />
          <div style={{ flex: 1, display: "grid", gap: 8, minWidth: 0 }}>
            {r.locked ? (
              <>
                <Tile label="Unlocks at" value={r.unlock} warn />
                <Tile label="Wait" value={`◷ ${r.wait}`} />
              </>
            ) : (
              <>
                <Tile label="Energy" value={`⚡ ${r.energy}`} warn={r.tired} />
                <Tile label="Wait" value={`◷ ${r.wait}`} warn={r.half} />
              </>
            )}
          </div>
        </div>

        <div style={{ padding: "8px 14px 14px" }}>
          <button
            type="button"
            disabled={r.disabled}
            onClick={() => onSteal(r.level)}
            style={{
              width: "100%",
              padding: "15px",
              borderRadius: 14,
              border: "1px solid #b0904a",
              background: "linear-gradient(180deg,#9a7f3f,#4d3d1c)",
              color: "#f7efdb",
              fontFamily: "Georgia, serif",
              fontSize: 19,
              letterSpacing: 3,
              textTransform: "uppercase",
              opacity: r.disabled ? 0.55 : 1,
              cursor: r.disabled ? "default" : "pointer",
            }}
          >
            {r.locked ? "Locked" : r.label}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "center", gap: 7, margin: "10px 0 8px" }}>
        {rows.map((row, n) => (
          <span key={row.level} style={{ width: n === i ? 18 : 6, height: 6, borderRadius: 3, background: n === i ? "#d9b24a" : "#4a4636" }} />
        ))}
      </div>
      <Link
        href="/cars"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px", borderRadius: 12, border: "1px solid #3d4a41", background: "#141c18", fontFamily: "system-ui, sans-serif", fontSize: 12, color: "#b7ad93", textDecoration: "none" }}
      >
        Your cars are on the Cars page ›
      </Link>
    </div>
  );
}
