"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { casinoDef, isHouseOnly, type CasinoView, type VenueData } from "@/lib/venues";
import { useCasinoHere } from "@/lib/useCasinoHere";

// App only. The Casino front door: one picture card per game, showing what the casino in the city you are in is doing.
// Pictures: public/images/casino/casino-<name>.webp. Until they are uploaded each card shows a glowing icon instead.

type Kind = "city" | "house" | "always";
type Tile = { item: string; name: string; sub: string; pic: string; key?: string; kind: Kind; colour: string; icon: ReactNode };

const ICON: Record<string, ReactNode> = {
  blackjack: (
    <>
      <rect x="5" y="3" width="10" height="14" rx="1.5" transform="rotate(-10 10 10)" />
      <rect x="9" y="7" width="10" height="14" rx="1.5" transform="rotate(8 14 14)" />
    </>
  ),
  roulette: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3v5.8M12 15.2V21M3 12h5.8M15.2 12H21M5.6 5.6l4.1 4.1M14.3 14.3l4.1 4.1M18.4 5.6l-4.1 4.1M9.7 14.3l-4.1 4.1" />
    </>
  ),
  slots: (
    <>
      <rect x="3" y="5" width="15" height="14" rx="2" />
      <path d="M8 5v14M13 5v14M18 9h3v5h-3M3 10h15" />
    </>
  ),
  poker: <path d="M12 3c3 3.5 7 5.5 7 9a4.2 4.2 0 0 1-7 3 4.2 4.2 0 0 1-7-3c0-3.5 4-5.5 7-9zM12 15v6M9 21h6" />,
  jacks: (
    <>
      <rect x="4" y="3" width="12" height="16" rx="2" />
      <path d="M8 8h4M8 12h4M16 8l4 1-3 11-4-1" />
    </>
  ),
  keno: (
    <>
      <circle cx="7" cy="7" r="3.2" />
      <circle cx="17" cy="7" r="3.2" />
      <circle cx="7" cy="17" r="3.2" />
      <circle cx="17" cy="17" r="3.2" />
    </>
  ),
  racetrack: <path d="M3 17c3-1 4-5 8-6l4-5 3 3-3 2 3 4M3 20h18" />,
  plinko: (
    <>
      <circle cx="12" cy="4" r="1.6" />
      <circle cx="8" cy="10" r="1" />
      <circle cx="16" cy="10" r="1" />
      <circle cx="4" cy="16" r="1" />
      <circle cx="12" cy="16" r="1" />
      <circle cx="20" cy="16" r="1" />
      <path d="M3 21h18" />
    </>
  ),
  sportsbook: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7l4 3-1.5 5h-5L8 10zM12 3v4M16 10l4-1M14.5 15l2.5 4M9.5 15L7 19M8 10L4 9" />
    </>
  )
};

const TILES: Tile[] = [
  { item: "Blackjack", name: "Blackjack", sub: "", pic: "blackjack", key: "Blackjack", kind: "city", colour: "#1f6b3a", icon: ICON.blackjack },
  { item: "Roulette", name: "Roulette", sub: "", pic: "roulette", key: "Roulette", kind: "city", colour: "#8a1f2a", icon: ICON.roulette },
  { item: "Slot Machines", name: "Slot Machines", sub: "", pic: "slots", key: "Slots", kind: "city", colour: "#a8761a", icon: ICON.slots },
  { item: "Poker Rooms", name: "Poker Rooms", sub: "Private tables", pic: "poker", kind: "always", colour: "#2a3f8a", icon: ICON.poker },
  { item: "Jacks or Better", name: "Jacks or Better", sub: "", pic: "jacks", key: "Poker", kind: "city", colour: "#5a2a7a", icon: ICON.jacks },
  { item: "Keno", name: "Keno", sub: "", pic: "keno", key: "Keno", kind: "city", colour: "#7a4a1a", icon: ICON.keno },
  { item: "Racetrack", name: "Racetrack", sub: "", pic: "racetrack", key: "Racetrack", kind: "city", colour: "#2a6a6a", icon: ICON.racetrack },
  { item: "Plinko", name: "Plinko", sub: "Run by the house", pic: "plinko", key: "Plinko", kind: "house", colour: "#8a2a5a", icon: ICON.plinko },
  { item: "Sportsbook", name: "Sportsbook", sub: "Always open", pic: "sportsbook", kind: "always", colour: "#3a6a2a", icon: ICON.sportsbook }
];

type Look = { chip: string; bg: string; fg: string; sub: string; shut: boolean; sale?: CasinoView };
// Live numbers for the cards: who is playing in each casino here, the poker rooms, and the football on offer.
type Extra = { here: Record<string, number>; poker: { tables: number; seated: number } | null; sports: number | null };

