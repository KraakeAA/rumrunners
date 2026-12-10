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

// A row of small round swatches. Tap one to change the table.
export default function FeltPicker({ felt, onPick }: { felt: FeltKey; onPick: (k: FeltKey) => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "4px 0" }}>
      <span style={{ fontSize: 10, color: "#b7ad93" }}>Felt</span>
      {FELTS.map((f) => (
        <button
          key={f.key}
          type="button"
          title={f.label}
          aria-label={`${f.label} felt`}
          aria-pressed={felt === f.key}
          onClick={() => onPick(f.key)}
          style={{
            width: 18,
            height: 18,
            padding: 0,
            borderRadius: "50%",
            background: f.swatch,
            border: felt === f.key ? "2px solid #e4c04d" : "1px solid #6b5d3a",
            cursor: "pointer"
          }}
        />
      ))}
    </div>
  );
}
