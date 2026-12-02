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
.bj { container-type: inline-size; position: relative; width: 100%; aspect-ratio: 400 / 250; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.bj svg.bj-table { position: absolute; inset: 0; width: 100%; height: 100%; }
.bj-hand { position: absolute; display: flex; transform: translateX(-50%); }
.bj-card { position: relative; width: 12cqw; height: 16.8cqw; border-radius: 1.2cqw; background: #fbf7ec; border: 1px solid #b9ad8a; box-shadow: 0 1px 3px rgba(0,0,0,.55); font-family: Georgia, serif; animation: bjDeal .32s ease-out both; flex-shrink: 0; }
.bj-card + .bj-card { margin-left: -6.6cqw; }
.bj-back { background: repeating-linear-gradient(45deg, #8c2f2f 0 1.2cqw, #6a2020 1.2cqw 2.4cqw); border: 0.6cqw solid #fbf7ec; box-sizing: border-box; }
.bj-card .rk { position: absolute; left: 1cqw; top: .6cqw; font-size: 3.7cqw; font-weight: 700; line-height: 1; text-align: center; }
.bj-card .st { display: block; font-size: 3.2cqw; font-weight: 400; }
.bj-card .pip { position: absolute; right: 1.3cqw; bottom: .5cqw; font-size: 7.5cqw; line-height: 1; }
.bj-bubble { position: absolute; left: -5.5cqw; top: -4.5cqw; width: 9.5cqw; height: 9.5cqw; border-radius: 50%; display: grid; place-items: center; font-size: 5cqw; font-weight: 700; color: #fff; background: radial-gradient(circle at 35% 30%, #7fa5b4, #3d6676); border: 1px solid #1d3540; box-shadow: 0 1px 4px rgba(0,0,0,.6); z-index: 3; transition: background .3s; }
.bj-bubble.on { box-shadow: 0 0 0 .7cqw #e4c04d, 0 1px 4px rgba(0,0,0,.6); }
.bj-bubble.win { background: radial-gradient(circle at 35% 30%, #7cc27c, #2f7a2f); }
.bj-bubble.bad { background: radial-gradient(circle at 35% 30%, #d36a5e, #8c2a22); }
.bj-ribbon { position: absolute; left: -1cqw; top: 3.4cqw; height: 4cqw; padding: 0 1.6cqw 0 5.5cqw; display: flex; align-items: center; font-size: 2.7cqw; font-weight: 700; letter-spacing: .15cqw; color: #fff; z-index: 2; opacity: .92; animation: bjFade .3s ease-out both; font-family: system-ui, sans-serif; }
.bj-bet { position: absolute; left: 50%; transform: translateX(-50%); bottom: -1.4cqw; font-size: 2.8cqw; color: #f7efdb; background: rgba(0,0,0,.55); padding: .2cqw 1.6cqw; border-radius: 3cqw; white-space: nowrap; z-index: 3; }
.bj-actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 8px 6px 0; }
.bj-btn { appearance: none; -webkit-appearance: none; border: 0; border-radius: 10px; padding: 9px 0; font-size: 14px; font-weight: 700; letter-spacing: .5px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.bj-btn:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.bj-btn:active:not(:disabled) { transform: scale(.97); }
.bj-ins { position: absolute; right: 3cqw; top: 6cqw; display: grid; gap: 1.6cqw; width: 38cqw; z-index: 5; }
.bj-ins .bj-btn { padding: 2.2cqw 0; font-size: 3.4cqw; border-radius: 3cqw; }
.bj-bet-row { display: flex; gap: 8px; justify-content: center; align-items: center; padding: 10px 6px 0; }
.bj-bet-row input { width: 52%; height: 32px; box-sizing: border-box; border: 0; border-radius: 6px; padding: 0 10px; font-size: 16px; background: #fff; color: #111; }
.bj-go { appearance: none; -webkit-appearance: none; border: 1px solid #1d4fb8; border-radius: 999px; padding: 6px 16px; font-size: 15px; background: #3b82f6; color: #fff; cursor: pointer; font-family: system-ui, sans-serif; }
.bj-go:disabled { opacity: .55; }
@keyframes bjDeal { from { transform: translate(6cqw, -12cqw) rotate(10deg); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes bjFade { from { opacity: 0; } to { opacity: .92; } }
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

function Table() {
  const chips = ["#c0392b", "#3f9a46", "#3b6fb8", "#cfcfcf", "#e0a63a", "#8a4fc0", "#3b9fb8", "#c0392b"];
  return (
    <svg className="bj-table" viewBox="0 0 400 250" aria-hidden="true">
      <defs>
        <linearGradient id="bjWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6b4d38" />
          <stop offset="1" stopColor="#35241a" />
        </linearGradient>
        <radialGradient id="bjFelt" cx="50%" cy="40%" r="75%">
          <stop offset="0" stopColor="#3f7d58" />
          <stop offset="1" stopColor="#245a3a" />
        </radialGradient>
        <path id="bjArc" d="M104 150 Q200 182 296 150" />
      </defs>

      <path d="M2 22 C2 14 14 6 60 6 L340 6 C386 6 398 14 398 22 C398 150 330 246 200 246 C70 246 2 150 2 22 Z" fill="url(#bjWood)" />
      <path d="M14 22 C14 18 24 12 62 12 L338 12 C376 12 386 18 386 22 C386 142 322 232 200 232 C78 232 14 142 14 22 Z" fill="#e8d3a0" />
      <path d="M26 24 C26 22 34 18 66 18 L334 18 C366 18 374 22 374 24 C374 134 314 220 200 220 C86 220 26 134 26 24 Z" fill="url(#bjFelt)" />
      <path d="M62 80 Q200 190 338 80" fill="none" stroke="#d9c58a" strokeWidth="1" opacity=".8" />

      <text fontSize="10.5" fontWeight="700" fill="#e8d3a0" letterSpacing="1.5" fontFamily="system-ui, sans-serif" opacity=".95">
        <textPath href="#bjArc" startOffset="50%" textAnchor="middle">INSURANCE</textPath>
      </text>
      <text x="200" y="164" fontSize="6.5" fill="#e8d3a0" textAnchor="middle" letterSpacing="1" fontFamily="system-ui, sans-serif" opacity=".85">PAYS 2 TO 1</text>
      <text x="200" y="196" fontSize="6.5" fill="#e8d3a0" textAnchor="middle" letterSpacing="1" fontFamily="system-ui, sans-serif" opacity=".7">BLACKJACK PAYS 3 TO 2</text>

      <rect x="168" y="14" width="64" height="26" rx="2" fill="#2b1f17" stroke="#8a7a58" strokeWidth="1" />
      {chips.map((c, i) => (
        <rect key={i} x={171 + i * 7.6} y="17" width="6" height="20" rx="1" fill={c} />
      ))}

      {[
        [14, 64], [14, 74], [24, 160], [32, 168],
        [386, 64], [386, 74], [376, 160], [368, 168],
        [138, 232], [150, 234], [250, 234], [262, 232]
      ].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="4.6" fill="#241a12" stroke="#c4a96e" strokeWidth="1" />
          <circle cx={x} cy={y} r="2.6" fill="#0d0a07" />
        </g>
      ))}
    </svg>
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
        <Table />

        {view && (
          <>
            {/* Dealer */}
            <div className="bj-hand" style={{ left: "50%", top: "21%" }}>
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
                <div key={i} className="bj-hand" style={{ left: split ? (i === 0 ? "29%" : "71%") : "50%", top: "52%" }}>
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
