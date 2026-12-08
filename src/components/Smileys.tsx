"use client";

import type { ReactNode } from "react";

// The forum smileys: yellow faces drawn here, typed into a post as :name:.
export const SMILEYS = ["smile", "sad", "shock", "tongue", "unsure", "nerd", "grin", "happy", "cool", "laugh", "up", "down", "rip"] as const;
type SmileyName = (typeof SMILEYS)[number];

export function Smiley({ name, size = 20 }: { name: SmileyName; size?: number }) {
  const ink = "#3a2400";
  const defs = (
    <defs>
      <radialGradient id="sm-face" cx="0.35" cy="0.28" r="0.85">
        <stop offset="0" stopColor="#fff59a" />
        <stop offset="0.45" stopColor="#ffd62a" />
        <stop offset="1" stopColor="#e08c00" />
      </radialGradient>
      <linearGradient id="sm-skin" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe2b8" />
        <stop offset="1" stopColor="#e5a060" />
      </linearGradient>
    </defs>
  );
  const face = (
    <>
      <circle cx="12" cy="12" r="11" fill="url(#sm-face)" stroke="#6b4300" strokeWidth="1.2" />
      <ellipse cx="9" cy="6" rx="5" ry="2.6" fill="#fff" opacity="0.45" />
    </>
  );
  const eye = (cx: number) => (
    <g>
      <ellipse cx={cx} cy="10" rx="1.6" ry="2.2" fill={ink} />
      <circle cx={cx - 0.5} cy="9.1" r="0.55" fill="#fff" />
    </g>
  );
  const eyes = (
    <>
      {eye(8.4)}
      {eye(15.6)}
    </>
  );
  const line = { fill: "none", stroke: ink, strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  let inner: ReactNode = null;
  if (name === "smile") inner = <>{eyes}<path d="M6.6 14 Q12 19.6 17.4 14" {...line} /></>;
  if (name === "sad") inner = <>{eyes}<path d="M7 18.4 Q12 13.4 17 18.4" {...line} /></>;
  if (name === "shock")
    inner = (
      <>
        <circle cx="8.4" cy="9.6" r="2.5" fill="#fff" stroke={ink} strokeWidth="1" />
        <circle cx="15.6" cy="9.6" r="2.5" fill="#fff" stroke={ink} strokeWidth="1" />
        <circle cx="8.4" cy="9.8" r="1.1" fill={ink} />
        <circle cx="15.6" cy="9.8" r="1.1" fill={ink} />
        <ellipse cx="12" cy="17.4" rx="2.3" ry="3" fill={ink} />
      </>
    );
  if (name === "tongue")
    inner = (
      <>
        {eyes}
        <path d="M6.8 14.2 Q12 19 17.2 14.2" {...line} />
        <path d="M9.6 16.4 H14.4 V19 Q12 22 9.6 19 Z" fill="#ef4b6c" stroke={ink} strokeWidth="1" strokeLinejoin="round" />
        <path d="M12 16.8 V19.4" stroke={ink} strokeWidth="0.7" />
      </>
    );
  if (name === "unsure")
    inner = (
      <>
        {eyes}
        <path d="M6.2 6.6 L10.6 7.4 M13.6 7.4 L17.8 6.2" {...line} strokeWidth={1.3} />
        <path d="M7.6 17.2 L16.4 15.6" {...line} />
      </>
    );
  if (name === "nerd")
    inner = (
      <>
        <circle cx="8" cy="10" r="3.6" fill="#fff" stroke={ink} strokeWidth="1.4" />
        <circle cx="16" cy="10" r="3.6" fill="#fff" stroke={ink} strokeWidth="1.4" />
        <path d="M11.6 10 H12.4" stroke={ink} strokeWidth="1.4" />
        <path d="M4.4 9.4 L2.4 8.6 M19.6 9.4 L21.6 8.6" stroke={ink} strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="8.3" cy="10.3" r="1.2" fill={ink} />
        <circle cx="15.7" cy="10.3" r="1.2" fill={ink} />
        <path d="M7.2 16 Q12 20 16.8 16" {...line} />
        <rect x="11" y="17.2" width="2" height="2" rx="0.4" fill="#fff" stroke={ink} strokeWidth="0.7" />
      </>
    );
  if (name === "grin")
    inner = (
      <>
        {eyes}
        <path d="M5.8 13.6 H18.2 Q17.4 21 12 21 Q6.6 21 5.8 13.6 Z" fill="#fff" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M6.6 16.8 H17.4 M12 13.8 V20.8" stroke={ink} strokeWidth="0.8" />
      </>
    );
  if (name === "happy") inner = <>{eyes}<path d="M7.6 14.6 Q12 18 16.4 14.6" {...line} /></>;
  if (name === "cool")
    inner = (
      <>
        <path d="M3.4 7.6 H20.6 V10 Q20.6 13.4 17.2 13.4 Q14 13.4 13.4 10 H10.6 Q10 13.4 6.8 13.4 Q3.4 13.4 3.4 10 Z" fill="#1a1a1a" stroke="#000" strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M5.4 9 L8.4 8.6 M14.6 9 L17.6 8.6" stroke="#8a8a8a" strokeWidth="0.9" strokeLinecap="round" />
        <path d="M6.8 15.6 Q12 20.4 17.2 15.6" {...line} />
      </>
    );
  if (name === "laugh")
    inner = (
      <>
        <path d="M5.8 10.4 L8.4 7.8 L11 10.4" {...line} strokeWidth={1.5} />
        <path d="M13 10.4 L15.6 7.8 L18.2 10.4" {...line} strokeWidth={1.5} />
        <path d="M5.4 13.4 H18.6 Q17.6 21.4 12 21.4 Q6.4 21.4 5.4 13.4 Z" fill="#7a1f1f" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M6 13.8 H18 V15.6 H6 Z" fill="#fff" />
        <path d="M9.4 18.6 Q12 16.4 14.6 18.6 Q12 21 9.4 18.6 Z" fill="#ef4b6c" />
      </>
    );
  if (name === "rip")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-label="RIP" style={{ display: "inline-block", verticalAlign: "-0.3em" }}>
        <path d="M5 22 V10 Q5 2.5 12 2.5 Q19 2.5 19 10 V22 Z" fill="#8c9886" stroke="#3b443a" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M7.2 20.4 V10.2 Q7.2 4.6 12 4.6" fill="none" stroke="#b4bfae" strokeWidth="0.9" strokeLinecap="round" />
        <text x="12" y="13.6" textAnchor="middle" fontSize="6.2" fontWeight="700" fill="#1f261e" fontFamily="Georgia, serif">RIP</text>
        <path d="M3 22.4 H21" stroke="#3b443a" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  if (name === "up" || name === "down")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-label={name === "up" ? "thumbs up" : "thumbs down"} style={{ display: "inline-block", verticalAlign: "-0.3em" }}>
        {defs}
        <g transform={name === "up" ? undefined : "translate(0 24) scale(1 -1)"}>
          <path d="M2 11.5 H6.6 V21.6 H2 Z" fill="#5a7ea8" stroke="#1d2f45" strokeWidth="1.1" strokeLinejoin="round" />
          <path
            d="M7.4 12.2 L10.4 6 Q11.2 2.4 13.8 3.4 Q15.4 4.4 14.4 7.4 L13.6 9.8 H20 Q22.2 10 21.8 12.4 L20.8 18.4 Q20.4 20.8 18.2 20.8 H10 Q8.2 20.8 7.4 19.4 Z"
            fill="url(#sm-skin)"
            stroke="#7a4a1a"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path d="M11 14.6 H19.4 M10.6 17.4 H19" stroke="#b97a3a" strokeWidth="0.7" strokeLinecap="round" />
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-label={name} style={{ display: "inline-block", verticalAlign: "-0.3em" }}>
      {defs}
      {face}
      {inner}
    </svg>
  );
}
// Plain text with :name: swapped for the matching smiley, and **text** made bold.
export function withSmileys(text: string, keyBase: string): ReactNode[] {
  return text.replace(/:(lol|lmao):/gi, ":laugh:").split(/(\*\*[^*\n]+\*\*)/g).flatMap((chunk, c) => {
    const bold = /^\*\*([^*\n]+)\*\*$/.exec(chunk);
    const inner = bold ? bold[1] : chunk;
    const parts = inner.split(/(:(?:smile|sad|shock|tongue|unsure|nerd|grin|happy|cool|laugh|up|down|rip):)/g).map((part, i) => {
      const m = /^:(\w+):$/.exec(part);
      if (m && (SMILEYS as readonly string[]).includes(m[1])) return <Smiley key={`${keyBase}-${c}-${i}`} name={m[1] as SmileyName} size={15} />;
      return <span key={`${keyBase}-${c}-${i}`}>{part}</span>;
    });
    return bold ? [<strong key={`${keyBase}-b${c}`}>{parts}</strong>] : parts;
  });
}
