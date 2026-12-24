"use client";

// App only. The look of the Cities page inside the App Store build: a chip row, one city card at a time, venue tiles.
// Venues.tsx builds the data and hands it over; nothing here talks to the server.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import PlayingNow from "@/components/PlayingNow";

export type AppTile = {
  key: string;
  label: string;
  owner: string | null;
  figure: string;
  note?: string;
  wealth: string | null;
  best?: boolean;
  // How many players are at this casino right now (casinos only).
  playing?: number;
};

const GOLD = "#e4c04d";
const CREAM = "#f7efdb";
const MUTED = "#b7ad93";

function VenueIcon({ k }: { k: string }) {
  const p = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (k) {
    case "Slots":
      return (
        <svg {...p}>
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <path d="M9 6v12M15 6v12" />
        </svg>
      );
    case "Roulette":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M12 3.5v6M12 14.5v6M3.5 12h6M14.5 12h6" />
        </svg>
      );
    case "Factory":
      return (
        <svg {...p}>
          <path d="M10 21V9.5C10 6.5 11 4.5 12 3c1 1.5 2 3.5 2 6.5V21zM8.5 21h7" />
        </svg>
      );
    case "Racetrack":
      return (
        <svg {...p}>
          <path d="M5 21V4M5 4h13l-2.5 4L18 12H5" />
        </svg>
      );
    case "Blackjack":
      return (
        <svg {...p}>
          <rect x="6" y="3.5" width="12" height="17" rx="2.5" />
          <path d="M12 9c-2 2-3 3-3 4.2a1.6 1.6 0 0 0 3 .8 1.6 1.6 0 0 0 3-.8C15 12 14 11 12 9zM12 14v3" />
        </svg>
      );
    case "Keno":
      return (
        <svg {...p}>
          <circle cx="6" cy="6" r="1.4" />
          <circle cx="12" cy="6" r="1.4" />
          <circle cx="18" cy="6" r="1.4" />
          <circle cx="6" cy="12" r="1.4" />
          <circle cx="12" cy="12" r="1.4" />
          <circle cx="18" cy="12" r="1.4" />
          <circle cx="6" cy="18" r="1.4" />
          <circle cx="12" cy="18" r="1.4" />
          <circle cx="18" cy="18" r="1.4" />
        </svg>
      );
    case "Poker":
      return (
        <svg {...p}>
          <path d="M12 3.5l6 8.5-6 8.5-6-8.5z" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <circle cx="12" cy="5" r="1.4" />
          <circle cx="8.5" cy="11" r="1.4" />
          <circle cx="15.5" cy="11" r="1.4" />
          <circle cx="5" cy="17" r="1.4" />
          <circle cx="12" cy="17" r="1.4" />
          <circle cx="19" cy="17" r="1.4" />
        </svg>
      );
  }
}

function Crown() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
    </svg>
  );
}

