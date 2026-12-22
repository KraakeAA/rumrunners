"use client";

// The app-only Auto Theft page. AutoTheft.tsx works out the rows and handles the stealing; this only draws them.
import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { MAX_THEFT_CHANCE } from "@/lib/era";
import HalfTimerBadge from "@/components/HalfTimerBadge";

export type AppTheftRow = {
  level: number;
  name: string;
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

const btn: CSSProperties = {
  padding: "6px 12px",
  border: "1px solid #b0904a",
  borderRadius: 8,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontSize: 13,
  cursor: "pointer",
};

function ClockIcon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="6.6" fill="none" stroke={color} strokeWidth="1.5" />
      <path d="M8 4.2 V8.2 L10.8 9.8" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// App only: one job as a slim row. The job's picture fills the row, faded out on the left so the words read clearly.
function AppJobRow({ row, onClick }: { row: AppTheftRow; onClick: () => void }) {
  const { level, name, locked, unlock, energy, tired, wait, half, chance, label, disabled } = row;
  const [attempt, setAttempt] = useState(0);
  const files = [`level-${level}.webp`, `level-${level}.jpg`, `level-${level}.png`];
  const pct = Math.round(chance * 100);
  const special = level === 4;
  return (
    <div
      style={{
        position: "relative",
        height: 82,
        borderRadius: 14,
        overflow: "hidden",
        border: special ? "1px solid #b0904a" : "1px solid #5a4d28",
        background: "#1f2a25",
        boxShadow: "0 3px 10px rgba(0,0,0,0.45)"
      }}
    >
      {attempt < files.length && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/images/autotheft/${files[attempt]}`}
          alt=""
          onError={() => setAttempt((a) => a + 1)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: locked ? 0.35 : 0.95 }}
        />
      )}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, #0c1310 0%, #0c1310 36%, rgba(12,19,16,0.6) 66%, rgba(12,19,16,0.1) 100%)" }} />
      <div style={{ position: "absolute", left: 11, top: 8, right: 92, opacity: locked ? 0.7 : 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <span style={{ fontFamily: "Georgia, serif", fontSize: 15, fontWeight: 700, lineHeight: 1.15, color: special ? "#f0dca0" : "#f7efdb", textShadow: "0 1px 3px #000", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
          {special && (
            <span style={{ flex: "0 0 auto", fontSize: 9, letterSpacing: 1, padding: "0 6px", borderRadius: 999, border: "1px solid #b0904a", color: "#f0dca0", background: "rgba(12,19,16,0.7)", lineHeight: "15px" }}>RARE</span>
          )}
        </div>
        <div style={{ display: "flex", gap: 10, fontSize: 11, color: "#d9cfb4", marginTop: 3, textShadow: "0 1px 2px #000" }}>
          <span style={{ color: tired ? "#f09a8c" : undefined }}>
            <span style={{ color: "#d9473b" }}>⚡</span> {energy}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: half ? "#f0c14b" : undefined }}>
            <ClockIcon color={half ? "#f0c14b" : "#d9cfb4"} />
            {wait}
          </span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 11, bottom: 9, width: "52%" }}>
        {locked ? (
          <span style={{ fontSize: 11, color: "#e0a24f", textShadow: "0 1px 2px #000" }}>Unlocks at {unlock}</span>
        ) : (
          <div
            title={`${pct}% chance of success`}
            aria-label={`${pct}% chance of success`}
            style={{ position: "relative", height: 14, borderRadius: 7, background: "rgba(14,20,17,0.88)", border: "1px solid #5a4d28", overflow: "hidden" }}
          >
            <div style={{ width: `${Math.min(100, (chance / MAX_THEFT_CHANCE) * 100)}%`, height: "100%", background: "linear-gradient(180deg, #d9b24a, #7a5a14)" }} />
            <span style={{ position: "absolute", inset: 0, textAlign: "center", fontSize: 10, lineHeight: "13px", fontWeight: 700, color: "#fff", textShadow: "0 1px 1px #000" }}>{pct}%</span>
          </div>
        )}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        style={{
          ...btn,
          position: "absolute",
          right: 9,
          top: "50%",
          transform: "translateY(-50%)",
          minWidth: 68,
          padding: "10px 12px",
          borderRadius: 12,
          fontFamily: "Georgia, serif",
          fontSize: 14,
          opacity: disabled ? 0.55 : 1,
          cursor: disabled ? "default" : "pointer"
        }}
      >
        {locked ? "Locked" : label}
      </button>
    </div>
  );
}

export default function AutoTheftApp({ rows, currentCity, onSteal }: { rows: AppTheftRow[]; currentCity: string; onSteal: (level: number) => void }) {
  return (
    <div>
      <div style={{ textAlign: "center", margin: "4px 0 8px" }}>
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, lineHeight: 1.05, letterSpacing: 8, textIndent: 8, color: "#f0dca0", fontWeight: 700 }}>AUTO THEFT</div>
        <div style={{ marginTop: 6, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85", textTransform: "uppercase" }}>{currentCity} streets</div>
      </div>
      <HalfTimerBadge what="auto theft" />
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((r) => (
          <AppJobRow key={r.level} row={r} onClick={() => onSteal(r.level)} />
        ))}
      </div>
      <Link
        href="/cars"
        style={{ marginTop: 10, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px", borderRadius: 12, border: "1px solid #3d4a41", background: "#141c18", fontSize: 12, color: "#b7ad93", textDecoration: "none" }}
      >
        Your cars are on the Cars page ›
      </Link>
    </div>
  );
}
