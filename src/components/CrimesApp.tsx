"use client";

// The app-only Crimes page: a tier at a time, swiped like the Cities page, each tier a 2 by 2 grid of crime cards.
// CrimesPage.tsx works out every number and handles committing; this only draws them.
import { useCallback, useEffect, useRef, useState } from "react";

export type AppCrime = {
  id: string;
  name: string;
  locked: boolean;
  unlock: string;
  energy: number;
  needsEnergy: boolean;
  wait: string;
  halved: boolean;
  chance: number;
  label: string;
  disabled: boolean;
};

export type AppTier = { open: boolean; unlock: string; crimes: AppCrime[] };

export type AppMajor = {
  id: string;
  name: string;
  tierNo: number;
  open: boolean;
  energy: number | null;
  needsEnergy: boolean;
  cooldown: string;
  pay: string;
  label: string;
  disabled: boolean;
  progress: string;
};

const SMOKE = "radial-gradient(ellipse at 50% 40%, rgba(150,150,150,0.5), rgba(70,70,70,0.62))";

// The picture for a crime. The app ones are saved as app-<crime id>.webp; the old website strips are the fallback.
function CardPicture({ id, dim }: { id: string; dim: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const files = [`app-${id}.webp`, `${id}.webp`, `${id}.jpg`, `${id}.png`];
  if (attempt >= files.length) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/crimes/${files[attempt]}`}
      alt=""
      onError={() => setAttempt((a) => a + 1)}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: dim ? 0.35 : 1 }}
    />
  );
}

function Bolt({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M9.4 1 3.2 9h4l-1 6 6.2-8.2h-4z" fill={color} />
    </svg>
  );
}

function Clock({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="6.6" fill="none" stroke={color} strokeWidth="1.5" />
      <path d="M8 4.2 V8.2 L10.8 9.8" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Bar({ pct, fill }: { pct: number; fill: number }) {
  return (
    <div
      aria-label={`${pct}% chance of success`}
      style={{ position: "relative", height: 13, borderRadius: 7, background: "#0e1411", border: "1px solid #5a4d28", overflow: "hidden" }}
    >
      <div style={{ width: `${Math.min(100, Math.max(0, fill * 100))}%`, height: "100%", background: "linear-gradient(180deg,#d9b24a,#7a5a14)" }} />
      <span style={{ position: "absolute", inset: 0, textAlign: "center", fontFamily: "system-ui, sans-serif", fontSize: 9, fontWeight: 700, lineHeight: "12px", color: "#fff", textShadow: "0 1px 1px #000" }}>{pct}%</span>
    </div>
  );
}

const cardBox = { borderRadius: 14, overflow: "hidden", background: "#141c18", position: "relative" as const, minHeight: 190 };
const goldBtn = {
  width: "100%",
  padding: "9px 4px",
  borderRadius: 11,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg,#9a7f3f,#4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  letterSpacing: 1.5,
  textTransform: "uppercase" as const,
};

function CrimeCard({ c, onCommit }: { c: AppCrime; onCommit: (id: string) => void }) {
  const pct = Math.round(c.chance * 100);
  return (
    <div style={{ ...cardBox, border: "1px solid #5a4d28" }}>
      <div style={{ position: "relative", height: 84, background: "linear-gradient(160deg,#4a3d28,#2a261c 60%,#14130f)" }}>
        <CardPicture id={c.id} dim={c.locked} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(20,28,24,0) 35%, #141c18 100%)" }} />
        <div style={{ position: "absolute", left: 9, right: 9, bottom: 4, fontFamily: "Georgia, serif", fontSize: 14, fontWeight: 700, lineHeight: 1.1, color: c.locked ? "#a9a28a" : "#f7efdb", textShadow: "0 1px 4px #000" }}>{c.name}</div>
      </div>
      <div style={{ padding: "6px 9px 9px" }}>
        {c.locked ? (
          <div style={{ fontFamily: "system-ui, sans-serif", fontSize: 11, color: "#e0a24f", minHeight: 38, display: "flex", alignItems: "center" }}>Unlocks at {c.unlock}</div>
        ) : (
          <>
            <div style={{ display: "flex", gap: 10, fontFamily: "system-ui, sans-serif", fontSize: 11, color: "#d9cfb4", marginBottom: 6 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: c.needsEnergy ? "#f09a8c" : "#f2cf5a", fontWeight: 700 }}>
                <Bolt color={c.needsEnergy ? "#e0735f" : "#f2cf5a"} />
                {c.energy}
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: c.halved ? "#f0c14b" : "#d9cfb4" }}>
                <Clock color={c.halved ? "#f0c14b" : "#d9cfb4"} />
                {c.wait}
              </span>
            </div>
            <div style={{ marginBottom: 8 }}>
              <Bar pct={pct} fill={c.chance} />
            </div>
          </>
        )}
        <button
          type="button"
          disabled={c.disabled}
          onClick={() => onCommit(c.id)}
          style={{ ...goldBtn, opacity: c.disabled ? 0.55 : 1, cursor: c.disabled ? "default" : "pointer" }}
        >
          {c.locked ? "Locked" : c.label}
        </button>
      </div>
    </div>
  );
}

function MajorCard({ m, onCommit }: { m: AppMajor; onCommit: (id: string) => void }) {
  return (
    <div style={{ ...cardBox, border: "1px solid #7a3a30" }}>
      <div style={{ position: "relative", height: 84, background: "linear-gradient(160deg,#4a2a22,#2a1a16 60%,#14100f)" }}>
        <CardPicture id={m.id} dim={!m.open} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(20,28,24,0) 35%, #141c18 100%)" }} />
        <div style={{ position: "absolute", left: 9, right: 9, bottom: 4, fontFamily: "Georgia, serif", fontSize: 13, fontWeight: 700, lineHeight: 1.1, color: "#f7efdb", textShadow: "0 1px 4px #000" }}>{m.name}</div>
      </div>
      <div style={{ padding: "6px 9px 9px" }}>
        <div style={{ display: "flex", gap: 10, fontFamily: "system-ui, sans-serif", fontSize: 11, color: "#d9cfb4", marginBottom: 4 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: m.needsEnergy ? "#f09a8c" : "#f2cf5a", fontWeight: 700 }}>
            <Bolt color={m.needsEnergy ? "#e0735f" : "#f2cf5a"} />
            {m.energy ?? ""}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
            <Clock color="#d9cfb4" />
            {m.cooldown}
          </span>
        </div>
        <div style={{ fontFamily: "system-ui, sans-serif", fontSize: 11, color: "#a6f09c", minHeight: 28, marginBottom: 4 }}>{m.open ? m.pay : ""}</div>
        <button
          type="button"
          disabled={m.disabled}
          onClick={() => onCommit(m.id)}
          style={{ ...goldBtn, border: "1px solid #c46a5a", background: "linear-gradient(180deg,#a3392b,#5a1a12)", opacity: m.disabled ? 0.55 : 1, cursor: m.disabled ? "default" : "pointer" }}
        >
          {m.open ? m.label : "Locked"}
        </button>
      </div>
      {!m.open && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, padding: 8, background: SMOKE, backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)", fontFamily: "Georgia, serif", color: "rgba(255,255,255,0.85)", textShadow: "0 1px 6px rgba(0,0,0,0.6)", textAlign: "center" }}>
          <span style={{ fontSize: 13 }}>Unlocks at 100% completion</span>
          <span style={{ fontFamily: "system-ui, sans-serif", fontSize: 10 }}>{m.progress}</span>
        </div>
      )}
    </div>
      );
}

export default function CrimesApp({
  tiers,
  majors,
  start,
  onTier,
  onCommit,
}: {
  tiers: AppTier[];
  majors: AppMajor[];
  start: number;
  onTier: (i: number) => void;
  onCommit: (id: string) => void;
}) {
  const count = tiers.length + 1; // the Major page sits after the last tier
  const last = count - 1;
  const scroller = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(Math.min(start, last));
  const atRef = useRef(at);

  useEffect(() => {
    atRef.current = at;
  }, [at]);

  const place = useCallback((i: number, smooth: boolean) => {
    const el = scroller.current;
    const slide = el?.children[i] as HTMLElement | undefined;
    if (!el || !slide) return;
    el.scrollTo({ left: slide.offsetLeft, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const go = useCallback((i: number) => place(Math.max(0, Math.min(last, i)), true), [place, last]);

  // Open on the tier the page chose (your highest open one) the first time it shows.
  useEffect(() => {
    place(atRef.current, false);
  }, [place]);

  // Stay lined up on the same tier if the screen changes size.
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place(atRef.current, false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [place]);

  useEffect(() => {
    const row = chips.current;
    const chip = row?.children[at] as HTMLElement | undefined;
    if (!row || !chip) return;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);

  function onScroll() {
    const el = scroller.current;
    if (!el || !el.clientWidth) return;
    const i = Math.max(0, Math.min(last, Math.round(el.scrollLeft / el.clientWidth)));
    if (i !== at) {
      setAt(i);
      onTier(i);
    }
  }

  return (
    <div>
      <div ref={chips} className="rr-city-scroll" style={{ display: "flex", gap: 6, justifyContent: "center", overflowX: "auto", scrollbarWidth: "none", padding: "2px 3px 8px" }}>
        {Array.from({ length: count }, (_, i) => {
          const isMajor = i === last;
          const on = i === at;
          const open = isMajor ? true : tiers[i].open;
          return (
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              style={{
                flex: "0 0 auto",
                padding: "5px 12px",
                borderRadius: 999,
                fontFamily: "system-ui, sans-serif",
                fontSize: 12,
                fontWeight: on ? 800 : 500,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
                border: isMajor ? (on ? "1px solid #f0b3a8" : "1px solid #7a3a30") : on ? "1px solid #fff0b0" : open ? "1px solid rgba(228,192,77,0.22)" : "1px solid rgba(255,255,255,0.15)",
                background: isMajor
                  ? on
                    ? "linear-gradient(180deg,#a3392b,#5a1a12)"
                    : "linear-gradient(180deg,#6e2b21,#3d130d)"
                  : on
                    ? "linear-gradient(180deg,#f6dc7e,#c9a43a)"
                    : open
                      ? "linear-gradient(180deg,#232d28,#19211d)"
                      : "#171d1a",
                boxShadow: on && !isMajor ? "0 4px 12px rgba(228,192,77,0.35), inset 0 1px 0 rgba(255,255,255,0.5)" : "0 2px 6px rgba(0,0,0,0.35)",
                color: isMajor ? "#f7efdb" : on ? "#1a1608" : open ? "#9a9275" : "#6e6a58",
                transition: "background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease",
              }}
            >
              {isMajor ? "Major" : on ? `Tier ${i + 1}` : `${i + 1}`}
              {!isMajor && !open ? " 🔒" : ""}
            </button>
          );
        })}
      </div>

      <div
        ref={scroller}
        onScroll={onScroll}
        className="rr-city-scroll"
        style={{ display: "flex", paddingBottom: 6, overflowX: "auto", scrollSnapType: "x mandatory", overscrollBehaviorX: "contain", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
      >
        {tiers.map((t, n) => (
          <div
            key={n}
            aria-hidden={n !== at}
            style={{ flex: "0 0 100%", width: "100%", minWidth: 0, scrollSnapAlign: "start", scrollSnapStop: "always", boxSizing: "border-box", position: "relative", opacity: n === at ? 1 : 0.45, transition: "opacity 0.25s ease" }}
          >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, gridAutoRows: "minmax(190px, auto)", alignContent: "start" }}>
              {t.crimes.map((c) => (
                <CrimeCard key={c.id} c={c} onCommit={onCommit} />
              ))}
            </div>
            {!t.open && (
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 14, background: SMOKE, backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)", fontFamily: "Georgia, serif", fontSize: 16, letterSpacing: 0.5, color: "rgba(255,255,255,0.85)", textShadow: "0 1px 6px rgba(0,0,0,0.6)" }}>
                Unlocks at {t.unlock}
              </div>
            )}
          </div>
        ))}
        <div
          aria-hidden={at !== last}
          style={{ flex: "0 0 100%", width: "100%", minWidth: 0, scrollSnapAlign: "start", scrollSnapStop: "always", boxSizing: "border-box", opacity: at === last ? 1 : 0.45, transition: "opacity 0.25s ease" }}
        >
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, gridAutoRows: "minmax(190px, auto)", alignContent: "start" }}>
            {majors.map((m) => (
              <MajorCard key={m.id} m={m} onCommit={onCommit} />
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", margin: "6px 0 2px" }}>
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            aria-label={i === last ? "Go to the major jobs" : `Go to tier ${i + 1}`}
            onClick={() => go(i)}
            style={{ padding: "5px 4px", border: 0, background: "transparent", cursor: "pointer", WebkitTapHighlightColor: "transparent" }}
          >
            <span style={{ display: "block", width: i === at ? 18 : 6, height: 6, borderRadius: 3, background: i === at ? "#d9b24a" : "#4a4636", transition: "width 0.2s ease" }} />
          </button>
        ))}
      </div>
    </div>
  );
}
