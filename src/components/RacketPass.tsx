"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { UNLOCKS, type UnlockKey } from "@/lib/racketpass";
import Trailer from "@/components/Trailer";

// The Racket Pass page: the season's 50 tiers on one sliding track (Free on top, Gold underneath), the Stars bar,
// the daily and weekly contracts, and the Gold Pass offer. The rules and rewards are in lib/racketpass.ts.

type Card = { kind: string; label: string; key: string | null; amount: number; permanent: boolean; detail: string | null };
type Contract = { key: string; kind: string; target: number; stars: number; text: string; have: number; claimed: boolean };
type Plan = { label: string; price: string; pence: number; gold: number; skip: number };
type PassData = {
  season: number;
  stars: number;
  tier: number;
  skip: number;
  starsPerTier: number;
  tiers: number;
  gold: boolean;
  myGold: number;
  streak: number;
  todayPlay: number;
  playCap: number;
  playRules: { label: string; stars: number }[];
  daily: Contract[];
  weekly: Contract[];
  claimedFree: number[];
  claimedGold: number[];
  unlocks: string[];
  prices: { pass: Plan; passplus: Plan };
  skipGold: number;
  freeGold?: boolean;
  canPayCard: boolean;
  rewards: { tier: number; free: Card[]; gold: Card[] }[];
};

const GOLD = "#e4c04d";
const GOLD_SOFT = "#d6b46a";
const INK = "#0d1310";
const COL = 96; // width of one tier on the track
const MILE = 124; // width of a milestone tier (every 10th, and the first)
const isMile = (t: number) => t === 1 || t % 10 === 0;

// ---------- Pictures ----------
function CardArt({ c, size = 46 }: { c: Card; size?: number }) {
  const [bad, setBad] = useState(false);
  let src: string | null = null;
  let emoji = "🎁";
  if (c.kind === "cash") src = "/icons/cash-256.webp";
  else if (c.kind === "gold") src = "/icons/gold-256.webp";
  else if (c.kind === "bullets") src = "/icons/bullets-256.webp";
  else if (c.kind === "item" && c.key) src = `/images/items/supplies/${c.key}.webp`;
  else if (c.kind === "unlock" && c.key) {
    const u = UNLOCKS[c.key as UnlockKey];
    if (u?.car) src = `/images/cars/${u.car}.webp`;
    else if (c.key === "armour") src = "/images/items/protection/armoured-limousine.webp";
    else if (c.key === "safehouse") src = "/images/racketpass/safehouse.webp";
    else if (c.key === "safehouse_half") src = "/images/racketpass/key.webp";
    else if (c.key.startsWith("title")) src = "/images/racketpass/seal.webp";
    emoji = c.key === "safehouse" ? "🏠" : c.key === "safehouse_half" ? "🔑" : c.key === "glow" ? "✨" : c.key.startsWith("title") ? "🎩" : "🎁";
  }
  if (c.kind === "item") emoji = c.key === "lootbox" ? "📦" : c.key === "coffee" ? "☕" : c.key === "beer" ? "🍺" : c.key === "ticket" ? "🎫" : c.key === "joint" ? "🌿" : "🎁";
  const car = c.kind === "unlock" && Boolean(UNLOCKS[c.key as UnlockKey]?.car);
  if (src && !bad) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        onError={() => setBad(true)}
        draggable={false}
        style={{ width: car ? size * 1.7 : size, height: size, objectFit: "contain", display: "block", filter: "drop-shadow(0 3px 4px rgba(0,0,0,0.6))" }}
      />
    );
  }
  return <span style={{ fontSize: size * 0.72, lineHeight: `${size}px`, filter: "drop-shadow(0 3px 4px rgba(0,0,0,0.6))" }}>{emoji}</span>;
}

// ---------- Small pieces ----------
function Bar({ value, max, height = 12, shine = true }: { value: number; max: number; height?: number; shine?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div style={{ position: "relative", height, borderRadius: height, background: "#050806", border: "1px solid #3d3320", overflow: "hidden", boxShadow: "inset 0 2px 4px rgba(0,0,0,0.8)" }}>
      <div
        style={{
          width: `${pct}%`,
          height: "100%",
          borderRadius: height,
          background: "linear-gradient(180deg, #ffe9a0 0%, #e4c04d 45%, #a8822f 100%)",
          boxShadow: "0 0 10px rgba(228, 192, 77, 0.65)",
          transition: "width 900ms cubic-bezier(.2,.9,.3,1)",
          position: "relative",
          overflow: "hidden"
        }}
      >
        {shine && <div className="rp-shine" />}
      </div>
    </div>
  );
}

