"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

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
.bj-hand { --u: 1cqw; position: absolute; display: flex; transform: translateX(-50%); }
.bj-hand.sm { --u: .8cqw; }
.bj-card { position: relative; width: calc(11 * var(--u)); height: calc(15.4 * var(--u)); border-radius: calc(1.1 * var(--u)); background: #fbf7ec; border: 1px solid #b9ad8a; box-shadow: 0 1px 3px rgba(0,0,0,.6); font-family: Georgia, serif; animation: bjDeal .32s ease-out both; flex-shrink: 0; }
.bj-card + .bj-card { margin-left: calc(-6 * var(--u)); }
.bj-back { background: repeating-linear-gradient(45deg, #8c2f2f 0 calc(1.1 * var(--u)), #6a2020 calc(1.1 * var(--u)) calc(2.2 * var(--u))); border: calc(.55 * var(--u)) solid #fbf7ec; box-sizing: border-box; }
.bj-card .rk { position: absolute; left: calc(.9 * var(--u)); top: calc(.5 * var(--u)); font-size: calc(3.4 * var(--u)); font-weight: 700; line-height: 1; text-align: center; }
.bj-card .st { display: block; font-size: calc(2.9 * var(--u)); font-weight: 400; }
.bj-card .pip { position: absolute; right: calc(1.1 * var(--u)); bottom: calc(.4 * var(--u)); font-size: calc(6.8 * var(--u)); line-height: 1; }
.bj-bubble { position: absolute; left: calc(-5 * var(--u)); top: calc(-4 * var(--u)); width: calc(8.6 * var(--u)); height: calc(8.6 * var(--u)); border-radius: 50%; display: grid; place-items: center; font-size: calc(4.4 * var(--u)); font-weight: 700; color: #fff; background: radial-gradient(circle at 35% 30%, #7fa5b4, #3d6676); border: 1px solid #1d3540; box-shadow: 0 1px 4px rgba(0,0,0,.6); z-index: 3; transition: background .3s; font-family: system-ui, sans-serif; }
.bj-bubble.on { box-shadow: 0 0 0 calc(.6 * var(--u)) #e4c04d, 0 1px 4px rgba(0,0,0,.6); }
.bj-bubble.win { background: radial-gradient(circle at 35% 30%, #7cc27c, #2f7a2f); }
.bj-bubble.bad { background: radial-gradient(circle at 35% 30%, #d36a5e, #8c2a22); }
.bj-ribbon { position: absolute; left: calc(-1 * var(--u)); top: calc(3 * var(--u)); height: calc(3.6 * var(--u)); padding: 0 calc(1.4 * var(--u)) 0 calc(5 * var(--u)); display: flex; align-items: center; font-size: calc(2.4 * var(--u)); font-weight: 700; letter-spacing: calc(.15 * var(--u)); color: #fff; z-index: 2; opacity: .94; animation: bjFade .3s ease-out both; font-family: system-ui, sans-serif; }
.bj-bet { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(-1.8 * var(--u)); font-size: calc(2.6 * var(--u)); color: #f7efdb; background: rgba(0,0,0,.6); padding: calc(.2 * var(--u)) calc(1.6 * var(--u)); border-radius: 3cqw; white-space: nowrap; z-index: 3; font-family: system-ui, sans-serif; }
.bj-actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 8px 6px 0; }
.bj-btn { appearance: none; -webkit-appearance: none; border: 0; border-radius: 10px; padding: 9px 0; font-size: 14px; font-weight: 700; letter-spacing: .5px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.bj-btn:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.bj-btn:active:not(:disabled) { transform: scale(.97); }
.bj-ins { position: absolute; left: 7cqw; top: 9cqw; display: grid; gap: 1.4cqw; width: 28cqw; z-index: 5; }
.bj-ins .bj-btn { padding: 1.8cqw 0; font-size: 3.2cqw; border-radius: 2.6cqw; }
.bj-bet-row { display: flex; gap: 8px; justify-content: center; align-items: center; padding: 10px 6px 0; }
.bj-bet-row input { width: 52%; height: 32px; box-sizing: border-box; border: 0; border-radius: 6px; padding: 0 10px; font-size: 16px; background: #fff; color: #111; }
.bj-go { appearance: none; -webkit-appearance: none; border: 1px solid #1d4fb8; border-radius: 999px; padding: 6px 16px; font-size: 15px; background: #3b82f6; color: #fff; cursor: pointer; font-family: system-ui, sans-serif; }
.bj-go:disabled { opacity: .55; }
@keyframes bjDeal { from { transform: translate(6cqw, -12cqw) rotate(10deg); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes bjFade { from { opacity: 0; } to { opacity: .94; } }
`;

function CardView({ card, delay = 0 }: { card?: Card; delay?: number }) {
  const style: CSSProperties = delay ? { animationDelay: `${delay}s` } : {};
  if (!card) return <div className="bj-card bj-back" style={style} />;
  const red = card.s === 1 || card.s === 2;
  return (
    <div className="bj-card" style={{ ...style, color: red ? "#b3261e" : "#1a1a1a" }}>
      <span className="rk">
        {RANKS[card.r]}
        <span className="st">{SUITS[card.s]}</span>
      </span>
      <span className="pip">{SUITS[card.s]}</span>
    </div>
  );
}

export default function BlackjackTable({
  limit,
  onCash,
  onFinished
}: {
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
  const [bet, setBet] = useState("10");
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const busyRef = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    fetch("/api/game/blackjack", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.inPlay) {
          setView(d);
          setBet(String(d.hands.reduce((n: number, h: HandView) => n + (h.doubled ? h.bet / 2 : h.bet), 0)));
        }
      })
      .catch(() => {});
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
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
      setView(d);
      if (d.done) {
        // Let the dealer's cards finish turning over before the balance changes.
        const wait = Math.min(1600, 500 + Math.max(0, (d.dealer?.length ?? 2) - 2) * 400);
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          if (typeof d.money === "number") onCash(d.money);
          onFinished(d);
        }, wait);
      } else if (typeof d.money === "number") {
        onCash(d.money);
      }
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const stake = Number(bet);
  const stakeOk = Number.isSafeInteger(stake) && stake >= 1;

  function deal() {
    if (!stakeOk) return setMessage("Enter a valid whole-number bet.");
    if (stake > limit) return setMessage(`The maximum bet here is ${gbp(limit)}.`);
    setView(null);
    send({ action: "deal", bet: stake });
  }

  const inPlay = !!view && !view.done;
  const insuring = inPlay && view!.phase === "insurance";
  const myTurn = inPlay && view!.phase === "play";
  const hands = view?.hands ?? [];
  const split = hands.length > 1;
  const dealerCards = view?.dealer ?? [];
  const revealDelay = view?.done ? Math.max(0, dealerCards.length - 2) * 0.4 + 0.55 : 0;
  const dealerBust = !!view?.done && (view?.dealerTotal ?? 0) > 21;

  const dealerOffset = (i: number) => (view?.done && i >= 1 ? (i - 1) * 0.4 : i * 0.18);

  return (
    <div>
      <style>{css}</style>

      <div className="bj">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="bj-table" src="/images/casino/blackjack-table.webp" alt="" draggable={false} />

        {view && (
          <>
            {/* Dealer */}
            <div className="bj-hand" style={{ left: "50%", top: "17%" }}>
              <div className={`bj-bubble${dealerBust ? " bad" : ""}`}>{view.dealerTotal}</div>
              {dealerCards.map((c, i) => (
                <CardView key={`d${i}`} card={c} delay={dealerOffset(i)} />
              ))}
              {view.hidden && <CardView key="hole" delay={0.18} />}
            </div>

            {/* Player (one hand, or two after a split) */}
            {hands.map((h, i) => {
              const res = view.results?.[i];
              const ribbon = res ? RIBBON[res] : null;
              const on = myTurn && split && view.active === i;
              const tone = res ? (res === "win" || res === "blackjack" ? " win" : res === "push" ? "" : " bad") : "";
              return (
                <div key={i} className={`bj-hand${split ? " sm" : ""}`} style={{ left: split ? (i === 0 ? "35%" : "65%") : "50%", top: split ? "54%" : "57%" }}>
                  <div className={`bj-bubble${tone}${on ? " on" : ""}`}>{h.total}</div>
                  {ribbon && (
                    <div className="bj-ribbon" style={{ background: ribbon.bg, animationDelay: `${revealDelay}s` }}>
                      {ribbon.text}
                    </div>
                  )}
                  {h.cards.map((c, j) => (
                    <CardView key={`p${i}-${j}`} card={c} delay={j * 0.18} />
                  ))}
                  <div className="bj-bet">
                    {gbp(h.bet)}
                    {h.doubled ? " · doubled" : ""}
                  </div>
                </div>
              );
            })}

            {insuring && (
              <div className="bj-ins">
                <button type="button" className="bj-btn" disabled={busy} onClick={() => send({ action: "insurance", take: true })}>
                  INSURANCE
                </button>
                <button type="button" className="bj-btn" disabled={busy} onClick={() => send({ action: "insurance", take: false })}>
                  NO INSURANCE
                </button>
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
            value={bet}
            disabled={busy}
            onChange={(e) => setBet(e.target.value.replace(/\D/g, ""))}
          />
          <button type="button" className="bj-go" disabled={busy} onClick={deal}>
            Bet!
          </button>
        </div>
      )}

      {message && (
        <p className="notice" style={{ margin: "8px 10px 0", textAlign: "center" }}>
          {message}
        </p>
      )}

      {view?.done && (
        <div
          style={{
            margin: "10px 10px 0",
            padding: "8px 10px",
            borderRadius: 6,
            background: "#403b38",
            textAlign: "center",
            fontSize: 13,
            fontWeight: 700,
            color: (view.fullPayout ?? view.payout ?? 0) >= view.bet && (view.fullPayout ?? 0) > 0 ? "#7fe08f" : "#f0c2b8",
            animation: "bjFade .3s ease-out both",
            animationDelay: `${revealDelay}s`
          }}
        >
          {view.label ?? "Hand over"}
          {(view.fullPayout ?? view.payout) ? ` · you get back ${gbp(view.fullPayout ?? view.payout ?? 0)}` : ""}
        </div>
      )}
    </div>
  );
}
