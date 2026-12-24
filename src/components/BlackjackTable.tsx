"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { feltImage, type FeltKey } from "@/components/FeltPicker";
import PlayingCard, { cardSrc, CARD_BACK_SRC } from "@/components/PlayingCard";
import { commas } from "@/lib/commas";

type Card = { r: number; s: number };

type HandView = {
  cards: Card[];
  total: number;
  bet: number;
  doubled: boolean;
  done: boolean;
};

type View = {
  done: boolean;
  phase: "insurance" | "play" | "done";
  hands: HandView[];
  active: number;
  insurance: number;
  dealer: Card[];
  dealerTotal: number;
  hidden: boolean;
  canDouble: boolean;
  canSplit: boolean;
  money?: number;
  spend?: number;
  bet: number;
  label?: string;
  results?: string[];
  insuranceWon?: boolean;
  payout?: number;
  fullPayout?: number;
  takeover?: boolean;
  previousOwner?: string | null;
};

const SUITS = ["♠", "♥", "♦", "♣"];
const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const handValue = (cs: Card[]) => {
  let t = 0;
  let a = 0;
  for (const c of cs) {
    if (c.r === 1) {
      a++;
      t += 11;
    } else t += Math.min(c.r, 10);
  }
  while (t > 21 && a > 0) {
    t -= 10;
    a--;
  }
  return t;
};

const RIBBON: Record<string, { text: string; bg: string }> = {
  win: { text: "WIN", bg: "#3f8f3f" },
  blackjack: { text: "BLACKJACK", bg: "#b8932e" },
  push: { text: "PUSH", bg: "#6b6b6b" },
  lose: { text: "LOSE", bg: "#a33a30" },
  bust: { text: "BUST", bg: "#a33a30" }
};