const section: CSSProperties = {
  margin: "12px 0 0",
  border: "1px solid #4a3f26",
  borderRadius: 12,
  background: "linear-gradient(180deg, #18201b, #0f1512)",
  overflow: "hidden"
};
const sectionHead: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "8px 12px",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #2a2414, #17140b)",
  borderBottom: "1px solid #4a3f26",
  letterSpacing: 0.5
};
const pillButton = (on = true): CSSProperties => ({
  padding: "6px 14px",
  border: `2px solid ${on ? "#ffe39a" : "#6b5d3a"}`,
  borderRadius: 999,
  background: on ? "linear-gradient(180deg, #f5d57a, #c99a32 60%, #a8822f)" : "#2a2a24",
  color: on ? "#2a1d05" : "#8f8873",
  fontFamily: "inherit",
  fontSize: 13,
  fontWeight: 800,
  cursor: on ? "pointer" : "default",
  boxShadow: on ? "0 3px 10px rgba(228,192,77,0.35), inset 0 1px 0 rgba(255,255,255,0.5)" : "none",
  whiteSpace: "nowrap"
});

function untilMidnight(now: number): string {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "numeric", hour12: false });
  const [h, m] = f.format(new Date(now)).split(":").map(Number);
  const left = 24 * 60 - (h * 60 + m);
  return `${Math.floor(left / 60)}h ${String(left % 60).padStart(2, "0")}m`;
}

// ---------- The claim reveal ----------
function Reveal({ cards, big, onClose }: { cards: Card[]; big: boolean; onClose: () => void }) {
  const shown = cards.slice(0, 12);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rewards claimed"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(3,5,4,0.88)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div className="rp-rays" aria-hidden="true" />
      <div style={{ position: "relative", width: "100%", maxWidth: 380, textAlign: "center" }}>
        <div className="rp-title-pop" style={{ fontFamily: "Georgia, serif", fontSize: big ? 30 : 24, fontWeight: 700, color: GOLD, textShadow: "0 0 18px rgba(228,192,77,0.7), 0 2px 0 #000" }}>
          {big ? "BIG PAYDAY!" : "REWARDS CLAIMED"}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 18 }}>
          {shown.map((c, i) => (
            <div
              key={i}
              className="rp-pop"
              style={{
                animationDelay: `${150 + i * 110}ms`,
                width: 100,
                padding: "10px 6px 8px",
                borderRadius: 12,
                border: `2px solid ${c.permanent ? "#ffe39a" : "#8a7038"}`,
                background: c.permanent ? "radial-gradient(circle at 50% 30%, #4a3a12, #17120a)" : "linear-gradient(180deg, #24302a, #121a15)",
                boxShadow: c.permanent ? "0 0 22px rgba(255,210,90,0.55)" : "0 6px 14px rgba(0,0,0,0.6)"
              }}
            >
              <div style={{ height: 52, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <CardArt c={c} size={48} />
              </div>
              <div style={{ marginTop: 6, fontSize: 12, fontWeight: 800, color: "#f7efdb", lineHeight: 1.15 }}>{c.label}</div>
              {c.permanent && <div style={{ marginTop: 3, fontSize: 9, color: "#ffdd7a", letterSpacing: 0.5 }}>🔁 KEPT FOREVER</div>}
            </div>
          ))}
        </div>
        {cards.length > shown.length && <div style={{ marginTop: 10, color: "#cfc6ad", fontSize: 12 }}>…and {cards.length - shown.length} more</div>}
        <div style={{ marginTop: 18, fontSize: 12, color: "#9a937d" }}>Tap anywhere to carry on</div>
      </div>
    </div>
  );
}

