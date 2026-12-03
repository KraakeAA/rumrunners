"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import { InfoButton } from "@/components/CasinoInfo";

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
const short = (n: number) =>
  n >= 1_000_000_000 ? `${+(n / 1_000_000_000).toFixed(1)}b` : n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}m` : n >= 1_000 ? `${+(n / 1_000).toFixed(1)}k` : String(n);

const CHIPS = [1, 10, 100, 1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000];
const CHIP_COLOURS: Record<number, string> = {
  1: "#6d6a62",
  10: "#27527a",
  100: "#2a6b45",
  1000: "#7d1f2b",
  10000: "#4e3478",
  100000: "#9a7a2a",
  1000000: "#1b1816",
  10000000: "#0f4a4a",
  100000000: "#5c1a48",
  1000000000: "#8a5a14"
};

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
.pk-cards { position: absolute; left: 11%; right: 11%; top: 32.7%; display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.4%; }
.pk-slot { position: relative; aspect-ratio: 5 / 7; }
.pk-keep { position: absolute; left: 0; right: 0; top: -17%; text-align: center; font: 700 3.1cqw/1 system-ui, sans-serif; letter-spacing: .2em; color: #8ff0a0; text-shadow: 0 1px 2px rgba(0,0,0,.8); opacity: 0; transition: opacity .12s; }
.pk-keep.on { opacity: 1; }
.pk-card { position: absolute; inset: 0; border-radius: 6%; background: linear-gradient(180deg, #fffdf6, #efe8d4); box-shadow: 0 .6cqw 1.6cqw rgba(0,0,0,.55); border: 1px solid #cdbf98; color: #161616; transition: transform .14s, box-shadow .14s; cursor: pointer; animation: pkdeal .5s cubic-bezier(.2,.8,.3,1) both; animation-delay: var(--d, 0ms); }
.pk-card.red { color: #b3202a; }
.pk-card.held { transform: translateY(-9%); box-shadow: 0 0 0 .5cqw #8ff0a0, 0 1.2cqw 2cqw rgba(0,0,0,.6); }
.pk-card.back { background: repeating-linear-gradient(45deg, #5a1d22 0 .8cqw, #7a2a30 .8cqw 1.6cqw); border: .5cqw solid #efe8d4; }
.pk-card i { position: absolute; left: 7%; top: 3%; font: 700 5.6cqw/1 Times New Roman, Times, serif; font-style: normal; text-align: center; }
.pk-card i b { display: block; font: 700 4.4cqw/1 system-ui, sans-serif; }
.pk-card em { position: absolute; left: 0; right: 0; top: 50%; transform: translateY(-46%); text-align: center; font: normal 700 11cqw/1 Times New Roman, Times, serif; }
.pk-card em.fc { font-size: 10cqw; }
.pk-card.over { opacity: .85; }
@keyframes pkdeal {
  0% { transform: translate(calc((2 - var(--i, 2)) * 108%), -230%) rotate(calc((var(--i, 2) - 2) * -22deg)) scale(.7); opacity: 0; }
  55% { opacity: 1; }
  80% { transform: translate(0, 4%) rotate(calc((var(--i, 2) - 2) * 3deg)) scale(1.02); }
  100% { transform: none; }
}
.pk-slot2 { min-height: 48px; display: flex; align-items: center; justify-content: center; margin: 6px 0 0; }
.pk-status { display: flex; align-items: center; justify-content: center; gap: 12px; width: 100%; margin: 0; padding: 0 14px; box-sizing: border-box; font: italic 600 16px/1.2 Times New Roman, Times, serif; letter-spacing: .6px; color: #ecd9a2; text-shadow: 0 1px 2px rgba(0,0,0,.7); }
.pk-status::before, .pk-status::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(201,164,58,0), #c9a43a); }
.pk-status::after { background: linear-gradient(270deg, rgba(201,164,58,0), #c9a43a); }
.pk-res { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 14px; margin: 0 14px; padding: 5px 18px; border-radius: 8px; border: 1px solid rgba(255,255,255,.28); box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 2px 8px rgba(0,0,0,.5); color: #fff; animation: pkpop .3s ease-out; }
.pk-res.win { background: linear-gradient(180deg, #2fb34f, #17802f); animation: pkpop .3s ease-out, pkglow 1.3s ease-in-out .3s 2; }
.pk-res.win::after { content: ""; position: absolute; top: 0; bottom: 0; width: 35%; left: -50%; background: linear-gradient(100deg, rgba(255,255,255,0), rgba(255,255,255,.4), rgba(255,255,255,0)); animation: pkshine 1s ease-in-out .3s 1; }
.pk-res.lose { background: linear-gradient(180deg, #d63a2c, #a02218); }
.pk-res.even { background: linear-gradient(180deg, #46556f, #2c3a52); }
.pk-amt { display: flex; flex-direction: column; align-items: center; line-height: 1.1; }
.pk-amt small { font: 700 9px/1.3 system-ui, sans-serif; letter-spacing: 2.5px; opacity: .9; text-transform: uppercase; }
.pk-amt b { font: 700 24px/1.1 Times New Roman, Times, serif; letter-spacing: 1px; }
@keyframes pkpop { 0% { transform: scale(.7); opacity: 0; } 70% { transform: scale(1.06); opacity: 1; } 100% { transform: scale(1); } }
@keyframes pkglow { 0%,100% { box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 0 6px rgba(70,220,110,.4); } 50% { box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 0 20px rgba(120,255,160,.9); } }
@keyframes pkshine { from { left: -50%; } to { left: 120%; } }
.pk-chips { display: flex; gap: 5px; justify-content: center; align-items: center; flex-wrap: wrap; margin-top: 14px; padding: 0 6px; }
.pk-chip { position: relative; width: 28px; height: 28px; border-radius: 50%; border: 0; padding: 0; cursor: pointer; transition: transform .12s; }
.pk-chip:disabled { cursor: default; opacity: .6; }
.pk-chip span { position: absolute; inset: 4px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #f7efdb; font-family: Times New Roman, Times, serif; font-weight: 700; text-shadow: 0 1px 1px rgba(0,0,0,.7); border: 1px solid rgba(232,220,192,.75); }
.pk-ctrl { display: grid; grid-template-columns: 1fr 2fr; gap: 5px; padding: 5px 14px 0; }
.pk-ctrl.one { grid-template-columns: 1fr; }
.pk-b { appearance: none; -webkit-appearance: none; border: 0; border-radius: 8px; padding: 6px 0; font-size: 13px; font-weight: 700; letter-spacing: .6px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.pk-b:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.pk-b:active:not(:disabled) { transform: scale(.97); }
.pk-own { display: flex; align-items: center; gap: 8px; margin: 12px 10px 0; padding: 5px 8px 5px 10px; border-radius: 8px; background: linear-gradient(180deg, #26231e, #191714); border: 1px solid #4a4030; box-shadow: inset 0 1px 0 rgba(244,198,60,.14); }
.pk-own-c { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 0; }
.pk-own-c + .pk-own-c { border-left: 1px solid #3d3a35; }
.pk-own-c small { font: 600 9px/1.3 system-ui, sans-serif; letter-spacing: 1.3px; text-transform: uppercase; color: #b8944a; }
.pk-own-c span { max-width: 100%; font: 600 13px/1.3 Times New Roman, Times, serif; color: #f7efdb; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pk-own-c a { color: #f7efdb; text-decoration: none; border-bottom: 1px solid rgba(247,239,219,.4); }
.pk-i { flex: none; width: 20px; height: 20px; border-radius: 50%; border: 1px solid #c9a43a; background: transparent; color: #d9b45a; font: italic 700 11px Times New Roman, Times, serif; padding: 0; cursor: pointer; line-height: 1; }
`;