const css = `
.bj { container-type: inline-size; position: relative; width: calc(100% + 12px); margin: 0 -6px; aspect-ratio: 5 / 3; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
@media (min-width: 640px) { .bj { width: 100%; max-width: 600px; margin: 0 auto; } }
.bj img.bj-table { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
@property --u { syntax: "<length>"; inherits: true; initial-value: 1cqw; }
.bj-hand { --u: 1cqw; position: absolute; display: flex; transform: translateX(-50%); transition: left .5s ease, top .5s ease, --u .5s ease; }
.bj-hand.sm { --u: .8cqw; }
/* A split hand that grows to four cards or more: both hands shrink a little and move apart, so no card is covered. */
.bj-hand.xs { --u: .66cqw; }
.bj-hand.dealer .bj-card { animation-duration: .26s; }
.bj-hand.dealer .bj-card.flip { animation-duration: .24s; }
.bj-card { position: relative; width: calc(11 * var(--u)); height: calc(15.4 * var(--u)); border-radius: calc(1.1 * var(--u)); background: #fbf7ec; border: 1px solid #b9ad8a; box-shadow: 0 1px 3px rgba(0,0,0,.6); font-family: Georgia, serif; animation: bjDeal .42s cubic-bezier(.2,.7,.3,1) both; flex-shrink: 0; }
.bj-card.flip { animation: bjFlip .4s ease-out both; }
/* On a split, the second card slides across the felt to start the new hand (no spin). */
.bj-card.slide { animation: bjSlide .45s cubic-bezier(.2,.7,.3,1) both; }
/* A doubled hand's last card is dealt sideways, like at a real table. */
.bj-card.dbl { animation-name: bjDealSide; margin-top: calc(2.2 * var(--u)); }
/* Cards sit side by side with a small gap, never on top of each other, so every card can be read. */
.bj-card + .bj-card { margin-left: calc(.8 * var(--u)); }
.bj-back { background: repeating-linear-gradient(45deg, #8c2f2f 0 calc(1.1 * var(--u)), #6a2020 calc(1.1 * var(--u)) calc(2.2 * var(--u))); border: calc(.55 * var(--u)) solid #fbf7ec; box-sizing: border-box; }
.bj-card.img { background: transparent; border: 0; box-shadow: none; border-radius: calc(.7 * var(--u)); }
.bj-card .rk { position: absolute; left: calc(.9 * var(--u)); top: calc(.5 * var(--u)); font-size: calc(3.4 * var(--u)); font-weight: 700; line-height: 1; text-align: center; }
.bj-card .st { display: block; font-size: calc(2.9 * var(--u)); font-weight: 400; }
.bj-card .pip { position: absolute; right: calc(1.1 * var(--u)); bottom: calc(.4 * var(--u)); font-size: calc(6.8 * var(--u)); line-height: 1; }
.bj-bubble { position: absolute; left: calc(-6.5 * var(--u)); top: calc(-1 * var(--u)); width: calc(7.4 * var(--u)); height: calc(7.4 * var(--u)); border-radius: 50%; display: grid; place-items: center; font-size: calc(3.8 * var(--u)); font-weight: 700; color: #fff; background: radial-gradient(circle at 35% 30%, #7fa5b4, #3d6676); border: 1px solid #1d3540; box-shadow: 0 1px 4px rgba(0,0,0,.6); z-index: 3; transition: background .3s; font-family: system-ui, sans-serif; animation: bjPop .35s ease-out both; animation-delay: var(--pd, 0s); }
.bj-bubble.on { box-shadow: 0 0 0 calc(.6 * var(--u)) #e4c04d, 0 1px 4px rgba(0,0,0,.6); }
.bj-bubble.win { background: radial-gradient(circle at 35% 30%, #7cc27c, #2f7a2f); }
.bj-bubble.bad { background: radial-gradient(circle at 35% 30%, #d36a5e, #8c2a22); }
.bj-ribbon { position: absolute; left: calc(-3 * var(--u)); top: calc(7 * var(--u)); height: calc(3.6 * var(--u)); padding: 0 calc(1.4 * var(--u)) 0 calc(2.4 * var(--u)); display: flex; align-items: center; font-size: calc(2.4 * var(--u)); font-weight: 700; letter-spacing: calc(.15 * var(--u)); color: #fff; z-index: 2; opacity: .94; animation: bjFade .3s ease-out both; font-family: system-ui, sans-serif; }
.bj-chips { position: absolute; z-index: 4; pointer-events: none; }
.bj-chips.side { left: calc(100% + 3 * var(--u)); top: 0; width: calc(12 * var(--u)); }
.bj-chips.top { left: 50%; top: calc(-11 * var(--u)); transform: translateX(-50%); display: flex; gap: calc(4 * var(--u)); }
.bj-stack { display: flex; flex-direction: column; align-items: center; }
.bj-chips.side .bj-stack { position: absolute; left: 0; }
.bj-chips.side .bj-stack.bet { top: calc(4 * var(--u)); }
.bj-chips.side .bj-stack.win { top: calc(-7 * var(--u)); }
.bj-cols { display: flex; gap: calc(.8 * var(--u)); align-items: flex-end; }
.bj-col { position: relative; width: calc(5 * var(--u)); height: calc((2.7 + (var(--n) - 1) * .55) * var(--u)); }
.bj-chip { position: absolute; left: 0; bottom: calc(var(--i) * .55 * var(--u)); width: calc(5 * var(--u)); height: calc(2.7 * var(--u)); border-radius: 50%; background: radial-gradient(ellipse at 50% 40%, var(--c) 0 55%, var(--cd) 100%); box-shadow: 0 calc(.45 * var(--u)) 0 var(--cd), 0 calc(.7 * var(--u)) calc(.6 * var(--u)) rgba(0,0,0,.45); }
.bj-chip::after { content: ""; position: absolute; inset: 20% 16%; border: 1px dashed rgba(255,255,255,.75); border-radius: 50%; }
.bj-chiplabel { margin-top: calc(1.3 * var(--u)); font-size: calc(2.3 * var(--u)); line-height: 1.3; color: #f7efdb; background: rgba(0,0,0,.65); padding: 0 calc(1.2 * var(--u)); border-radius: 3cqw; white-space: nowrap; font-family: system-ui, sans-serif; }
.bj-chiplabel.w { color: #8be28b; }
.bj-chiplabel.pop { animation: bjPop .3s ease-out both; animation-delay: var(--pdl, 0s); }
.bj-stack.drop { animation: bjChipDrop .4s ease-out both; animation-delay: var(--sd, 0s); }
.bj-stack.win { animation: bjChipDrop .45s ease-out both; animation-delay: var(--sd, 0s); }
.bj-stack.sweep { animation: bjChipSweep .55s ease-in both; animation-delay: var(--sd, 0s); }
.bj-actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; padding: 6px 14px 0; }
.bj-btn { appearance: none; -webkit-appearance: none; border: 0; border-radius: 8px; padding: 6px 0; font-size: 12px; font-weight: 700; letter-spacing: .4px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.bj-btn:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.bj-btn:active:not(:disabled) { transform: scale(.97); }
.bj-ins { position: absolute; left: 10cqw; top: 11cqw; display: grid; gap: 1.2cqw; width: 27cqw; z-index: 5; }
.bj-ins .bj-btn { padding: 1.3cqw 0; font-size: 2.7cqw; border-radius: 2cqw; letter-spacing: .2px; }
.bj-bet-row { display: flex; gap: 8px; justify-content: center; align-items: center; padding: 6px 6px 0; }
.bj-bet-row input { width: 42%; height: 28px; box-sizing: border-box; border: 0; border-radius: 6px; padding: 0 10px; font-size: 16px; background: #fff; color: #111; }
.bj-go { appearance: none; -webkit-appearance: none; border: 1px solid #1d4fb8; border-radius: 999px; padding: 4px 14px; font-size: 14px; background: #3b82f6; color: #fff; cursor: pointer; font-family: system-ui, sans-serif; }
.bj-go:disabled { opacity: .55; }
@keyframes bjDeal {
  0% { transform: translate(var(--fx, 40cqw), var(--fy, -20cqw)) rotate(28deg) scale(.85); opacity: 0; }
  15% { opacity: 1; }
  72% { transform: translate(-.8cqw, .6cqw) rotate(-3deg) scale(1); opacity: 1; }
  100% { transform: none; opacity: 1; }
}
@keyframes bjSlide { 0% { transform: translate(var(--fx, 20cqw), var(--fy, 0)); } 100% { transform: none; } }
@keyframes bjDealSide {
  0% { transform: translate(var(--fx, 40cqw), var(--fy, -20cqw)) rotate(28deg) scale(.85); opacity: 0; }
  15% { opacity: 1; }
  72% { transform: rotate(84deg); opacity: 1; }
  100% { transform: rotate(90deg); opacity: 1; }
}
@keyframes bjFlip { 0% { transform: perspective(60cqw) rotateY(90deg) scale(1.05); opacity: .4; } 100% { transform: none; opacity: 1; } }
@keyframes bjChipDrop { 0% { transform: translateY(-9cqw) scale(1.25); opacity: 0; } 60% { transform: translateY(.6cqw) scale(1); opacity: 1; } 100% { transform: none; opacity: 1; } }
@keyframes bjChipSweep { 0% { transform: none; opacity: 1; } 100% { transform: translateY(-34cqw) scale(.8); opacity: 0; } }
@keyframes bjPop { 0% { transform: scale(.4); opacity: 0; } 70% { transform: scale(1.15); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
@keyframes bjFade { from { opacity: 0; } to { opacity: .94; } }
`;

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