// ---------- One reward card on the track ----------
function TierCard({
  cards,
  state,
  gold,
  mile,
  onClaim
}: {
  cards: Card[];
  state: "claimed" | "ready" | "locked" | "future";
  gold: boolean;
  mile: boolean;
  onClaim: () => void;
}) {
  const c = cards[0];
  const perm = cards.some((x) => x.permanent);
  const w = (mile ? MILE : COL) - 10;
  const border = state === "ready" ? "#ffe39a" : perm ? "#c99a32" : gold ? "#7a6330" : "#3f4a42";
  return (
    <button
      type="button"
      onClick={state === "ready" ? onClaim : undefined}
      aria-label={`${cards.map((x) => x.label).join(", ")}${state === "ready" ? ", claim" : state === "claimed" ? ", claimed" : ""}`}
      className={state === "ready" ? "rp-ready" : undefined}
      style={{
        position: "relative",
        width: w,
        height: mile ? 118 : 104,
        padding: "6px 4px 5px",
        border: `2px solid ${border}`,
        borderRadius: 12,
        background: gold
          ? perm
            ? "radial-gradient(circle at 50% 28%, #4d3b10 0%, #221909 70%)"
            : "linear-gradient(180deg, #2e2713, #17130a)"
          : "linear-gradient(180deg, #223029, #111915)",
        color: "#f7efdb",
        fontFamily: "inherit",
        cursor: state === "ready" ? "pointer" : "default",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        boxShadow: state === "ready" ? "0 0 16px rgba(255,214,100,0.7)" : perm && gold ? "0 0 12px rgba(201,154,50,0.35)" : "0 4px 8px rgba(0,0,0,0.5)",
        opacity: state === "future" ? 0.62 : 1,
        overflow: "hidden"
      }}
    >
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 0 }}>
        <CardArt c={c} size={mile ? 50 : 40} />
      </div>
      <div style={{ fontSize: 11, fontWeight: 800, lineHeight: 1.1, textAlign: "center", width: "100%", overflow: "hidden", textOverflow: "ellipsis" }}>
        {c.label}
        {cards.length > 1 && <span style={{ color: GOLD }}> +{cards.length - 1}</span>}
      </div>
      {perm && <div style={{ fontSize: 8.5, color: "#ffdd7a", letterSpacing: 0.4, marginTop: 1 }}>🔁 KEPT FOREVER</div>}
      {state === "ready" && (
        <div style={{ position: "absolute", top: 4, right: 4, fontSize: 8.5, fontWeight: 900, color: "#2a1d05", background: "#ffe39a", borderRadius: 6, padding: "1px 4px" }}>CLAIM</div>
      )}
      {state === "claimed" && (
        <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: 26, color: "#8fdf9a", textShadow: "0 0 8px #000" }}>✓</span>
        </div>
      )}
      {state === "locked" && (
        <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "flex-start", justifyContent: "flex-end", padding: 5 }}>
          <span style={{ fontSize: 14 }}>🔒</span>
        </div>
      )}
    </button>
  );
}

// ---------- A contract row ----------
function ContractRow({ k, busy, onHandIn }: { k: Contract; busy: boolean; onHandIn: () => void }) {
  const done = k.have >= k.target;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderTop: "1px solid #243028" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, color: k.claimed ? "#8f8873" : "#f1e8d3" }}>
          <span style={{ textDecoration: k.claimed ? "line-through" : "none" }}>{k.text}</span>
          <span style={{ color: GOLD, fontWeight: 800, whiteSpace: "nowrap" }}>+{k.stars.toLocaleString("en-GB")} ⭐</span>
        </div>
        <div style={{ marginTop: 5, display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1 }}>
            <Bar value={k.have} max={k.target} height={7} shine={false} />
          </div>
          <span style={{ fontSize: 11, color: "#b7ad93", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            {k.have.toLocaleString("en-GB")} / {k.target.toLocaleString("en-GB")}
          </span>
        </div>
      </div>
      {k.claimed ? (
        <span style={{ color: "#8fdf9a", fontSize: 18, width: 62, textAlign: "center" }}>✓</span>
      ) : (
        <button type="button" disabled={!done || busy} onClick={onHandIn} className={done ? "rp-ready" : undefined} style={{ ...pillButton(done), padding: "5px 10px", fontSize: 12, width: 62 }}>
          {done ? "Collect" : "…"}
        </button>
      )}
    </div>
  );
}

