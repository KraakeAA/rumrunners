"use client";

import { useEffect, useState } from "react";

// Table felt colours. Each one is a picture: public/images/casino/<table>-table-<colour>.webp,
// and "green" is the original <table>-table.webp. To use a new picture, drop it in with that name.
export const FELTS = [
  { key: "green", label: "Green", swatch: "#1f6b3a" },
  { key: "burgundy", label: "Burgundy", swatch: "#6e1424" },
  { key: "navy", label: "Navy", swatch: "#14305f" },
  { key: "purple", label: "Purple", swatch: "#4a1f6b" },
  { key: "black", label: "Black", swatch: "#26262a" }
] as const;

export type FeltKey = (typeof FELTS)[number]["key"];
export type FeltTable = "blackjack" | "poker";

// Jacks or Better starts burgundy so it doesn't look like the blackjack table.
const DEFAULTS: Record<FeltTable, FeltKey> = { blackjack: "green", poker: "burgundy" };

export function feltImage(table: FeltTable, felt: FeltKey): string {
  return felt === "green" ? `/images/casino/${table}-table.webp` : `/images/casino/${table}-table-${felt}.webp`;
}

// The felt the player picked for this table, remembered on this device.
export function useFelt(table: FeltTable): [FeltKey, (k: FeltKey) => void] {
  const [felt, setFelt] = useState<FeltKey>(DEFAULTS[table]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`rr-felt-${table}`);
      if (saved && FELTS.some((f) => f.key === saved)) setFelt(saved as FeltKey);
    } catch {
      /* private mode: keep the default */
    }
  }, [table]);

  function choose(k: FeltKey) {
    setFelt(k);
    try {
      window.localStorage.setItem(`rr-felt-${table}`, k);
    } catch {
      /* ignore */
    }
  }
  return [felt, choose];
}

// A slim gold-trimmed bar with a row of small jewel-like swatches. Tap one to change the table.
export default function FeltPicker({ felt, onPick }: { felt: FeltKey; onPick: (k: FeltKey) => void }) {
  const current = FELTS.find((f) => f.key === felt)?.label ?? "";
  return (
    <div style={{ display: "flex", justifyContent: "center", padding: "6px 0 8px" }}>
      <style>{`
        .rr-felt { display: inline-flex; align-items: center; gap: 9px; padding: 4px 12px 4px 13px; border-radius: 999px;
          border: 1px solid #8a7038; background: linear-gradient(180deg, rgba(34,29,18,0.96), rgba(14,12,8,0.96));
          box-shadow: 0 2px 8px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,236,170,0.14); }
        .rr-felt-label { font: 10px/1 Georgia, serif; letter-spacing: 2px; text-transform: uppercase; color: #cdb676; min-width: 46px; text-align: right; }
        .rr-felt-sep { width: 1px; height: 14px; background: linear-gradient(180deg, transparent, #8a7038, transparent); }
        .rr-felt-dot { position: relative; width: 17px; height: 17px; padding: 0; border-radius: 50%; cursor: pointer; border: 1px solid rgba(0,0,0,0.6);
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.35), inset 0 -2px 3px rgba(0,0,0,0.45), 0 1px 2px rgba(0,0,0,0.6); transition: transform 0.12s; }
        .rr-felt-dot:active { transform: scale(0.9); }
        .rr-felt-dot.on { box-shadow: 0 0 0 1.5px #0e0c08, 0 0 0 3px #e4c04d, 0 0 8px 2px rgba(228,192,77,0.55), inset 0 1px 1px rgba(255,255,255,0.35); transform: scale(1.05); }
      `}</style>
      <div className="rr-felt" role="group" aria-label="Table felt">
        <span className="rr-felt-label">{current}</span>
        <span className="rr-felt-sep" aria-hidden="true" />
        {FELTS.map((f) => (
          <button
            key={f.key}
            type="button"
            title={f.label}
            aria-label={`${f.label} felt`}
            aria-pressed={felt === f.key}
            className={felt === f.key ? "rr-felt-dot on" : "rr-felt-dot"}
            onClick={() => onPick(f.key)}
            style={{ background: `radial-gradient(circle at 35% 28%, ${f.swatch}, ${f.swatch} 45%, #000 190%)` }}
          />
        ))}
      </div>
    </div>
  );
}