function Face({ card }: { card: Card }) {
  const face = card.r === 1 || card.r >= 11;
  return (
    <>
      <i>
        {RANKS[card.r]}
        <b>{SUITS[card.s]}</b>
      </i>
      <em className={face ? "fc" : undefined}>{face ? RANKS[card.r] : SUITS[card.s]}</em>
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
  const [stake, setStake] = useState(0);
  const [phase, setPhase] = useState<"bet" | "hold" | "done">("bet");
  const [hand, setHand] = useState<Card[]>([]);
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [counted, setCounted] = useState(0);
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
        setStake(Number(d.bet) || 0);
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

  // Winnings count up when the result appears.
  useEffect(() => {
    if (!result) return;
    const target = Math.abs(result.payout - result.bet);
    if (result.payout - result.bet <= 0) {
      setCounted(result.payout - result.bet === 0 ? result.payout : target);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      setCounted(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [result]);

  function addChip(value: number) {
    if (busy || phase === "hold") return;
    if (phase === "done") {
      setResult(null);
      setPhase("bet");
    }
    setMessage("");
    if (stake + value > limit) {
      setMessage(`The maximum bet here is ${limit >= 2_000_000_000 ? "unlimited" : gbp(limit)}.`);
      return;
    }
    setStake((s) => s + value);
  }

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
    if (stake < 1) {
      setMessage("Pick a chip to place your bet first.");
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

  let status = "Place your bet, please";
  if (phase === "hold") status = busy ? "Drawing…" : "Select the cards to keep";
  else if (phase === "bet" && stake > 0) status = `${gbp(stake)} on the table. Deal when ready`;
  else if (busy) status = "Dealing…";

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
        </div>

        <div className="pk-slot2">
          {phase === "done" && result ? (
            <div className={`pk-res ${net > 0 ? "win" : net < 0 ? "lose" : "even"}`} role="status">
              <div className="pk-amt">
                <small>{result.mult > 0 ? result.label : "No win"}</small>
                <b>{net > 0 ? `+${gbp(counted)}` : net < 0 ? `-${gbp(counted)}` : "Bet returned"}</b>
              </div>
            </div>
          ) : (
            <div className="pk-status" role="status">
              {status}
            </div>
          )}
        </div>

        {message && (
          <p role="alert" className="notice" style={{ margin: "4px 10px 0", textAlign: "center" }}>
            {message}
          </p>
        )}

        {/* Chips build the bet */}
        <div className="pk-chips">
          {CHIPS.map((c) => {
            const body = CHIP_COLOURS[c];
            return (
              <button
                key={c}
                type="button"
                className="pk-chip"
                disabled={busy || phase === "hold"}
                aria-label={`Add a chip of ${gbp(c)}`}
                onClick={() => addChip(c)}
                style={{
                  background: `repeating-conic-gradient(#e8dcc0 0deg 15deg, ${body} 15deg 45deg)`,
                  boxShadow: "0 2px 4px rgba(0,0,0,0.6)"
                }}
              >
                <span
                  style={{
                    background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.22), rgba(0,0,0,0) 60%), ${body}`,
                    fontSize: short(c).length > 3 ? 7 : 9
                  }}
                >
                  {short(c)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Buttons */}
        {phase === "hold" ? (
          <div className="pk-ctrl one">
            <button type="button" className="pk-b" disabled={busy} onClick={drawCards}>
              DRAW
            </button>
          </div>
        ) : (
          <div className="pk-ctrl">
            <button
              type="button"
              className="pk-b"
              disabled={busy || stake === 0}
              onClick={() => {
                setStake(0);
                setResult(null);
                setPhase("bet");
              }}
            >
              CLEAR
            </button>
            <button type="button" className="pk-b" disabled={busy || stake === 0} onClick={dealHand}>
              {phase === "done" ? `REBET ${gbp(stake)}` : `DEAL ${stake > 0 ? gbp(stake) : ""}`}
            </button>
          </div>
        )}

        {/* Who owns the table, the top bet and how rich it is */}
        <div className="pk-own">
          <div className="pk-own-c">
            <small>Owner</small>
            <span>{ownerName ? <a href={`/profile/${encodeURIComponent(ownerName)}`}>{ownerName}</a> : "Rumrunners"}</span>
          </div>
          <div className="pk-own-c">
            <small>Max bet</small>
            <span>{limit >= 2_000_000_000 ? "No limit" : gbp(limit)}</span>
          </div>
          {wealth ? (
            <div className="pk-own-c">
              <small>Wealth</small>
              <span>{wealth}</span>
            </div>
          ) : null}
          <InfoButton game="Poker" bare className="pk-i" />
        </div>
      </div>
    </div>
  );
}