// Chips are only for show: the real money is taken and paid in cash.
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

function ChipStack({
  kind,
  amount,
  label,
  cls,
  delay,
  top,
  popDelay
}: {
  kind: "bet" | "win";
  amount: number;
  label?: string;
  cls: string;
  delay: number;
  top?: number;
  popDelay?: number;
}) {
  const cols = chipsFor(amount);
  const style = { ["--sd"]: `${delay}s`, ...(top !== undefined ? { top: `calc(${top} * var(--u))` } : {}) } as CSSProperties;
  return (
    <div className={`bj-stack ${kind} ${cls}`} style={style}>
      <div className="bj-cols">
        {cols.map((col, ci) => (
          <div key={ci} className="bj-col" style={{ ["--n"]: col.n } as CSSProperties}>
            {Array.from({ length: col.n }).map((_, i) => (
              <i key={i} className="bj-chip" style={{ ["--c"]: col.c, ["--cd"]: col.d, ["--i"]: i } as CSSProperties} />
            ))}
          </div>
        ))}
      </div>
      {label ? (
        <div
          key={label}
          className={`bj-chiplabel${kind === "win" ? " w" : ""}${popDelay !== undefined ? " pop" : ""}`}
          style={popDelay !== undefined ? ({ ["--pdl"]: `${popDelay}s` } as CSSProperties) : undefined}
        >
          {label}
        </div>
      ) : null}
    </div>
  );
}

