import type { CSSProperties } from "react";

// The look shared by the Auction House tabs: the same dark-green cards and gold pills as the Bullet Factory.
export const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
export const MUTED = "#c9bfa6";
export const GOLD = "#e4c04d";

export const card: CSSProperties = {
  marginTop: 6,
  padding: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
  color: "#f1e8d3",
  fontSize: 12
};

export const pill: CSSProperties = {
  height: 24,
  padding: "0 12px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer",
  flexShrink: 0
};
export const pillQuiet: CSSProperties = { ...pill, border: "1px solid #3d4a41", background: "#1a221e", color: MUTED };
export const pillOff: CSSProperties = { ...pill, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "default" };

export const priceBox: CSSProperties = {
  height: 24,
  width: 92,
  boxSizing: "border-box",
  padding: "0 8px",
  borderRadius: 8,
  border: "1px solid #46534a",
  background: "#18211c",
  color: "#f6eedb",
  fontSize: 16,
  fontFamily: "inherit"
};

export const plateStyle: CSSProperties = {
  display: "inline-block",
  padding: "0 5px",
  background: "linear-gradient(180deg, #f1ecd8, #d9d3bb)",
  color: "#141414",
  border: "1px solid #141414",
  borderRadius: 3,
  fontFamily: "Georgia, serif",
  fontWeight: 700,
  fontSize: 10,
  letterSpacing: 1,
  lineHeight: "15px",
  whiteSpace: "nowrap",
  boxShadow: "0 1px 2px rgba(0,0,0,0.5)"
};

export const pagerRow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, fontSize: 12, color: MUTED };
export const footnote: CSSProperties = { margin: "8px 4px 0", fontSize: 10, color: "#7d7663", textAlign: "center", lineHeight: 1.45 };
