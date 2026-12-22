"use client";

// The app-only Auto Theft page: one big job card at a time, swiped like the Cities page. Jobs you have not unlocked yet are not cards; the next one shows as a note.
// AutoTheft.tsx works out the rows and handles the stealing; this only draws them.
import { useCallback, useEffect, useRef, useState } from "react";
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
  const files = [`app-level-${level}.webp`, `level-${level}.webp`, `level-${level}.jpg`, `level-${level}.png`];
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

function JobCard({ r, onSteal }: { r: AppTheftRow; onSteal: (level: number) => void }) {
  const special = r.level === 4;
  return (
    <div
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
  );
}

export default function AutoTheftApp({ rows, currentCity, onSteal }: { rows: AppTheftRow[]; currentCity: string; onSteal: (level: number) => void }) {
  // Only jobs you can do are cards. If somehow none are open, show the first so the page is never empty.
  const open = rows.filter((x) => !x.locked);
  const shown = open.length > 0 ? open : rows.slice(0, 1);
    const nextLocked = rows.find((x) => x.locked);
  const last = shown.length - 1;

  const scroller = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);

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

  // Open on the job you were last looking at.
  useEffect(() => {
    try {
      const saved = Number(sessionStorage.getItem("rr-theft-at"));
      if (saved > 0 && saved <= last) {
        setAt(saved);
        atRef.current = saved;
        place(saved, false);
      }
    } catch {}
  }, [place, last]);

  // Stay lined up on the same job if the screen changes size.
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place(atRef.current, false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [place]);

  // Keep the chosen pill in the middle of the pill row.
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
      try {
        sessionStorage.setItem("rr-theft-at", String(i));
      } catch {}
    }
  }

  return (
    <div>
      <div style={{ textAlign: "center", margin: "4px 0 8px" }}>
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, lineHeight: 1.05, letterSpacing: 8, textIndent: 8, color: "#f0dca0", fontWeight: 700 }}>AUTO THEFT</div>
        <div style={{ marginTop: 6, fontFamily: "system-ui, sans-serif", fontSize: 9.5, letterSpacing: 2.3, color: "#b9ad85", textTransform: "uppercase" }}>{currentCity} streets</div>
      </div>
      <HalfTimerBadge what="auto theft" />

      <div ref={chips} className="rr-city-scroll" style={{ display: "flex", gap: 7, justifyContent: shown.length < 4 ? "center" : undefined, overflowX: "auto", scrollbarWidth: "none", padding: "2px 3px 8px" }}>
        {shown.map((row, n) => {
          const on = n === at;
          return (
            <button
              key={row.level}
              type="button"
              onClick={() => go(n)}
              style={{
                flex: "0 0 auto",
                padding: "5px 13px",
                borderRadius: 999,
                border: on ? "1px solid #fff0b0" : "1px solid rgba(228,192,77,0.22)",
                background: on ? "linear-gradient(180deg, #f6dc7e, #c9a43a)" : "linear-gradient(180deg, #232d28, #19211d)",
                boxShadow: on ? "0 4px 12px rgba(228,192,77,0.35), inset 0 1px 0 rgba(255,255,255,0.5)" : "0 2px 6px rgba(0,0,0,0.35)",
                color: on ? "#1a1608" : "#9a9275",
                fontSize: 12,
                fontWeight: on ? 800 : 500,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
                transition: "background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease",
              }}
            >
              {PILLS[row.level - 1] ?? row.name}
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
        {shown.map((row, n) => (
          <div
            key={row.level}
            aria-hidden={n !== at}
            style={{ flex: "0 0 100%", width: "100%", minWidth: 0, scrollSnapAlign: "start", scrollSnapStop: "always", boxSizing: "border-box", opacity: n === at ? 1 : 0.45, transition: "opacity 0.25s ease" }}
          >
            <JobCard r={row} onSteal={onSteal} />
          </div>
        ))}
      </div>

      {shown.length > 1 && (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", margin: "6px 0 2px" }}>
          {shown.map((row, n) => (
            <button
              key={row.level}
              type="button"
              aria-label={`Go to ${row.name}`}
              onClick={() => go(n)}
              style={{ padding: "5px 4px", border: 0, background: "transparent", cursor: "pointer", WebkitTapHighlightColor: "transparent" }}
            >
              <span style={{ display: "block", width: n === at ? 18 : 6, height: 6, borderRadius: 3, background: n === at ? "#d9b24a" : "#4a4636", transition: "width 0.2s ease" }} />
            </button>
          ))}
        </div>
      )}

      {nextLocked && open.length > 0 && (
        <div style={{ textAlign: "center", margin: "6px 0 8px", fontFamily: "system-ui, sans-serif", fontSize: 11, color: "#e0a24f" }}>
          Next job: {nextLocked.name}, unlocks at {nextLocked.unlock}
        </div>
      )}
      <Link
        href="/cars"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px", borderRadius: 12, border: "1px solid #3d4a41", background: "#141c18", fontFamily: "system-ui, sans-serif", fontSize: 12, color: "#b7ad93", textDecoration: "none" }}
      >
        Your cars are on the Cars page ›
      </Link>
    </div>
  );
}
