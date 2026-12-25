import type { CSSProperties } from "react";

// One look for every Gold page: bottle-green panels, brass lines, cream writing.
export const GOLD_TEXT = "#f1e8d3";
export const GOLD_MUTED = "#b7ad93";
export const BRASS = "#a08340";
export const LINE = "#2a3a30";

export const bar: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  fontWeight: 400,
  letterSpacing: 0.3,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  borderRadius: "3px 3px 0 0",
  textShadow: "0 1px 2px #000"
};

export const panel: CSSProperties = {
  background: "#17201c",
  border: "1px solid #6b5d3a",
  borderTop: 0,
  borderRadius: "0 0 3px 3px",
  padding: 10
};

export const table: CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  background: "#17201c",
  border: "1px solid #6b5d3a",
  borderTop: 0
};

export const cell: CSSProperties = {
  padding: "5px 8px",
  borderBottom: `1px solid ${LINE}`,
  fontSize: 12,
  lineHeight: 1.4,
  color: GOLD_TEXT,
  verticalAlign: "middle",
  overflowWrap: "anywhere"
};

export const th: CSSProperties = {
  ...cell,
  padding: "4px 8px",
  background: "#1f2a25",
  borderBottom: "1px solid #6b5d3a",
  color: "#d9b45f",
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: 0.4,
  textAlign: "left"
};

export const rowBg = (i: number, selected = false): CSSProperties => ({
  background: selected ? "#25382e" : i % 2 === 0 ? "#1c2621" : "#151d19"
});

export const field: CSSProperties = {
  height: 26,
  padding: "0 8px",
  border: `1px solid ${BRASS}`,
  borderRadius: 3,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  minWidth: 0,
  width: "100%",
  boxSizing: "border-box"
};

export const tabStyle = (active: boolean): CSSProperties => ({
  padding: "5px 6px",
  fontSize: 10.5,
  fontFamily: "Georgia, serif",
  whiteSpace: "nowrap",
  flex: "1 1 auto",
  textAlign: "center",
  color: active ? "#fff" : "#e4dac3",
  background: active
    ? "linear-gradient(180deg, rgba(255,255,255,0.1), rgba(0,0,0,0.2)), #35503f"
    : "linear-gradient(180deg, rgba(255,255,255,0.05), rgba(0,0,0,0.3)), #25382e",
  border: `1px solid ${active ? "#d2b27a" : BRASS}`,
  borderRadius: 16,
  cursor: "pointer",
  textShadow: "0 1px 2px #000"
});

export const radio = (on: boolean): CSSProperties => ({
  display: "inline-block",
  width: 14,
  height: 14,
  borderRadius: "50%",
  border: `1px solid ${BRASS}`,
  background: on ? "radial-gradient(circle at 40% 35%, #f4d77a, #c9a24a 60%, #8a6d2c)" : "#0e1411",
  verticalAlign: "middle"
});
