"use client";

// A small green pill: how many players are at a casino right now. Shown to everyone.
export default function PlayingNow({ n, short = false }: { n: number; short?: boolean }) {
  const live = n > 0;
  return (
    <span
      aria-label={`${n} playing now`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        flex: "0 0 auto",
        padding: short ? "1px 7px" : "3px 10px",
        borderRadius: 999,
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: short ? 10.5 : 12,
        fontWeight: 700,
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
        color: live ? "#bff0c8" : "#8d856f",
        background: live ? "rgba(47,143,95,0.2)" : "transparent",
        border: live ? "1px solid #4a7a58" : "1px solid #3d392c"
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: short ? 6 : 7,
          height: short ? 6 : 7,
          borderRadius: "50%",
          background: live ? "#4fd36f" : "#5a5646",
          boxShadow: live ? "0 0 6px #4fd36f" : "none"
        }}
      />
      {short ? n : `${n} playing now`}
    </span>
  );
}