// What one card says, from the casino in the player's current city.
function lookOf(t: Tile, casinos: CasinoView[], city: string, now: number, x: Extra): Look {
  const green = { bg: "#1d3a2a", fg: "#7fe08f" };
  const red = { bg: "#3a1a1a", fg: "#f09a8c" };
  const gold = { bg: "#3a2a10", fg: "#ffe08a" };
  const playing = t.key ? x.here[`${city}|${t.key}`] ?? 0 : 0;
  const crowd = playing > 0 ? `${playing} playing` : "";
  if (t.kind === "house") return { chip: "HOUSE", ...green, sub: crowd || t.sub, shut: false };
  if (t.kind === "always") {
    let sub = t.sub;
    if (t.item === "Poker Rooms" && x.poker) {
      const { tables, seated } = x.poker;
      sub = tables === 0 ? "No tables open" : seated > 0 ? `${tables} open · ${seated} seated` : `${tables} table${tables === 1 ? "" : "s"} open`;
    }
    if (t.item === "Sportsbook" && x.sports !== null) sub = x.sports === 0 ? "No matches open" : `${x.sports} match${x.sports === 1 ? "" : "es"} open`;
    return { chip: "OPEN", ...green, sub, shut: false };
  }
  const c = casinos.find((x) => x.city === city && x.game === t.key);
  if (!c || (!c.ownerId && !isHouseOnly(c.game))) return { chip: "SHUT", ...red, sub: c ? `Buy it · £${c.price.toLocaleString("en-GB")}` : "Not available", shut: true, sale: c };
  if (c.inEscrow) return { chip: "SHUT", ...red, sub: "In escrow", shut: true };
  if (c.openAt && new Date(c.openAt).getTime() > now) return { chip: "SOON", ...gold, sub: "Opening soon", shut: true };
  if (c.isMine) return { chip: "YOURS", ...gold, sub: crowd || "Your casino", shut: false };
  return { chip: "OWNED", ...gold, sub: crowd || `Run by ${c.ownerName ?? "someone"}`, shut: false };
}

const sheetWrap: CSSProperties = { position: "fixed", inset: 0, zIndex: 900, background: "rgba(0, 0, 0, 0.7)", display: "flex", alignItems: "flex-end", justifyContent: "center" };
const sheetBox: CSSProperties = { width: "100%", maxWidth: 560, background: "#101a14", border: "1px solid #b0904a", borderBottom: 0, borderRadius: "22px 22px 0 0", padding: "14px 16px 20px", fontFamily: "Georgia, serif", color: "#f1e8d3" };
const goldBtn: CSSProperties = { border: 0, cursor: "pointer", background: "linear-gradient(#e6c56f, #a98a3f)", color: "#1a1408", borderRadius: 18, fontFamily: "Georgia, serif", fontWeight: 700, fontSize: 14, padding: "11px 0", flex: 1 };
const ghostBtn: CSSProperties = { border: "1px solid #3f5044", cursor: "pointer", background: "transparent", color: "#c9bfa6", borderRadius: 18, fontFamily: "Georgia, serif", fontSize: 14, padding: "11px 0", flex: 1 };

