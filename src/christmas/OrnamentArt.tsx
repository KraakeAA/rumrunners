import type { OrnamentKind } from "@/christmas/config";

const COLOURS: Record<OrnamentKind, { a: string; b: string; c: string }> = {
  blue: { a: "#9fd0ff", b: "#2a74d6", c: "#0d2f6e" },
  green: { a: "#9df0a8", b: "#27a24a", c: "#0b4a1d" },
  red: { a: "#ff8a90", b: "#cf2233", c: "#6e0d17" },
  gold: { a: "#fff0a8", b: "#f0b928", c: "#8a5a05" }
};

// A Christmas bauble: a shiny ball with a brass cap and a loop to hang it by.
export default function OrnamentArt({ kind, size = 40 }: { kind: OrnamentKind; size?: number }) {
  const c = COLOURS[kind];
  const id = `orn-${kind}`;
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 40 50" aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
      <defs>
        <radialGradient id={id} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor={c.a} />
          <stop offset="0.55" stopColor={c.b} />
          <stop offset="1" stopColor={c.c} />
        </radialGradient>
      </defs>
      <path d="M20 3 q-5 0 -5 4" stroke="#d9b45a" strokeWidth="1.4" fill="none" />
      <rect x="15.5" y="7" width="9" height="6" rx="1.5" fill="#e6c25f" stroke="#7a5a12" strokeWidth="0.8" />
      <circle cx="20" cy="30" r="17" fill={`url(#${id})`} stroke="rgba(0,0,0,0.35)" strokeWidth="0.8" />
      {kind === "gold" && <path d="M5 30 q15 9 30 0" stroke="#fff6c4" strokeOpacity="0.6" strokeWidth="1.4" fill="none" />}
      {kind !== "gold" && <path d="M9 36 q11 8 22 0" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.2" fill="none" />}
      <ellipse cx="13.5" cy="22.5" rx="4.2" ry="6" transform="rotate(35 13.5 22.5)" fill="#ffffff" opacity="0.6" />
    </svg>
  );
}