// ---------- The page ----------
export default function RacketPass() {
  const [data, setData] = useState<PassData | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState<{ cards: Card[]; big: boolean } | null>(null);
  const [agree, setAgree] = useState(false);
  // Skipping a tier: the first tap arms the button, the second pays. (No pop-up box: Safari can be set to block them.)
  const [skipArm, setSkipArm] = useState(false);
  const [skipMsg, setSkipMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!skipArm) return;
    const t = window.setTimeout(() => setSkipArm(false), 4000);
    return () => window.clearTimeout(t);
  }, [skipArm]);
  const [now, setNow] = useState(() => Date.now());
  const trackRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
    const load = useCallback(async () => {
    try {
      const r = await fetch("/api/racketpass", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "The Racket Pass could not be loaded.");
      setData(d);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The Racket Pass could not be loaded.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    // Back from Stripe: the webhook may take a moment, so look again a few times.
    const q = new URLSearchParams(window.location.search);
    let tries: number[] = [];
    if (q.get("paid") === "1") {
      setNote("Payment received. Your Gold track is being unlocked…");
      tries = [2000, 5000, 10000, 20000].map((ms) => window.setTimeout(load, ms));
    } else if (q.get("cancelled") === "1") {
      setNote("Payment cancelled. Nothing was taken.");
    }
    return () => {
      window.clearInterval(t);
      tries.forEach((x) => window.clearTimeout(x));
    };
  }, [load]);

  // Slide the track to the tier you're on, the first time it shows.
  useEffect(() => {
    if (!data || scrolled.current || !trackRef.current) return;
    scrolled.current = true;
    let x = 0;
    for (let t = 1; t < Math.max(1, data.tier); t++) x += isMile(t) ? MILE : COL;
    trackRef.current.scrollTo({ left: Math.max(0, x - 60), behavior: "smooth" });
  }, [data]);

  const ready = useMemo(() => {
    if (!data) return 0;
    let n = 0;
    for (let t = 1; t <= data.tier; t++) {
      if (!data.claimedFree.includes(t)) n++;
      if (data.gold && !data.claimedGold.includes(t)) n++;
    }
    return n;
  }, [data]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const r = await fetch("/api/racketpass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "That didn't work.");
        return null;
      }
      await load();
      return d as { message?: string; cards?: Card[] };
    } catch {
      setError("Unable to connect. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function claim(tier: number | null, track: "free" | "gold") {
    const d = await post(tier === null ? { action: "claimall" } : { action: "claim", tier, track });
    if (d?.cards?.length) setReveal({ cards: d.cards, big: d.cards.some((c) => c.permanent) || d.cards.length > 4 });
  }

  async function buyCard(plan: "pass" | "passplus") {
    if (!agree) {
      setError("Tick the box to agree to the Purchase Terms first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/racketpass/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan, agree: true }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) {
        setError(d.error || "The payment page could not be opened.");
        return;
      }
      window.location.href = d.url;
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div style={{ maxWidth: 560, margin: "0 auto", padding: 16, textAlign: "center", color: error ? "#f09a8c" : "#b7ad93" }}>
        {error || "Opening the books…"}
      </div>
    );
  }

  const intoTier = data.tier >= data.tiers ? data.starsPerTier : data.stars % data.starsPerTier;
  const toNext = data.starsPerTier - intoTier;
  const trackWidth = data.rewards.reduce((n, r) => n + (isMile(r.tier) ? MILE : COL), 0);
  // The rail fills to the node of the tier you're on, then part of the way to the next one.
  const centre = (t: number) => {
    let x = 0;
    for (let i = 1; i < t; i++) x += isMile(i) ? MILE : COL;
    return x + (isMile(t) ? MILE : COL) / 2;
  };
  const railFill =
    data.tier >= data.tiers
      ? trackWidth
      : (data.tier === 0 ? 0 : centre(data.tier)) + (centre(data.tier + 1) - (data.tier === 0 ? 0 : centre(data.tier))) * (intoTier / data.starsPerTier);

  return (
    <div className="rp" style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, color: "#f1e8d3", fontSize: 13 }}>
      <style>{CSS}</style>

      {/* ---------- HERO ---------- */}
      <div
        style={{
          position: "relative",
          borderRadius: 16,
          overflow: "hidden",
          border: "1px solid #7a6330",
          background: "radial-gradient(120% 90% at 50% 0%, #3d3112 0%, #17140b 55%, #0b0e0c 100%)",
          padding: "16px 14px 14px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.6)"
        }}
      >
        <div className="rp-deco" aria-hidden="true" />
        <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 10, letterSpacing: 2, color: "#cfb27a", border: "1px solid #6b5d3a", borderRadius: 999, padding: "2px 8px" }}>SEASON {data.season}</span>
          {data.gold ? (
            <span style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1.5, color: "#2a1d05", background: "linear-gradient(180deg, #ffe39a, #c99a32)", borderRadius: 999, padding: "3px 9px" }}>★ GOLD PASS</span>
          ) : (
            <span style={{ fontSize: 10, letterSpacing: 1.5, color: "#9a937d" }}>FREE TRACK</span>
          )}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/racketpass/emblem.webp" alt="" className="rp-emblem" draggable={false} />
        <h1 className="rp-title" style={{ position: "relative", margin: "2px 0 2px", textAlign: "center", fontFamily: "Georgia, serif", fontSize: 31, lineHeight: 1.05, letterSpacing: 1 }}>
          THE RACKET PASS
        </h1>
        <div style={{ position: "relative", textAlign: "center", fontSize: 12, color: "#b7ad93" }}>Every job you pull gets you closer to the top.</div>

        <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, marginTop: 14 }}>
          <div className="rp-badge" aria-label={`Tier ${data.tier}`}>
            <div style={{ fontSize: 9, letterSpacing: 1.5, color: "#5a3f08", fontWeight: 800 }}>TIER</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: "#2a1d05", lineHeight: 1 }}>{data.tier}</div>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
              <span style={{ color: "#f7efdb", fontWeight: 700 }}>⭐ {intoTier.toLocaleString("en-GB")} / {data.starsPerTier.toLocaleString("en-GB")}</span>
              <span style={{ color: "#b7ad93" }}>{data.tier >= data.tiers ? "Top tier!" : `Tier ${data.tier + 1} next`}</span>
            </div>
            <Bar value={intoTier} max={data.starsPerTier} height={14} />
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11, color: "#b7ad93" }}>
              <span>{data.tier >= data.tiers ? "You've done it all this season." : `${toNext.toLocaleString("en-GB")} Stars to go`}</span>
              <span style={{ color: data.streak >= 3 ? "#ffb35c" : "#b7ad93", fontWeight: 700 }}>🔥 {data.streak} day{data.streak === 1 ? "" : "s"}</span>
            </div>
          </div>
        </div>

        {/* Today's play Stars are all used up: say so plainly, so nobody thinks the pass has stopped working. */}
        {data.todayPlay >= data.playCap && data.tier < data.tiers && (
          <div
            style={{
              position: "relative",
              marginTop: 12,
              padding: "9px 12px",
              borderRadius: 10,
              border: "1px solid #c99a32",
              background: "linear-gradient(180deg, rgba(201,154,50,0.22), rgba(201,154,50,0.08))",
              fontSize: 12.5,
              lineHeight: 1.45,
              color: "#f7efdb",
              textAlign: "center"
            }}
          >
            <div style={{ fontWeight: 800, color: "#ffe39a", letterSpacing: 0.5 }}>✅ Daily Stars maxed: {data.playCap.toLocaleString("en-GB")} / {data.playCap.toLocaleString("en-GB")}</div>
            <div style={{ color: "#d9cfb4" }}>Play Stars come back at midnight. Contracts and your login streak still pay Stars today.</div>
          </div>
        )}
      </div>

      <Trailer variant="card" />

      {data.freeGold && (
        <div className="rp-ready" style={{ marginTop: 12, padding: "10px 12px", borderRadius: 12, border: "2px solid #ffe39a", background: "linear-gradient(180deg, #4a3a12, #1f180a)", textAlign: "center", boxShadow: "0 0 18px rgba(255,214,100,0.45)" }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 17, color: GOLD }}>🎉 The Gold Pass is FREE right now</div>
          <div style={{ marginTop: 3, fontSize: 12, color: "#e8dfc8" }}>Every Gold reward is yours to earn, Safe House included, and you keep it all season.</div>
        </div>
      )}

      {note && <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 10, background: "#16301f", border: "1px solid #2f6b44", color: "#bfeccb", textAlign: "center" }}>{note}</div>}
      {error && <div role="alert" style={{ marginTop: 10, padding: "8px 12px", borderRadius: 10, background: "#3a1a16", border: "1px solid #7a3a30", color: "#f5b3a8", textAlign: "center" }}>{error}</div>}

      {/* ---------- CLAIM ALL ---------- */}
      {ready > 0 && (
        <button type="button" disabled={busy} onClick={() => claim(null, "free")} className="rp-ready" style={{ ...pillButton(true), display: "block", width: "100%", marginTop: 12, padding: "11px 14px", fontSize: 15, borderRadius: 14 }}>
          🎁 Claim all rewards ({ready})
        </button>
      )}

      {/* ---------- THE TRACK ---------- */}
      <div style={{ ...section, marginTop: 12 }}>
        <div style={sectionHead}>
          <span>Rewards</span>
          <button
            type="button"
            onClick={() => {
              scrolled.current = false;
              setData({ ...data });
            }}
            style={{ background: "none", border: 0, color: GOLD_SOFT, fontFamily: "inherit", fontSize: 12, cursor: "pointer", textDecoration: "underline" }}
          >
            Jump to my tier
          </button>
        </div>
        <div style={{ display: "flex" }}>
          {/* Row labels */}
          <div style={{ width: 26, flexShrink: 0, display: "flex", flexDirection: "column", background: "#0b0f0d", borderRight: "1px solid #243028" }}>
            <div style={{ height: 128, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <span style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: 10, letterSpacing: 2, color: "#9fb8a8", fontWeight: 800 }}>FREE</span>
            </div>
            <div style={{ height: 40 }} />
            <div style={{ height: 128, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <span style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: 10, letterSpacing: 2, color: GOLD, fontWeight: 800 }}>GOLD</span>
            </div>
          </div>
          <div ref={trackRef} className="rp-track" style={{ overflowX: "auto", overflowY: "hidden", flex: 1, minWidth: 0, WebkitOverflowScrolling: "touch" }}>
            <div style={{ position: "relative", width: trackWidth + 10, padding: "0 5px" }}>
              {/* The rail with its fill */}
              <div style={{ position: "absolute", left: 5, right: 5, top: 128 + 18, height: 6, borderRadius: 3, background: "#26302a" }} />
              <div style={{ position: "absolute", left: 5, top: 128 + 18, height: 6, width: Math.max(0, railFill), borderRadius: 3, background: "linear-gradient(90deg, #a8822f, #ffe39a)", boxShadow: "0 0 10px rgba(228,192,77,0.8)", transition: "width 900ms ease" }} />
              <div style={{ display: "flex" }}>
                {data.rewards.map((r) => {
                  const mile = isMile(r.tier);
                  const reached = r.tier <= data.tier;
                  const current = r.tier === data.tier + 1 || (data.tier >= data.tiers && r.tier === data.tiers);
                  const freeState = data.claimedFree.includes(r.tier) ? "claimed" : reached ? "ready" : "future";
                  const goldState = !data.gold ? "locked" : data.claimedGold.includes(r.tier) ? "claimed" : reached ? "ready" : "future";
                  return (
                    <div key={r.tier} style={{ width: mile ? MILE : COL, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div style={{ height: 128, display: "flex", alignItems: "center" }}>
                        <TierCard cards={r.free} state={freeState} gold={false} mile={mile} onClaim={() => claim(r.tier, "free")} />
                      </div>
                      <div style={{ height: 40, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div
                          className={current ? "rp-node-now" : undefined}
                          style={{
                            position: "relative",
                            width: mile ? 34 : 26,
                            height: mile ? 34 : 26,
                            borderRadius: "50%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: mile ? 13 : 11,
                            fontWeight: 900,
                            color: reached ? "#2a1d05" : "#b7ad93",
                            background: reached ? "radial-gradient(circle at 35% 30%, #fff1b8, #e4c04d 55%, #a8822f)" : "#1a221d",
                            border: `2px solid ${reached ? "#ffe39a" : current ? GOLD : "#3f4a42"}`,
                            boxShadow: reached ? "0 0 10px rgba(228,192,77,0.7)" : "none"
                          }}
                        >
                          {r.tier}
                        </div>
                      </div>
                      <div style={{ height: 128, display: "flex", alignItems: "center" }}>
                        <TierCard cards={r.gold} state={goldState} gold mile={mile} onClaim={() => claim(r.tier, "gold")} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        {data.tier < data.tiers && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 12px", borderTop: "1px solid #243028", fontSize: 12, color: "#b7ad93" }}>
            <span>In a hurry? Jump a tier for {data.skipGold} gold.</span>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!skipArm) {
                  setSkipArm(true);
                  setSkipMsg(null);
                  return;
                }
                setSkipArm(false);
                const d = await post({ action: "skip" });
                setSkipMsg(d ? { ok: true, text: `Jumped to tier ${data.tier + 1}!` } : null);
              }}
              className={skipArm ? "rp-ready" : undefined}
              style={{ ...pillButton(true), padding: "4px 12px", fontSize: 12, ...(skipArm ? { background: "linear-gradient(180deg, #ffb35c, #d9762b)", borderColor: "#ffd9a0" } : {}) }}
            >
              {skipArm ? `Tap again · −${data.skipGold} gold` : `Skip · ${data.skipGold} gold`}
            </button>
          </div>
        )}
        {(skipMsg || (error && !busy)) && (
          <div role="status" style={{ padding: "0 12px 8px", fontSize: 12, textAlign: "right", color: skipMsg?.ok ? "#8fdf9a" : "#f5b3a8" }}>
            {skipMsg?.text ?? error}
          </div>
        )}
      </div>
            {/* ---------- GOLD PASS OFFER ---------- */}
      {(!data.gold || data.skip < 10) && (
        <div className="rp-offer" style={{ ...section, border: "1px solid #a8822f", background: "radial-gradient(130% 100% at 50% 0%, #3a2c0c 0%, #15110a 70%)" }}>
          <div style={{ padding: "14px 14px 4px", textAlign: "center" }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 20, color: GOLD, textShadow: "0 0 12px rgba(228,192,77,0.5)" }}>{data.gold ? "Jump ahead" : "Unlock the Gold track"}</div>
            {!data.gold && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 10px", marginTop: 10, textAlign: "left", fontSize: 12, color: "#e8dfc8" }}>
                <span>🏠 Safe House at tier 1</span>
                <span>🚗 Two exclusive cars</span>
                <span>🛡 Armoured Limousine</span>
                <span>✨ Gold name glow</span>
                <span>💰 £14.5m in cash</span>
                <span>🪙 135 gold back</span>
              </div>
            )}
            {!data.gold && <div style={{ marginTop: 8, fontSize: 11, color: "#cfb27a" }}>🔁 The safe house, cars, armour, glow and titles are kept through every reset.</div>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: data.gold ? "1fr" : "1fr 1fr", gap: 10, padding: 12 }}>
            {(data.gold ? (["passplus"] as const) : (["pass", "passplus"] as const)).map((k) => {
              const p = data.prices[k];
              return (
                <div
                  key={k}
                  style={{
                    position: "relative",
                    borderRadius: 12,
                    border: `2px solid ${k === "passplus" ? "#ffe39a" : "#8a7038"}`,
                    background: k === "passplus" ? "linear-gradient(180deg, #3d3010, #1b150a)" : "linear-gradient(180deg, #24302a, #121a15)",
                    padding: "12px 8px 10px",
                    textAlign: "center"
                  }}
                >
                  {k === "passplus" && (
                    <div style={{ position: "absolute", top: -10, left: "50%", transform: "translateX(-50%)", fontSize: 9, fontWeight: 900, letterSpacing: 1, color: "#2a1d05", background: "#ffe39a", borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>
                      BEST VALUE
                    </div>
                  )}
                  <div style={{ fontFamily: "Georgia, serif", fontSize: 16, color: "#f7efdb" }}>{data.gold ? "+10 tiers" : p.label}</div>
                  <div style={{ fontSize: 11, color: "#b7ad93", minHeight: 15 }}>{data.gold ? `Skip ${p.skip} tiers now` : p.skip ? `Gold track + ${p.skip} tiers` : "The Gold track"}</div>
                  {data.canPayCard ? (
                    <button type="button" disabled={busy} onClick={() => buyCard(k)} style={{ ...pillButton(true), width: "100%", marginTop: 8, fontSize: 15 }}>
                      {p.price}
                    </button>
                  ) : (
                    <div style={{ marginTop: 8, fontSize: 11, color: "#9a937d" }}>{p.price} · card payments open soon</div>
                  )}
                </div>
              );
            })}
          </div>
          {data.canPayCard && (
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "0 14px 12px", fontSize: 11, color: "#b7ad93", lineHeight: 1.35 }}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 2 }} />
              <span>
                I agree to the <Link href="/termsofservice" style={{ color: GOLD_SOFT }}>Purchase Terms</Link>. It is delivered straight away, so I lose my 14-day right to cancel.
              </span>
            </label>
          )}
        </div>
      )}

      {/* ---------- CONTRACTS ---------- */}
      <div style={section}>
        <div style={sectionHead}>
          <span>📜 Daily contracts</span>
          <span style={{ fontSize: 11, color: "#b7ad93" }}>New in {untilMidnight(now)}</span>
        </div>
        {data.daily.map((k) => (
          <ContractRow key={k.key} k={k} busy={busy} onHandIn={async () => { const d = await post({ action: "contract", key: k.key }); if (d?.message) setNote(d.message); }} />
        ))}
      </div>
      <div style={section}>
        <div style={sectionHead}>
          <span>🗓 Weekly contracts</span>
          <span style={{ fontSize: 11, color: "#b7ad93" }}>New every Monday</span>
        </div>
        {data.weekly.map((k) => (
          <ContractRow key={k.key} k={k} busy={busy} onHandIn={async () => { const d = await post({ action: "contract", key: k.key }); if (d?.message) setNote(d.message); }} />
        ))}
      </div>

      {/* ---------- HOW TO EARN ---------- */}
      <div style={section}>
        <div style={sectionHead}>
          <span>⭐ Stars from playing</span>
          <span style={{ fontSize: 11, color: "#b7ad93" }}>
            Today {data.todayPlay} / {data.playCap}
          </span>
        </div>
        <div style={{ padding: "8px 12px 4px" }}>
          <Bar value={data.todayPlay} max={data.playCap} height={8} />
        </div>
        <div style={{ padding: "4px 12px 10px" }}>
          {data.playRules.map((r) => (
            <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: "1px dashed #243028", fontSize: 12 }}>
              <span style={{ color: "#d4cab2" }}>{r.label}</span>
              <span style={{ color: GOLD, fontWeight: 800 }}>+{r.stars} ⭐</span>
            </div>
          ))}
          <div style={{ marginTop: 8, fontSize: 11, color: "#9a937d", lineHeight: 1.4 }}>
            Play gives up to {data.playCap} Stars a day. Contracts and login streaks (🔥 day 3, day 7, day 14) give more on top. {data.starsPerTier.toLocaleString("en-GB")} Stars make a tier.
          </div>
        </div>
      </div>

      {data.unlocks.includes("safehouse") && (
        <Link href="/safehouse" style={{ display: "flex", alignItems: "center", gap: 12, ...section, padding: "10px 14px", textDecoration: "none", color: "#f1e8d3" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/racketpass/safehouse.webp" alt="" width={44} height={44} style={{ objectFit: "contain", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.7))" }} />
          <span style={{ flex: 1, fontFamily: "Georgia, serif", fontSize: 16 }}>Your Safe House</span>
          <span style={{ color: GOLD_SOFT }}>Open ›</span>
        </Link>
      )}

      {reveal && <Reveal cards={reveal.cards} big={reveal.big} onClose={() => setReveal(null)} />}
    </div>
  );
}