export function AppCityCard({
  city,
  region,
  don,
  raided,
  raidLeft,
  tiles
}: {
  city: string;
  region: string;
  don: string | null;
  raided: boolean;
  raidLeft: string;
  tiles: AppTile[];
}) {
  const [noImg, setNoImg] = useState(false);
  const edge = raided
    ? "linear-gradient(135deg, #ff6a55, #7a1f16 45%, #e0453a)"
    : "linear-gradient(135deg, #f1d98a, #6b5a2a 42%, #b0904a)";
  return (
    <div style={{ padding: "2px 4px 2px" }}>
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: 16,
          padding: "9px 10px",
          border: "1px solid transparent",
          background: `radial-gradient(120% 95% at 0% 0%, ${raided ? "rgba(224,69,58,0.22)" : "rgba(228,192,77,0.20)"}, rgba(0,0,0,0) 58%) padding-box, linear-gradient(180deg, #2c3932, #161e1a) padding-box, ${edge} border-box`,
          boxShadow: raided ? "0 6px 16px rgba(224,69,58,0.25)" : "0 6px 16px rgba(0,0,0,0.5), 0 0 0 1px rgba(0,0,0,0.4)"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {!noImg && (
            <div
              style={{
                flex: "0 0 auto",
                width: 50,
                height: 50,
                borderRadius: 14,
                background: "radial-gradient(circle at 50% 38%, rgba(228,192,77,0.30), rgba(0,0,0,0) 72%), #151c18",
                border: "1px solid rgba(228,192,77,0.35)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08), 0 3px 8px rgba(0,0,0,0.45)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/images/cities/${city.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webp`}
                alt=""
                onError={() => setNoImg(true)}
                style={{ display: "block", height: 36, width: 36, objectFit: "contain", filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.6))" }}
              />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 7, minWidth: 0 }}>
              <span
                style={{
                  fontFamily: "Georgia, serif",
                  fontSize: 21,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  background: "linear-gradient(180deg, #fff4c8 0%, #e4c04d 100%)",
                  WebkitBackgroundClip: "text",
                                    backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  color: "transparent",
                  filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.6))"
                }}
              >
                {city}
              </span>
              <span style={{ fontSize: 9, letterSpacing: 1.3, textTransform: "uppercase", color: MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{region}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, fontSize: 11.5, minWidth: 0 }}>
              <span style={{ color: GOLD, display: "flex", flex: "0 0 auto" }}>
                <Crown />
              </span>
              <span style={{ flex: "0 0 auto", color: MUTED }}>City Don</span>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {don ? (
                  <Link href={`/profile/${encodeURIComponent(don)}`} style={{ color: CREAM, fontWeight: 700, textDecoration: "none" }}>
                    {don}
                  </Link>
                ) : (
                  <span style={{ color: "#8a8470", fontStyle: "italic" }}>Nobody yet</span>
                )}
              </span>
            </div>
          </div>
          <div
            style={{
              flex: "0 0 auto",
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "3px 9px",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              background: raided ? "rgba(224,69,58,0.18)" : "rgba(111,207,111,0.14)",
              border: raided ? "1px solid rgba(224,69,58,0.7)" : "1px solid rgba(111,207,111,0.4)",
              color: raided ? "#ffd9d2" : "#a6f09c"
            }}
          >
            {raided ? (
              <>
                <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", background: "#e0453a", boxShadow: "0 0 8px #e0453a", animation: "rrSirenRed 1.4s ease-in-out infinite" }} />
                Raid {raidLeft}
                <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", background: "#4a8fe0", boxShadow: "0 0 8px #4a8fe0", animation: "rrSirenBlue 1.4s ease-in-out infinite" }} />
              </>
            ) : (
              <>
                <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", background: "#6fcf6f", boxShadow: "0 0 8px #6fcf6f" }} />
                Calm
              </>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, marginTop: 7 }}>
        {tiles.map((t) => {
          const forSale = !t.owner;
          const sub = t.note || t.wealth;
          return (
            <div
              key={t.key}
              style={{
                position: "relative",
                minWidth: 0,
                borderRadius: 13,
                padding: "7px 9px 8px",
                border: "1px solid transparent",
                background: t.best
                  ? "linear-gradient(180deg, #213a29, #17241c) padding-box, linear-gradient(135deg, #8fe08a, #2f5a30 50%, #6fcf6f) border-box"
                  : forSale
                    ? "linear-gradient(180deg, #2a2a1f, #1a1d17) padding-box, linear-gradient(135deg, #e4c04d, #5a4d28 50%, #b0904a) border-box"
                                      : "linear-gradient(180deg, #25312b, #181f1b) padding-box, linear-gradient(135deg, #4a5a4f, #262e29 55%, #3d4a41) border-box",
                boxShadow: t.best ? "0 3px 10px rgba(111,207,111,0.18)" : "0 3px 8px rgba(0,0,0,0.4)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    flex: "0 0 auto",
                    width: 20,
                    height: 20,
                    borderRadius: 7,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#1a1608",
                    background: "linear-gradient(180deg, #f1d98a, #b0904a)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.5), 0 1px 3px rgba(0,0,0,0.45)"
                  }}
                >
                  <span style={{ display: "flex", transform: "scale(0.78)" }}>
                    <VenueIcon k={t.key} />
                  </span>
                </span>
                <span style={{ minWidth: 0, flex: 1, fontSize: 10.5, color: MUTED, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.label}</span>
                {t.playing !== undefined && <PlayingNow n={t.playing} short />}
                {t.best && (
                  <span style={{ flex: "0 0 auto", padding: "0 5px", borderRadius: 999, background: "#6fcf6f", color: "#0e2a14", fontSize: 8.5, fontWeight: 800, letterSpacing: 0.7, lineHeight: "13px" }}>TOP</span>
                )}
              </div>
              <div style={{ marginTop: 5, display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <span style={{ minWidth: 0, flex: "1 1 auto", fontSize: 13.5, fontWeight: 700, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {t.owner ? (
                    t.owner === "Rumrunners" ? (
                      <span style={{ color: CREAM }}>{t.owner}</span>
                    ) : (
                      <Link href={`/profile/${encodeURIComponent(t.owner)}`} style={{ color: CREAM, textDecoration: "none" }}>
                        {t.owner}
                      </Link>
                    )
                  ) : (
                    <span style={{ color: "#f1d98a", fontFamily: "Georgia, serif", fontStyle: "italic", fontWeight: 400 }}>For sale</span>
                  )}
                </span>
              </div>
              <div style={{ marginTop: 4, display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <span
                  style={{
                    flex: "0 0 auto",
                    boxSizing: "border-box",
                    padding: "1px 7px",
                    borderRadius: 999,
                    fontSize: 10.5,
                    fontWeight: 700,
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                    background: t.best ? "rgba(111,207,111,0.16)" : "rgba(228,192,77,0.12)",
                    border: t.best ? "1px solid rgba(111,207,111,0.45)" : "1px solid rgba(228,192,77,0.30)",
                    color: t.best ? "#a6f09c" : "#efdf9e"
                  }}
                >
                  {t.figure}
                </span>
                {sub && <span style={{ minWidth: 0, fontSize: 9.5, color: "#8f8a76", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// One city at a time. A row of city chips on top, swipe sideways (each swipe lands on exactly one city),
// or tap a chip or a dot. A little red dot on a chip means that city is being raided.
export function CityCarousel({ names, cards, jumpTo, raidCity }: { names: string[]; cards: ReactNode[]; jumpTo: string | null; raidCity: string | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const last = names.length - 1;

  useEffect(() => {
    atRef.current = at;
  }, [at]);

  // Line the row up exactly on a city, using where that city's slide really starts.
  const place = useCallback((i: number, smooth: boolean) => {
        const el = scroller.current;
    const slide = el?.children[i] as HTMLElement | undefined;
    if (!el || !slide) return;
    el.scrollTo({ left: slide.offsetLeft, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const go = useCallback(
    (i: number, smooth = true) => place(Math.max(0, Math.min(last, i)), smooth),
    [place, last]
  );

  // Open on the city you were last looking at.
  useEffect(() => {
    try {
      const saved = Number(sessionStorage.getItem("rr-city-at"));
      if (saved > 0 && saved <= last) {
        setAt(saved);
        atRef.current = saved;
        place(saved, false);
      }
    } catch {}
  }, [place, last]);

  // If the screen changes size (turning the phone, the keyboard), stay lined up on the same city.
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place(atRef.current, false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [place]);

  // A police raid starts somewhere: take the player straight to that city, once.
  // (The list of names is rebuilt on every render, so it must not be a trigger, or the row snaps back every second.)
  const namesRef = useRef(names);
  namesRef.current = names;
  const jumped = useRef<string | null>(null);
  useEffect(() => {
    if (!jumpTo) {
      jumped.current = null;
      return;
    }
    if (jumped.current === jumpTo) return;
    const i = namesRef.current.indexOf(jumpTo);
    if (i >= 0) {
      jumped.current = jumpTo;
      go(i);
    }
  }, [jumpTo, go]);

  // Keep the chosen chip in the middle of the chip row.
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
        sessionStorage.setItem("rr-city-at", String(i));
      } catch {}
    }
  }

  return (
    <div style={{ marginTop: 6 }}>
      <div ref={chips} className="rr-city-scroll" style={{ position: "relative", display: "flex", gap: 7, overflowX: "auto", scrollbarWidth: "none", padding: "2px 3px 6px" }}>
        {names.map((n, i) => {
          const on = i === at;
          return (
            <button
              key={n}
              type="button"
              onClick={() => go(i)}
              style={{
                flex: "0 0 auto",
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 13px",
                borderRadius: 999,
                border: on ? "1px solid #fff0b0" : "1px solid rgba(228,192,77,0.22)",
                background: on ? "linear-gradient(180deg, #f6dc7e, #c9a43a)" : "linear-gradient(180deg, #232d28, #19211d)",
                boxShadow: on ? "0 4px 12px rgba(228,192,77,0.35), inset 0 1px 0 rgba(255,255,255,0.5)" : "0 2px 6px rgba(0,0,0,0.35)",
                color: on ? "#1a1608" : MUTED,
                fontSize: 12,
                fontWeight: on ? 800 : 500,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
                transition: "background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease"
              }}
            >
              {n}
              {raidCity === n && <span aria-label="Police raid" style={{ width: 7, height: 7, borderRadius: "50%", background: "#e0453a", boxShadow: "0 0 7px #e0453a" }} />}
            </button>
          );
        })}
      </div>
      <div
        ref={scroller}
        onScroll={onScroll}
        className="rr-city-scroll"
        style={{
          position: "relative",
          display: "flex",
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          overscrollBehaviorX: "contain",
          scrollbarWidth: "none",
          WebkitOverflowScrolling: "touch"
        }}
      >
        {cards.map((card, i) => (
          <div
            key={names[i]}
            aria-hidden={i !== at}
            style={{
              flex: "0 0 100%",
              width: "100%",
              minWidth: 0,
              scrollSnapAlign: "start",
              scrollSnapStop: "always",
              boxSizing: "border-box",
              opacity: i === at ? 1 : 0.45,
              transition: "opacity 0.25s ease"
            }}
          >
            {card}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", marginTop: 0, paddingBottom: 0 }}>
        {names.map((n, i) => (
          <button
            key={n}
            type="button"
            aria-label={`Go to ${n}`}
            onClick={() => go(i)}
            style={{ padding: "5px 4px", border: 0, background: "transparent", cursor: "pointer", WebkitTapHighlightColor: "transparent" }}
          >
            <span
              style={{
                display: "block",
                height: 6,
                width: i === at ? 20 : 6,
                borderRadius: 3,
                background: i === at ? "linear-gradient(90deg, #f6dc7e, #c9a43a)" : "#4a4f49",
                boxShadow: i === at ? "0 0 8px rgba(228,192,77,0.55)" : "none",
                transition: "width 0.25s ease, background 0.25s ease"
              }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