function CardView({ card, delay = 0, flip = false, from, side = false }: { card?: Card; delay?: number; flip?: boolean; from?: [string, string]; side?: boolean }) {
  const style: CSSProperties = delay ? { animationDelay: `${delay}s` } : {};
  if (from) Object.assign(style, { ["--fx"]: from[0], ["--fy"]: from[1] });
  const slide = !!from;
  if (!card) return <PlayingCard src={CARD_BACK_SRC} className="bj-card bj-back" style={style} />;
  const red = card.s === 1 || card.s === 2;
  return (
    <PlayingCard src={cardSrc(card.r, card.s)} className={`bj-card${flip ? " flip" : ""}${side ? " dbl" : ""}${slide ? " slide" : ""}`} style={{ ...style, color: red ? "#b3261e" : "#1a1a1a" }}>
      <span className="rk">
        {RANKS[card.r]}
        <span className="st">{SUITS[card.s]}</span>
      </span>
      <span className="pip">{SUITS[card.s]}</span>
    </PlayingCard>
  );
}
export default function BlackjackTable({
  limit,
  felt = "green",
  onCash,
  onFinished
}: {
  felt?: FeltKey;
  limit: number;
  onCash: (cash: number) => void;
  onFinished: (d: {
    takeover?: boolean;
    previousOwner?: string | null;
    payout?: number;
    fullPayout?: number;
    money?: number;
  }) => void;
}) {
  const [bet, setBet] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const [settled, setSettled] = useState(true);
  const busyRef = useRef(false);
  const timers = useRef<number[]>([]);

  function clearTimers() {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }
  function later(ms: number, fn: () => void) {
    timers.current.push(window.setTimeout(fn, ms));
  }

  useEffect(() => {
    fetch("/api/game/blackjack", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.inPlay) {
          setView(d);
          // The bet they started with: one hand's stake (before any double), even after a split.
          const first: HandView | undefined = d.hands[0];
          if (first) setBet(String(first.doubled ? first.bet / 2 : first.bet));
        }
      })
      .catch(() => {});
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(body: Record<string, unknown>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/game/blackjack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(String(d.error ?? "That did not work."));
        return;
      }
      clearTimers();
      setView(d);
      if (d.done) {
        // Build the suspense: show the dealer's cards one at a time, and only then the result.
        const n: number = d.dealer?.length ?? 2;
        setSettled(false);
        setShown(1);
        later(450, () => setShown(2));
        for (let k = 3; k <= n; k++) later(450 + (k - 2) * 550, () => setShown(k));
        const end = 450 + Math.max(0, n - 2) * 550 + 500;
        later(end, () => setSettled(true));
        later(end + 350, () => {
          if (typeof d.money === "number") onCash(d.money);
          onFinished(d);
        });
      } else {
        setShown(null);
        setSettled(true);
        if (typeof d.money === "number") onCash(d.money);
      }
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const stake = Number(bet);
  const stakeOk = Number.isSafeInteger(stake) && stake >= 100;

  function deal() {
    if (!stakeOk) return setMessage("The minimum bet is £100.");
    if (stake > limit) return setMessage(`The maximum bet here is ${gbp(limit)}.`);
    clearTimers();
    setView(null);
    setShown(null);
    setSettled(true);
    send({ action: "deal", bet: stake });
  }

  const inPlay = !!view && !view.done;
  const insuring = inPlay && view!.phase === "insurance";
    const myTurn = inPlay && view!.phase === "play";
  const hands = view?.hands ?? [];
  const split = hands.length > 1;
  const crowded = split && hands.some((h) => h.cards.length >= 4);
  const dealerAll = view?.dealer ?? [];
  const dealerCards = view?.done && shown !== null ? dealerAll.slice(0, shown) : dealerAll;
  const showHole = !!view && (view.done ? shown !== null && shown < 2 : view.hidden);
  const dealerTotal = view?.done && shown !== null ? handValue(dealerCards) : (view?.dealerTotal ?? 0);
  const revealing = !!view?.done && !settled;
  const results = revealing ? undefined : view?.results;
  const rd = 0.15;
  const dealerBust = !!view?.done && dealerTotal > 21;

  // Where cards fly in from: the dealer's shoe, top right of the table.
  const fly = (fx: string, fy: string) => ({ ["--fx"]: fx, ["--fy"]: fy }) as CSSProperties;
  const pd = (sec: number) => ({ ["--pd"]: `${sec}s` }) as CSSProperties;

  const dealerOffset = (i: number) => (view?.done ? 0 : i * 0.18);

  return (
    <div>
      <style>{css}</style>

      <div className="bj">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="bj-table" src={feltImage("blackjack", felt)} alt="" draggable={false} />

        {view && (
          <>
            {/* Dealer */}
            <div className="bj-hand dealer" style={{ left: "50%", top: "20%", ...fly("38cqw", "-14cqw") }}>
              <div key={`dt${dealerTotal}`} className={`bj-bubble${dealerBust ? " bad" : ""}`} style={pd(0.3)}>
                {dealerTotal}
              </div>
              {dealerCards.map((c, i) => (
                <CardView key={`d${i}`} card={c} delay={dealerOffset(i)} flip={!!view.done && i === 1} />
              ))}
              {showHole && <CardView key="hole" delay={0.18} />}
            </div>

            {/* Player (one hand, or two after a split) */}
            {hands.map((h, i) => {
              const res = results?.[i];
              const ribbon = res ? RIBBON[res] : null;
              const on = myTurn && split && view.active === i;
              const lost = res === "lose" || res === "bust";
              const profit = res === "blackjack" ? Math.floor(h.bet * 1.5) : res === "win" ? h.bet : 0;
              const tone = res ? (res === "win" || res === "blackjack" ? " win" : res === "push" ? "" : " bad") : "";
              return (
                <div
                  key={i}
                  className={`bj-hand${split ? (crowded ? " sm xs" : " sm") : ""}`}
                  style={{
                    left: split ? (i === 0 ? (crowded ? "70%" : "65%") : crowded ? "30%" : "35%") : "50%",
                    top: split ? "54%" : "55%",
                    ...fly(split ? (i === 0 ? "25cqw" : "52cqw") : "38cqw", split ? "-34cqw" : "-36cqw")
                  }}
                >
                  <div key={`pt${i}-${h.total}`} className={`bj-bubble${tone}${on ? " on" : ""}`} style={pd(split && h.cards.length === 2 ? 0.75 + i * 0.3 : h.cards.length <= 2 ? 0.18 * h.cards.length + 0.25 : 0.3)}>
                    {h.total}
                  </div>
                  {ribbon && (
                    <div className="bj-ribbon" style={{ background: ribbon.bg, animationDelay: `${rd}s` }}>
                      {ribbon.text}
                    </div>
                  )}
                  {h.cards.map((c, j) => (
                    <CardView
                      key={`p${i}-${j}-${c.r}-${c.s}`}
                      card={c}
                      delay={split && h.cards.length === 2 ? (j === 0 ? 0 : 0.4 + i * 0.3) : h.cards.length <= 2 ? j * 0.18 : 0}
                      from={split && i === 1 && j === 0 && h.cards.length === 2 ? ["30cqw", "0cqw"] : undefined}
                      side={h.doubled && j === h.cards.length - 1}
                    />
                  ))}
                  <div className={`bj-chips ${split ? "top" : "side"}`}>
                    <ChipStack
                      kind="bet"
                      amount={h.bet}
                                            label={profit > 0 && !split ? gbp(h.bet + profit) : gbp(h.bet)}
                      cls={lost ? "sweep" : "drop"}
                      delay={lost ? rd + 0.3 : 0}
                      popDelay={profit > 0 && !split ? rd + 0.55 : undefined}
                    />
                    {profit > 0 &&
                      (split ? (
                        <ChipStack kind="win" amount={profit} label={`+${gbp(profit)}`} cls="win" delay={rd + 0.3} />
                      ) : (
                        // The winnings land on top of your own stack.
                        <ChipStack kind="win" amount={profit} cls="win" delay={rd + 0.1} top={4 + 1.6 - colsHeight(profit)} />
                      ))}
                  </div>
                </div>
              );
            })}

            {insuring && (
              <div className="bj-ins">
                <button
                  type="button"
                  className="bj-btn"
                  disabled={busy || (view!.spend ?? view!.money ?? 0) < Math.floor((view!.hands[0]?.bet ?? 0) / 2)}
                  onClick={() => send({ action: "insurance", take: true })}
                >
                  INSURANCE {gbp(Math.floor((view!.hands[0]?.bet ?? 0) / 2))}
                </button>
                <button type="button" className="bj-btn" disabled={busy} onClick={() => send({ action: "insurance", take: false })}>
                  NO INSURANCE
                </button>
                {(view!.spend ?? view!.money ?? 0) < Math.floor((view!.hands[0]?.bet ?? 0) / 2) && (
                  <p className="notice" style={{ margin: "6px 0 0", textAlign: "center" }}>
                    Not enough cash for insurance.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {inPlay ? (
        <div className="bj-actions">
          <button type="button" className="bj-btn" disabled={busy || !myTurn || !view!.canSplit} onClick={() => send({ action: "split" })}>
            SPLIT
          </button>
          <button type="button" className="bj-btn" disabled={busy || !myTurn || !view!.canDouble} onClick={() => send({ action: "double" })}>
            DOUBLE
          </button>
          <button type="button" className="bj-btn" disabled={busy || !myTurn} onClick={() => send({ action: "hit" })}>
            HIT
          </button>
          <button type="button" className="bj-btn" disabled={busy || !myTurn} onClick={() => send({ action: "stand" })}>
            STAND
          </button>
        </div>
      ) : (
        <div className="bj-bet-row">
          <input
            aria-label="Bet"
            inputMode="numeric"
            placeholder="Bet"
            value={commas(bet)}
            disabled={busy}
            onChange={(e) => setBet(e.target.value.replace(/\D/g, ""))}
          />
          <button type="button" className="bj-go" disabled={busy || revealing} onClick={deal}>
            Bet!
          </button>
        </div>
      )}

      {message && (
        <p className="notice" style={{ margin: "8px 10px 0", textAlign: "center" }}>
          {message}
        </p>
      )}

    </div>
  );
}