// The card picture. While it loads, the card is plain dark, so the stand-in icon never shows through. The icon only appears
// if the picture is missing.
function TilePic({ t, shut }: { t: Tile; shut: boolean }) {
  const [state, setState] = useState<"loading" | "ok" | "fail">("loading");
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (el && el.complete) setState(el.naturalWidth > 0 ? "ok" : "fail");
  }, []);
  return (
    <span
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        justifyContent: "center",
        paddingTop: "18%",
        background: state === "fail" ? `radial-gradient(circle at 50% 38%, ${t.colour} 0%, ${t.colour} 28%, #0c120e 85%)` : "#10160f",
        filter: shut ? "grayscale(0.85) brightness(0.6)" : undefined
      }}
    >
      {state === "fail" && (
        <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#ffe9a8" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 10px rgba(255, 224, 138, 0.5))" }} aria-hidden="true">
          {t.icon}
        </svg>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={img}
        src={`/images/casino/casino-${t.pic}.webp`}
        alt=""
        onLoad={() => setState("ok")}
        onError={() => setState("fail")}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: state === "ok" ? 1 : 0, transition: "opacity .2s ease-out" }}
      />
    </span>
  );
}
export default function CasinoLobby<C extends { city: string; game: string; profit: number }>({
  onGo,
  onBack,
  onCash,
  mine,
  onManage
}: {
  onGo: (item: string) => void;
  onBack: () => void;
  onCash?: (money: number) => void;
  mine: C[];
  onManage: (c: C) => void;
}) {
  const [data, setData] = useState<VenueData | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [buying, setBuying] = useState<{ tile: Tile; casino: CasinoView } | null>(null);
  const [manage, setManage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const here = useCasinoHere();
  const [poker, setPoker] = useState<{ tables: number; seated: number } | null>(null);
  const [sports, setSports] = useState<number | null>(null);

  // How many poker tables are open and how many football matches can be bet on. Refreshed every 30 seconds.
  useEffect(() => {
    let stop = false;
    const pull = async () => {
      if (document.visibilityState !== "visible") return;
      const get = (url: string) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const [p, s] = await Promise.all([get("/api/poker"), get("/api/sportsbook")]);
      if (stop) return;
      if (p && Array.isArray(p.rooms)) {
        setPoker({ tables: p.rooms.length, seated: p.rooms.reduce((n: number, r: { seated?: number }) => n + (r.seated ?? 0), 0) });
      }
      if (s && Array.isArray(s.matches) && s.configured !== false) setSports(s.matches.filter((m: { open?: boolean }) => m.open).length);
    };
    pull();
    const id = window.setInterval(pull, 30000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/venues", { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as VenueData;
      setData(d);
      if (onCash && typeof d.me?.money === "number") onCash(d.me.money);
    } catch {
      /* keep what is on screen */
    }
  }, [onCash]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, [load]);

  async function buy() {
    if (!buying || busy) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/venues/casino", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "buy", city: buying.casino.city, game: buying.casino.game })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg(String(j.error ?? "That did not work."));
        return;
      }
      const go = buying.tile.item;
      setBuying(null);
      await load();
      onGo(go);
    } catch {
      setMsg("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const city = data?.currentCity ?? "";
  const slug = city.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const cash = data?.me?.money;
  const cashShort = cash === undefined ? "" : cash >= 1e9 ? `£${(cash / 1e9).toFixed(1)}bn` : cash >= 1e6 ? `£${(cash / 1e6).toFixed(1)}m` : `£${cash.toLocaleString("en-GB")}`;

  return (
    <div className="rr-mn-grow" style={{ display: "flex", flexDirection: "column", gap: 8, minHeight: 0, fontFamily: "Georgia, serif" }}>
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          flexShrink: 0,
          borderRadius: 24,
          height: 104,
          border: "1px solid #b0904a",
          boxShadow: "0 6px 20px rgba(0, 0, 0, 0.6)",
          background: `linear-gradient(180deg, rgba(10, 14, 12, 0.35), rgba(10, 14, 12, 0.7)), ${slug ? `url(/images/cities/${slug}.webp) center / cover, ` : ""}linear-gradient(180deg, #1a2a3a, #3a2418)`
        }}
      >
        <div style={{ position: "absolute", inset: 0, padding: "10px 14px", background: "linear-gradient(90deg, rgba(0, 0, 0, 0.75) 0%, rgba(0, 0, 0, 0.3) 70%, transparent)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ fontSize: 22, letterSpacing: 6, color: "#ffe9a8", textShadow: "0 0 16px rgba(228, 185, 63, 0.55)" }}>CASINO</div>
            <button type="button" onClick={onBack} style={{ background: "rgba(11, 17, 14, 0.8)", border: "1px solid #8a7438", borderRadius: 12, color: "#e4c76f", fontFamily: "Georgia, serif", fontSize: 11, padding: "3px 10px", cursor: "pointer" }}>
              ‹ Menu
            </button>
          </div>
          <div style={{ fontSize: 12, color: "#d9cfae", marginTop: 1 }}>
            You are in <b style={{ fontWeight: 400, color: "#ffe08a" }}>{city || "…"}</b>
          </div>
          <div style={{ display: "flex", gap: 7, marginTop: 8 }}>
            {cashShort && <span style={{ background: "rgba(11, 17, 14, 0.8)", border: "1px solid #8a7438", borderRadius: 14, padding: "3px 10px", fontSize: 12, color: "#ffe08a" }}>{cashShort} to play with</span>}
            <button type="button" onClick={() => onGo("Travel")} style={{ background: "rgba(11, 17, 14, 0.8)", border: "1px solid #8a7438", borderRadius: 14, padding: "3px 10px", fontSize: 12, color: "#ffe08a", fontFamily: "Georgia, serif", cursor: "pointer" }}>
              Change city ›
            </button>
          </div>
        </div>
      </div>
            <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gridTemplateRows: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        {TILES.map((t) => {
          const look = data ? lookOf(t, data.casinos, city, now, { here, poker, sports }) : { chip: "", bg: "", fg: "", sub: "", shut: false };
          return (
            <button
              key={t.item}
              type="button"
              onClick={() => (look.sale ? (setMsg(""), setBuying({ tile: t, casino: look.sale })) : onGo(t.item))}
              style={{
                position: "relative",
                overflow: "hidden",
                minHeight: 0,
                padding: 0,
                borderRadius: 18,
                cursor: "pointer",
                color: "#fff3cf",
                fontFamily: "Georgia, serif",
                border: look.shut ? "1px dashed #6b5d3a" : "1px solid #6b5d3a",
                boxShadow: "0 3px 10px rgba(0, 0, 0, 0.6)",
                background: "#10160f"
              }}
            >
              <TilePic t={t} shut={look.shut} />
              {look.chip && (
                <span style={{ position: "absolute", top: 6, right: 6, fontSize: 8, letterSpacing: 1, fontWeight: 700, borderRadius: 9, padding: "2px 7px", background: look.bg, color: look.fg, border: "1px solid rgba(0, 0, 0, 0.4)" }}>{look.chip}</span>
              )}
              <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "22px 3px 6px", textAlign: "center", background: "linear-gradient(to top, rgba(6, 10, 8, 0.95) 0%, rgba(6, 10, 8, 0.75) 55%, transparent)" }}>
                <span style={{ display: "block", fontSize: 13, lineHeight: 1.1, textShadow: "0 1px 2px #000" }}>{t.name}</span>
                <span style={{ display: "block", fontSize: 10, color: "#c9bfa6", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{look.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      {mine.length > 0 && (
        <div style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(9, 14, 11, 0.95)", border: "1px solid #b0904a", borderRadius: 24, padding: "6px 6px 6px 16px", boxShadow: "0 6px 20px rgba(0, 0, 0, 0.8)" }}>
          <div>
            <div style={{ fontSize: 11, color: "#a8a08a" }}>Your casinos</div>
            <div style={{ fontSize: 14, color: "#f7efdb" }}>{mine.length === 1 ? "1 venue" : `${mine.length} venues`}</div>
          </div>
          <button type="button" onClick={() => setManage(true)} style={{ ...goldBtn, flex: "none", padding: "9px 22px" }}>
            Manage
          </button>
        </div>
      )}

      {buying && (
        <div onClick={() => setBuying(null)} style={sheetWrap}>
          <div onClick={(e) => e.stopPropagation()} style={sheetBox}>
            <div style={{ fontSize: 18, letterSpacing: 2, color: "#ffe08a" }}>{buying.tile.name.toUpperCase()}</div>
            <p style={{ fontSize: 13, color: "#d2c8aa", lineHeight: 1.45, margin: "6px 0 10px" }}>
              Nobody runs the {buying.casino.city} {buying.casino.label} casino, so it is shut. Buy it to open it, collect the house edge and set the max bet. It opens for play after a short stocking time.
            </p>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#0b110e", border: "1px solid #3f5044", borderRadius: 15, padding: "9px 14px", fontSize: 13, color: "#a8a08a", marginBottom: 10 }}>
              <span>Price</span>
              <span style={{ fontSize: 20, color: "#ffe08a" }}>£{buying.casino.price.toLocaleString("en-GB")}</span>
            </div>
            {msg && <p style={{ color: "#f09a8c", fontSize: 12, margin: "0 0 8px" }}>{msg}</p>}
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => setBuying(null)} style={ghostBtn}>
                Not now
              </button>
              <button type="button" disabled={busy} onClick={buy} style={{ ...goldBtn, opacity: busy ? 0.6 : 1 }}>
                Buy casino
              </button>
            </div>
          </div>
        </div>
      )}

      {manage && (
        <div onClick={() => setManage(false)} style={sheetWrap}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...sheetBox, maxHeight: "70vh", display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 18, letterSpacing: 2, color: "#ffe08a", marginBottom: 8 }}>YOUR CASINOS</div>
            <div style={{ overflowY: "auto", WebkitOverflowScrolling: "touch", display: "grid", gap: 6 }}>
              {mine.map((c) => (
                <button
                  key={`${c.city}-${c.game}`}
                  type="button"
                  onClick={() => {
                    setManage(false);
                    onManage(c);
                  }}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "linear-gradient(160deg, #233428, #111c16)", border: "1px solid #3f5044", borderRadius: 16, padding: "10px 14px", color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 14, cursor: "pointer" }}
                >
                  <span>
                    {c.city} {casinoDef(c.game).label}
                  </span>
                  <span style={{ color: c.profit >= 0 ? "#7fe08f" : "#f09a8c" }}>
                    {c.profit >= 0 ? "+" : "−"}£{Math.abs(c.profit).toLocaleString("en-GB")}
                  </span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setManage(false)} style={{ ...ghostBtn, flex: "none", marginTop: 10 }}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
