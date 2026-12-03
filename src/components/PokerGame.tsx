"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import CasinoInfoBox from "@/components/CasinoInfoBox";

type Played = { takeover: boolean; previousOwner: string | null; payout: number };
type Card = { r: number; s: number };

type Result = {
  hand: Card[];
  rank: string;
  label: string;
  mult: number;
  bet: number;
  payout: number;
  money?: number;
  takeover?: boolean;
  previousOwner?: string | null;
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const SUITS = ["♠", "♥", "♦", "♣"];
const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const isRed = (c: Card) => c.s === 1 || c.s === 2;

// ---- The table picture (public/images/casino/poker-table.webp, 1532 x 980) ---------------
// The pay table is written in code on the plaque at the top; the cards lie on the felt below it.
const PW = 1532;
const PH = 980;
const PAY_LEFT = [
  { key: "royal", name: "ROYAL FLUSH", mult: 800 },
  { key: "straightflush", name: "STRAIGHT FLUSH", mult: 50 },
  { key: "four", name: "FOUR OF A KIND", mult: 25 },
  { key: "fullhouse", name: "FULL HOUSE", mult: 8 },
  { key: "flush", name: "FLUSH", mult: 5 }
];
const PAY_RIGHT = [
  { key: "straight", name: "STRAIGHT", mult: 4 },
  { key: "three", name: "THREE OF A KIND", mult: 3 },
  { key: "twopair", name: "TWO PAIR", mult: 2 },
  { key: "jacks", name: "JACKS OR BETTER", mult: 1 }
];
const PAY_Y0 = 42;
const PAY_DY = 45;

const css = `
.pk { container-type: inline-size; position: relative; width: calc(100% + 12px); margin: 0 -6px; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
@media (min-width: 640px) { .pk { width: 100%; max-width: 600px; margin: 0 auto; } }
.pk-board { position: relative; width: 100%; aspect-ratio: ${PW} / ${PH}; }
.pk-board > img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.pk-board > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.pk-cards { position: absolute; left: 17%; right: 17%; top: 32.7%; display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.4%; }
.pk-slot { position: relative; aspect-ratio: 5 / 7; }
.pk-keep { position: absolute; left: 0; right: 0; top: -21%; text-align: center; font: 700 3.1cqw/1 system-ui, sans-serif; letter-spacing: .2em; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.8); opacity: 0; transition: opacity .12s; }
.pk-keep.on { opacity: 1; }
.pk-card { position: absolute; inset: 0; border-radius: 6%; background: #fbf7ec; box-shadow: 0 1px 3px rgba(0,0,0,.6); border: 1px solid #b9ad8a; color: #161616; transition: transform .14s, box-shadow .14s; cursor: pointer; animation: pkdeal .5s cubic-bezier(.2,.8,.3,1) both; animation-delay: var(--d, 0ms); }
.pk-card.red { color: #b3202a; }
.pk-card.held { transform: translateY(9%); box-shadow: 0 1px 3px rgba(0,0,0,.6); }
.pk-card { --u: 1.03cqw; font-family: Georgia, serif; }
.pk-card .rk { position: absolute; left: calc(.9 * var(--u)); top: calc(.5 * var(--u)); font-size: calc(3.4 * var(--u)); font-weight: 700; line-height: 1; text-align: center; }
.pk-card .st { display: block; font-size: calc(2.9 * var(--u)); font-weight: 400; }
.pk-card .pip { position: absolute; right: calc(1.1 * var(--u)); bottom: calc(.4 * var(--u)); font-size: calc(6.8 * var(--u)); line-height: 1; }
@keyframes pkdeal {
  0% { transform: translate(calc((2 - var(--i, 2)) * 108%), -230%) rotate(calc((var(--i, 2) - 2) * -22deg)) scale(.7); opacity: 0; }
  55% { opacity: 1; }
  80% { transform: translate(0, 4%) rotate(calc((var(--i, 2) - 2) * 3deg)) scale(1.02); }
  100% { transform: none; }
}
.pk-tbl { --u: 1cqw; position: absolute; left: 50%; top: 62.5%; transform: translateX(-50%); z-index: 4; pointer-events: none; }
.pk-stack { position: relative; display: flex; flex-direction: column; align-items: center; }
.pk-top { position: absolute; left: 0; right: 0; display: flex; justify-content: center; z-index: 1; }
.pk-cols { display: flex; gap: calc(.8 * var(--u)); align-items: flex-end; }
.pk-col { position: relative; width: calc(5 * var(--u)); height: calc((2.7 + (var(--n) - 1) * .55) * var(--u)); }
.pk-chip { position: absolute; left: 0; bottom: calc(var(--i) * .55 * var(--u)); width: calc(5 * var(--u)); height: calc(2.7 * var(--u)); border-radius: 50%; background: radial-gradient(ellipse at 50% 40%, var(--c) 0 55%, var(--cd) 100%); box-shadow: 0 calc(.45 * var(--u)) 0 var(--cd), 0 calc(.7 * var(--u)) calc(.6 * var(--u)) rgba(0,0,0,.45); }
.pk-chip::after { content: ""; position: absolute; inset: 20% 16%; border: 1px dashed rgba(255,255,255,.75); border-radius: 50%; }
.pk-chiplabel { margin-top: calc(1.3 * var(--u)); font-size: calc(2.6 * var(--u)); line-height: 1.3; color: #f7efdb; background: rgba(0,0,0,.65); padding: 0 calc(1.2 * var(--u)); border-radius: 3cqw; white-space: nowrap; font-family: system-ui, sans-serif; }
.pk-chiplabel.w { color: #8be28b; }
.pk-chiplabel.pop { animation: pkPop .3s ease-out both; animation-delay: var(--pdl, 0s); }
.pk-stack.drop { animation: pkChipDrop .4s ease-out both; }
.pk-top.win { animation: pkChipDrop .45s ease-out both; animation-delay: var(--sd, 0s); }
.pk-stack.sweep { animation: pkChipSweep .55s ease-in both; animation-delay: var(--sd, 0s); }
.pk-rib { position: absolute; right: calc(100% + 3 * var(--u)); top: calc(1 * var(--u)); height: calc(3.8 * var(--u)); padding: 0 calc(2 * var(--u)); display: flex; align-items: center; font-size: calc(2.6 * var(--u)); font-weight: 700; letter-spacing: calc(.15 * var(--u)); color: #fff; white-space: nowrap; border-radius: calc(.6 * var(--u)); opacity: .96; animation: pkFade .3s ease-out both; animation-delay: .15s; font-family: system-ui, sans-serif; text-transform: uppercase; }
.pk-msg { position: absolute; left: 3%; right: 3%; top: 40%; z-index: 6; box-sizing: border-box; padding: 3.2cqw 2cqw; text-align: center; background: #6a2a2a; border: 2px solid #b3403a; color: #fff; font: 4.2cqw/1.25 system-ui, sans-serif; box-shadow: 0 2px 12px rgba(0,0,0,.65); cursor: pointer; animation: pkFade .2s ease-out both; }
@keyframes pkChipDrop { 0% { transform: translateY(-9cqw) scale(1.25); opacity: 0; } 60% { transform: translateY(.6cqw) scale(1); opacity: 1; } 100% { transform: none; opacity: 1; } }
@keyframes pkChipSweep { 0% { transform: none; opacity: 1; } 100% { transform: translateY(-34cqw) scale(.8); opacity: 0; } }
@keyframes pkPop { 0% { transform: scale(.4); opacity: 0; } 70% { transform: scale(1.15); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
@keyframes pkFade { from { opacity: 0; } to { opacity: .96; } }
.pk-ctrl { display: grid; grid-template-columns: 1fr; gap: 5px; padding: 6px 14px 0; }
.pk-bet-row { display: flex; gap: 8px; justify-content: center; align-items: center; padding: 8px 6px 0; }
.pk-bet-row input { width: 42%; height: 28px; box-sizing: border-box; border: 0; border-radius: 6px; padding: 0 10px; font-size: 16px; background: #fff; color: #111; }
.pk-go { appearance: none; -webkit-appearance: none; border: 1px solid #1d4fb8; border-radius: 999px; padding: 4px 14px; font-size: 14px; background: #3b82f6; color: #fff; cursor: pointer; font-family: system-ui, sans-serif; }
.pk-go:disabled { opacity: .55; }
.pk-b { appearance: none; -webkit-appearance: none; border: 0; border-radius: 8px; padding: 6px 0; font-size: 13px; font-weight: 700; letter-spacing: .6px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.pk-b:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.pk-b:active:not(:disabled) { transform: scale(.97); }
`;

function Face({ card }: { card: Card }) {
  return (
    <>
      <span className="rk">
        {RANKS[card.r]}
        <span className="st">{SUITS[card.s]}</span>
      </span>
      <span className="pip">{SUITS[card.s]}</span>
    </>
  );
}

// Chips are only for show: the real money is taken and paid in cash.
const DENOMS = [
  { v: 25000, c: "#2b2b2b", d: "#0e0e0e" },
  { v: 5000, c: "#2aa6a0", d: "#16706b" },
  { v: 1000, c: "#8a4fc0", d: "#5a2d85" },
  { v: 500, c: "#e0a63a", d: "#a8751a" },
  { v: 100, c: "#3b6fb8", d: "#24457a" },
  { v: 25, c: "#3f9a46", d: "#256a2b" },
  { v: 5, c: "#c0392b", d: "#8a2418" },
  { v: 1, c: "#e8e8e8", d: "#a8a8a8" }
];

function chipsFor(amount: number) {
  const out: { c: string; d: string; n: number }[] = [];
  let rest = Math.max(0, Math.floor(amount));
  for (const d of DENOMS) {
    const n = Math.floor(rest / d.v);
    if (n > 0) {
      out.push({ c: d.c, d: d.d, n: Math.min(n, 6) });
      rest -= n * d.v;
    }
    if (out.length === 3) break;
  }
  return out;
}

const colsHeight = (amount: number) => 2.7 + (Math.max(1, ...chipsFor(amount).map((c) => c.n)) - 1) * 0.55;

function Chips({ amount, label, win, popDelay }: { amount: number; label?: string; win?: boolean; popDelay?: number }) {
  return (
    <>
      <div className="pk-cols">
        {chipsFor(amount).map((col, ci) => (
          <div key={ci} className="pk-col" style={{ "--n": col.n } as CSSProperties}>
            {Array.from({ length: col.n }).map((_, i) => (
              <i key={i} className="pk-chip" style={{ "--c": col.c, "--cd": col.d, "--i": i } as CSSProperties} />
            ))}
          </div>
        ))}
      </div>
      {label ? (
        <div
          key={label}
          className={`pk-chiplabel${win ? " w" : ""}${popDelay !== undefined ? " pop" : ""}`}
          style={popDelay !== undefined ? ({ "--pdl": `${popDelay}s` } as CSSProperties) : undefined}
        >
          {label}
        </div>
      ) : null}
    </>
  );
}

export default function PokerGame({
  wealth,
  limit,
  cash,
  ownerName,
  onCash,
  onPlayed
}: {
  wealth?: string | null;
  limit: number;
  cash: number;
  ownerName?: string | null;
  onCash: (cash: number) => void;
  onPlayed?: (info: Played) => void;
}) {
  const [bet, setBet] = useState("10");
  const [phase, setPhase] = useState<"bet" | "hold" | "done">("bet");
  const [hand, setHand] = useState<Card[]>([]);
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [deal, setDeal] = useState(0); // changes every time cards are dealt, so they animate in again
  const [fresh, setFresh] = useState<boolean[]>([true, true, true, true, true]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      releaseBalance();
    },
    []
  );

  // A hand that was dealt but not drawn (for example after a page refresh) comes back.
  useEffect(() => {
    let live = true;
    fetch("/api/game/poker", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!live || !d?.inPlay) return;
        setHand(d.hand);
        setBet(String(Number(d.bet) || 0));
        setHeld([false, false, false, false, false]);
        setFresh([true, true, true, true, true]);
        setDeal((n) => n + 1);
        setPhase("hold");
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  // An error banner clears itself after a few seconds.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 3500);
    return () => clearTimeout(t);
  }, [message]);

  async function post(body: Record<string, unknown>) {
    try {
      const r = await fetch("/api/game/poker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(String(d.error ?? "That did not work."));
        return null;
      }
      return d;
    } catch {
      setMessage("Unable to connect. Please try again.");
      return null;
    }
  }

  async function dealHand() {
    if (busy) return;
    const stake = Number(bet);
    if (!Number.isInteger(stake) || stake < 1) {
      setMessage("You must bet at least £1!");
      return;
    }
    if (stake > limit) {
      setMessage(`The maximum bet here is ${limit >= 2_000_000_000 ? "unlimited" : gbp(limit)}.`);
      return;
    }
    if (stake > cash) {
      setMessage("You can't afford that bet.");
      return;
    }
    setBusy(true);
    setMessage("");
    setResult(null);
    holdBalance(6000);
    const d = await post({ action: "deal", bet: stake });
    if (!d) {
      releaseBalance();
      setBusy(false);
      return;
    }
    if (typeof d.money === "number") onCash(d.money);
    releaseBalance();
    setHand(d.hand);
    setHeld([false, false, false, false, false]);
    setFresh([true, true, true, true, true]);
    setDeal((n) => n + 1);
    setPhase("hold");
    setBusy(false);
  }

  async function drawCards() {
    if (busy || phase !== "hold") return;
    setBusy(true);
    setMessage("");
    // The live balance check must not show the winnings before the new cards land.
    holdBalance(6000);
    const d = await post({ action: "draw", hold: held });
    if (!d) {
      releaseBalance();
      setBusy(false);
      return;
    }
    const res = d as Result;
    setFresh(held.map((h) => !h));
    setHand(res.hand);
    setDeal((n) => n + 1);
    // Let the new cards fall in before the result appears.
    timer.current = setTimeout(() => {
      setResult(res);
      setPhase("done");
      if (typeof res.money === "number") onCash(res.money);
      releaseBalance();
      onPlayed?.({
        takeover: Boolean(res.takeover),
        previousOwner: res.previousOwner ?? null,
        payout: res.payout ?? 0
      });
      setBusy(false);
    }, 900);
  }

  function toggle(i: number) {
    if (phase !== "hold" || busy) return;
    setHeld((h) => h.map((x, k) => (k === i ? !x : x)));
  }

  const net = result ? result.payout - result.bet : 0;

  // What sits on the felt: the bet during the hand, then the result.
  const profit = result ? Math.max(0, result.payout - result.bet) : 0;
  const lost = !!result && result.payout === 0;
  const stakeShown = phase === "hold" ? Number(bet) || 0 : result ? result.bet : 0;
  const ribbon = result
    ? { text: result.mult > 0 ? result.label : "No win", bg: net > 0 ? "#3f8f3f" : net < 0 ? "#a33a30" : "#6b6b6b" }
    : null;

  const winKey = phase === "done" && result && result.mult > 0 ? result.rank : null;
  const row = (list: typeof PAY_LEFT, x0: number, x1: number) =>
    list.map((p, i) => {
      const y = PAY_Y0 + i * PAY_DY;
      const on = winKey === p.key;
      return (
        <g key={p.key}>
          {on && <rect x={x0 - 18} y={y - 24} width={x1 - x0 + 36} height="44" rx="8" fill="rgba(255,224,138,0.25)" stroke="#ffe08a" strokeWidth="3" />}
          <text x={x0} y={y} dominantBaseline="central" fontSize="40" fill={on ? "#fff3c4" : "#d9c58f"} style={{ fontFamily: "Times New Roman, Times, serif", fontWeight: 700, letterSpacing: 1.5 }}>
            {p.name}
          </text>
          <text x={x1} y={y} textAnchor="end" dominantBaseline="central" fontSize="40" fill={on ? "#fff3c4" : "#f1e2b0"} style={{ fontFamily: "Times New Roman, Times, serif", fontWeight: 700 }}>
            {p.mult}X
          </text>
        </g>
      );
    });

  return (
    <div style={{ width: "100%", paddingBottom: 12 }}>
      <style>{css}</style>

      <div className="pk">
        <div className="pk-board">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/casino/poker-table.webp" alt="" draggable={false} />
          <svg viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="none" aria-hidden="true">
            {row(PAY_LEFT, 195, 700)}
            {row(PAY_RIGHT, 835, 1340)}
          </svg>

          <div className="pk-cards">
            {[0, 1, 2, 3, 4].map((i) => {
              const c = hand[i];
              const nth = fresh.slice(0, i).filter(Boolean).length;
              return (
                <div className="pk-slot" key={`s${i}`}>
                  <div className={`pk-keep${held[i] && phase === "hold" ? " on" : ""}`}>KEEP</div>
                  {c ? (
                    <div
                      key={`${deal}-${i}-${c.r}-${c.s}`}
                      className={`pk-card${isRed(c) ? " red" : ""}${held[i] && phase === "hold" ? " held" : ""}`}
                      style={{ "--i": i, "--d": `${(fresh[i] ? nth : 0) * 140}ms`, animation: fresh[i] ? undefined : "none" } as CSSProperties}
                      onClick={() => toggle(i)}
                      role="button"
                      aria-label={`${RANKS[c.r]} of ${["spades", "hearts", "diamonds", "clubs"][c.s]}`}
                      aria-pressed={held[i]}
                    >
                      <Face card={c} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {message && (
            <div role="alert" className="pk-msg" onClick={() => setMessage("")}>
              {message}
            </div>
          )}

          {stakeShown > 0 && (
            <div className="pk-tbl">
              {ribbon && (
                <div key={`rib-${deal}`} className="pk-rib" style={{ background: ribbon.bg }}>
                  {ribbon.text}
                </div>
              )}
              <div key={`stk-${phase}-${deal}`} className={`pk-stack ${lost ? "sweep" : "drop"}`} style={lost ? ({ "--sd": ".45s" } as CSSProperties) : undefined}>
                <Chips amount={stakeShown} label={profit > 0 ? gbp(stakeShown + profit) : gbp(stakeShown)} popDelay={profit > 0 ? 0.7 : undefined} />
                {profit > 0 && (
                  // The winnings land on top of your own pile.
                  <div className="pk-top win" style={{ "--sd": ".25s", top: `calc(${1.6 - colsHeight(profit)} * var(--u))` } as CSSProperties}>
                    <Chips amount={profit} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Type in a bet, then deal */}
        {phase === "hold" ? (
          <div className="pk-ctrl">
            <button type="button" className="pk-b" disabled={busy} onClick={drawCards}>
              DRAW
            </button>
          </div>
        ) : (
          <div className="pk-bet-row">
            <input
              aria-label="Bet"
              inputMode="numeric"
              placeholder="Bet"
              value={bet}
              disabled={busy}
              onChange={(e) => setBet(e.target.value.replace(/\D/g, ""))}
            />
            <button type="button" className="pk-go" disabled={busy} onClick={dealHand}>
              Bet!
            </button>
          </div>
        )}

        {/* Who owns the table, the top bet and how rich it is (same box as Blackjack) */}
        <CasinoInfoBox game="Poker" ownerName={ownerName} limit={limit} wealth={wealth} />
      </div>
    </div>
  );
}