const CSS = `
.rp-title{background:linear-gradient(100deg,#a8822f 0%,#ffe9a0 22%,#e4c04d 40%,#fff6d0 50%,#e4c04d 60%,#a8822f 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #000);animation:rpSheen 4.5s linear infinite}
@keyframes rpSheen{0%{background-position:120% 0}100%{background-position:-120% 0}}
.rp-emblem{position:relative;display:block;width:92px;height:92px;margin:8px auto 0;object-fit:contain;filter:drop-shadow(0 0 14px rgba(255,205,90,0.55)) drop-shadow(0 4px 6px rgba(0,0,0,0.8));animation:rpFloat 4s ease-in-out infinite}
@keyframes rpFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.rp-deco{position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(228,192,77,0.06) 0 1px,transparent 1px 22px),radial-gradient(60% 40% at 50% 0%,rgba(255,220,120,0.25),transparent 70%);pointer-events:none}
.rp-badge{width:66px;height:66px;flex-shrink:0;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 28%,#fff3c4,#e4c04d 55%,#a8822f 100%);border:3px solid #ffe39a;box-shadow:0 0 0 3px #3d3112,0 0 22px rgba(228,192,77,0.65);animation:rpGlow 2.4s ease-in-out infinite}
@keyframes rpGlow{0%,100%{box-shadow:0 0 0 3px #3d3112,0 0 14px rgba(228,192,77,0.45)}50%{box-shadow:0 0 0 3px #3d3112,0 0 28px rgba(255,214,100,0.9)}}
.rp-shine{position:absolute;top:0;bottom:0;width:40%;left:-40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.55),transparent);animation:rpShine 2.6s ease-in-out infinite}
@keyframes rpShine{0%{left:-40%}60%,100%{left:110%}}
.rp-ready{animation:rpBounce 1.6s ease-in-out infinite}
@keyframes rpBounce{0%,100%{transform:translateY(0)}20%{transform:translateY(-4px)}40%{transform:translateY(0)}}
.rp-node-now{animation:rpPulse 1.4s ease-out infinite}
@keyframes rpPulse{0%{box-shadow:0 0 0 0 rgba(228,192,77,0.7)}100%{box-shadow:0 0 0 10px rgba(228,192,77,0)}}
.rp-track::-webkit-scrollbar{height:6px}.rp-track::-webkit-scrollbar-thumb{background:#4a3f26;border-radius:3px}
.rp-rays{position:absolute;left:50%;top:50%;width:900px;height:900px;margin:-450px 0 0 -450px;background:repeating-conic-gradient(from 0deg,rgba(228,192,77,0.13) 0deg 10deg,transparent 10deg 20deg);border-radius:50%;animation:rpSpin 14s linear infinite;pointer-events:none;-webkit-mask:radial-gradient(circle,#000 20%,transparent 65%);mask:radial-gradient(circle,#000 20%,transparent 65%)}
@keyframes rpSpin{to{transform:rotate(360deg)}}
.rp-pop{opacity:0;transform:scale(0.3) rotate(-8deg);animation:rpPop 520ms cubic-bezier(.2,1.6,.4,1) forwards}
@keyframes rpPop{to{opacity:1;transform:scale(1) rotate(0)}}
.rp-title-pop{animation:rpPop 520ms cubic-bezier(.2,1.6,.4,1) both}
@media (prefers-reduced-motion: reduce){.rp-title,.rp-badge,.rp-shine,.rp-ready,.rp-node-now,.rp-rays,.rp-pop,.rp-title-pop,.rp-emblem{animation:none!important;opacity:1!important;transform:none!important}}
`;
