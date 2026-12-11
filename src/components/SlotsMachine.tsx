"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CasinoInfoBox from "@/components/CasinoInfoBox";
import { commas } from "@/lib/commas";

type Props = {
  cash: number;
  onCash: (cash: number) => void;
  ownerName?: string | null;
  ownerCrewColor?: string | null;
  wealth?: string | null;
  maxBet?: number;
  onPlayed?: (info: { takeover: boolean; previousOwner: string | null; payout: number; win?: number }) => void;
};

type Result = {
  money?: number;
  bet?: number;
  payout?: number;
  fullPayout?: number;
  reels?: string[];
  multiplier?: number;
  combination?: string;
  takeover?: boolean;
  previousOwner?: string | null;
  error?: string;
};

const IMG: Record<string, string> = {
  "7": "/images/casino/symbols/seven.webp",
  BAR: "/images/casino/symbols/bar.webp",
  "🍒": "/images/casino/symbols/cherries.webp",
  "🍊": "/images/casino/symbols/orange.webp"
};
const SYMBOLS = ["7", "BAR", "🍒", "🍊"];
const STEPS = [
  1, 2, 5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000,
  1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000, 500_000_000,
  1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000, 25_000_000_000, 50_000_000_000, 100_000_000_000,
  250_000_000_000, 500_000_000_000, 1_000_000_000_000, 10_000_000_000_000, 100_000_000_000_000, 1_000_000_000_000_000
];

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const LOOPS = [
  ["7", "🍒", "BAR", "🍊", "7", "🍊", "BAR", "🍒"],
  ["BAR", "🍊", "7", "🍒", "🍊", "BAR", "7", "🍒"],
  ["🍊", "7", "🍒", "BAR", "🍒", "7", "🍊", "BAR"]
];
const rnd = () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

const REEL_LEFT = [17.2, 40.2, 62.4];

const css = `
.sl { container-type: inline-size; position: relative; width: 78%; max-width: 440px; margin: 0 auto; aspect-ratio: 9 / 10; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.sl-img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.sl-reel { position: absolute; top: 33.8%; height: 24.4%; width: 20.4%; overflow: hidden; border-radius: 1.6cqw; background: #f6f3ec; }
.sl-strip { position: absolute; left: 0; right: 0; top: 0; will-change: transform; }
.sl-strip.rest { transform: translateY(-12cqw); animation: slSettle .22s ease-out; }
.sl-strip.spin { animation: slSpin .3s linear infinite; filter: blur(1px); }
.sl-cell { height: 17cqw; display: grid; place-items: center; padding: 1.4cqw; box-sizing: border-box; }
.sl-cell.hit img { filter: drop-shadow(0 0 .8cqw #ff2fc4) drop-shadow(0 0 2cqw #ff2fc4); animation: slGlow .55s ease-in-out infinite alternate; }
.sl-cell img { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; }
.sl-shade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(60,30,10,.45), rgba(0,0,0,0) 24%, rgba(0,0,0,0) 76%, rgba(60,30,10,.45)); }
.sl-marquee { position: absolute; left: 17%; width: 66%; top: 13.5%; height: 11.5%; display: flex; align-items: center; justify-content: center; font-family: system-ui, sans-serif; font-style: italic; font-weight: 800; font-size: 6.4cqw; letter-spacing: .2cqw; color: #f4c63c; text-shadow: 0 .3cqw .6cqw rgba(0,0,0,.8), 0 0 1.6cqw rgba(244,198,60,.45); pointer-events: none; white-space: nowrap; }
.sl-marquee.win { animation: slBlink .45s steps(2) 6; }
.sl-line { position: absolute; left: 17%; width: 66%; top: 45.8%; height: .7cqw; background: rgba(20,10,5,.55); pointer-events: none; z-index: 2; }
.sl-line.win { background: #f4c63c; box-shadow: 0 0 2cqw #f4c63c; animation: slBlink .5s steps(2) infinite; }
.sl-disp { position: absolute; top: 63.4%; height: 8.2%; box-sizing: border-box; display: block; overflow: hidden; background: #0c0503; border: 0; border-radius: 1cqw; padding: 0; appearance: none; -webkit-appearance: none; font-family: ui-monospace, 'Courier New', monospace; }
.sl-disp .t { position: absolute; left: 1.4cqw; top: .6cqw; font-size: 2.2cqw; line-height: 1; color: #a8946a; letter-spacing: .15cqw; font-family: system-ui, sans-serif; }
.sl-disp .n { position: absolute; right: 1.4cqw; bottom: .6cqw; font-size: 5cqw; line-height: 1; font-weight: 700; letter-spacing: 0; }
.sl-disp.bet .n { color: #ff4a3a; text-shadow: 0 0 1.2cqw rgba(255,74,58,.6); }
.sl-disp.win .n { color: #f4c63c; text-shadow: 0 0 1.2cqw rgba(244,198,60,.55); }
.sl-disp.win.on .n { animation: slBlink .45s steps(2) 6; }
.sl-disp.cash .n { color: #6fe08a; text-shadow: 0 0 1.2cqw rgba(111,224,138,.5); }
.sl-disp input { position: absolute; inset: 0; width: 100%; height: 100%; box-sizing: border-box; border: 0; background: #0c0503; color: #ff4a3a; font: inherit; font-size: 5cqw; font-weight: 700; text-align: right; padding: 0 1.4cqw; outline: 0; }
.sl-ctrl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; padding: 6px 14px 0; }
.sl-ctrl .wide { grid-column: span 2; }
.sl-b { appearance: none; -webkit-appearance: none; border: 0; border-radius: 8px; padding: 6px 0; font-size: 12px; font-weight: 700; letter-spacing: .4px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.sl-b:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.sl-b:active:not(:disabled) { transform: scale(.97); }
.sl-b.on { background: linear-gradient(180deg, #f4d77a, #c9a43a); color: #2a1d05; text-shadow: none; }
@keyframes slSpin { from { transform: translateY(-136cqw); } to { transform: translateY(0); } }
@keyframes slSettle { from { transform: translateY(-18.5cqw); } to { transform: translateY(-12cqw); } }
@keyframes slGlow { from { transform: scale(1); } to { transform: scale(1.08); } }
@keyframes slBlink { 50% { opacity: .35; } }
`;

const short = (n: number) =>
  n >= 1e9 ? `${+(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e5 ? `${+(n / 1e3).toFixed(1)}K` : n.toLocaleString("en-GB");

// Which reels made the win, from the combination the game reports.
function winningReels(r: Result | null): boolean[] {
  const none = [false, false, false];
  if (!r || !r.reels || r.reels.length !== 3 || !((r.fullPayout ?? r.payout ?? 0) > 0)) return none;
  switch (r.combination) {
    case "77":
      return [true, true, false];
    case "A 7":
      return [true, false, false];
    case "Two cherries":
      return r.reels.map((x) => x === "🍒");
    default:
      return [true, true, true];
  }
}

function Cell({ s, hit }: { s: string; hit?: boolean }) {
  return (
    <div className={`sl-cell${hit ? " hit" : ""}`}>
      <img src={IMG[s] ?? IMG["7"]} alt="" draggable={false} />
    </div>
  );
}
export default function SlotsMachine({ cash, onCash, ownerName, wealth, maxBet, onPlayed }: Props) {
  const limit = maxBet ?? 1_000_000_000_000_000;
  const [bet, setBet] = useState(0); // starts blank; the player chooses
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(3);
  const [reels, setReels] = useState<string[]>(["7", "BAR", "🍒"]);
  const [around, setAround] = useState<string[][]>([
    ["🍊", "BAR"],
    ["BAR", "7"],
    ["🍊", "🍊"]
  ]);
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState("");
  const [fast, setFast] = useState(false);
  const [auto, setAuto] = useState(false);
  const [spins, setSpins] = useState(0);
  // The first two reels matched but the third did not.
  const [near, setNear] = useState(false);
  const busyRef = useRef(false);
  const live = useRef({ bet, fast, cash, auto });
  live.current = { bet, fast, cash, auto };

  // A reel that is still turning shows a long loop of symbols that scrolls.
  const loops = LOOPS;

  const play = useCallback(async () => {
    if (busyRef.current) return;
    const stake = live.current.bet;
    if (!Number.isSafeInteger(stake) || stake < 100) return setMessage("The minimum bet is £100.");
    if (stake > limit) return setMessage(`The maximum bet here is ${gbp(limit)}.`);
    if (stake > live.current.cash) {
      setAuto(false);
      return setMessage("You do not have enough cash.");
    }

    busyRef.current = true;
    setBusy(true);
    setMessage("");
    setResult(null);
    setNear(false);
    setStopped(0);
    const started = Date.now();
    const quick = live.current.fast;

    try {
      const r = await fetch("/api/game/slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet: stake })
      });
      const data: Result = await r.json().catch(() => ({}));

      if (!r.ok) {
        setMessage(data.error || "The game could not be played.");
        setAuto(false);
        setStopped(3);
        return;
      }

      await wait(Math.max(0, (quick ? 350 : 900) - (Date.now() - started)));
      const final = data.reels && data.reels.length === 3 ? data.reels : ["7", "BAR", "🍒"];
      setReels(final);
      const paid = (data.fullPayout ?? data.payout ?? 0) > 0;
      // Two the same and the third reel still to stop: a bigger pause before it drops.
      const tense = final[0] === final[1];
      const close = tense && !paid && final[2] !== final[0];
      const nextAround = [0, 1, 2].map(() => [rnd(), rnd()]);
      // A near miss shows the matching symbol just above the line on the third reel.
      if (close) nextAround[2][0] = final[0];
      setAround(nextAround);
      for (let i = 1; i <= 3; i++) {
        if (i === 3 && tense) await wait(quick ? 250 : 700);
        setStopped(i);
        await wait(quick ? 130 : 320);
      }
      setNear(close);
      setResult(data);
      if (typeof data.money === "number") onCash(data.money);
      onPlayed?.({
        takeover: Boolean(data.takeover),
        previousOwner: data.previousOwner ?? null,
        payout: data.payout || 0,
        win: data.fullPayout ?? data.payout ?? 0
      });
    } catch {
      setMessage("Unable to connect. Please try again.");
      setAuto(false);
      setStopped(3);
    } finally {
      busyRef.current = false;
      setBusy(false);
      setSpins((n) => n + 1);
    }
  }, [limit, onCash, onPlayed]);

  // Auto spin: after each spin finishes, go again until it is switched off or something goes wrong.
  // play() is kept in a ref so the page re-rendering (cash updates, clocks) can't keep cancelling the timer.
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    if (!auto || busy) return;
    const t = window.setTimeout(() => {
      if (live.current.auto) playRef.current();
    }, live.current.fast ? 350 : 800);
    return () => window.clearTimeout(t);
  }, [auto, busy, spins]);

  function step(dir: 1 | -1) {
    if (busy) return;
    // The buttons climb past the casino's max bet; the spin itself refuses a bet over the limit.
    const cap = 1_000_000_000_000_000;
    if (dir === 1) {
      const next = STEPS.find((s) => s >= 100 && s > bet && s <= cap);
      setBet(next ?? Math.min(cap, bet));
    } else {
      const prev = [...STEPS].reverse().find((s) => s >= 100 && s < bet);
      setBet(prev ?? 100);
    }
  }

  // Half the current bet (never under the £100 minimum).
  function halve() {
    if (busy) return;
    setBet(Math.max(100, Math.floor(bet / 2)));
  }

  // The biggest bet allowed: the casino's limit, or all your cash if that is less.
  function maxOut() {
    if (busy) return;
    const top = Math.min(limit, 1_000_000_000_000_000, Math.floor(cash));
    setBet(Math.max(0, top));
  }

  function commitDraft() {
    const n = parseInt(draft.replace(/\D/g, ""), 10);
    if (Number.isSafeInteger(n) && n >= 1) setBet(Math.min(n, 1_000_000_000_000_000));
    setEditing(false);
  }

  const win = result?.fullPayout ?? result?.payout ?? 0;
  const won = !busy && win > 0;
  const hits = winningReels(result);

  return (
    <section style={{ width: "100%", paddingBottom: 12 }}>
      <style>{css}</style>
      <div className="sl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sl-img" src="/images/casino/slots-machine-emerald.webp" alt="" draggable={false} />

        {[0, 1, 2].map((i) => {
          const spinning = busy && i >= stopped;
          return (
            <div className="sl-reel" key={i} style={{ left: `${REEL_LEFT[i]}%` }}>
              {spinning ? (
                <div className="sl-strip spin" style={{ animationDuration: `${0.3 + i * 0.03}s` }}>
                  {[...loops[i], ...loops[i]].map((s, k) => (
                    <Cell key={k} s={s} />
                  ))}
                </div>
              ) : (
                <div className="sl-strip rest">
                  <Cell s={around[i][0]} />
                  <Cell s={reels[i]} hit={won && hits[i]} />
                  <Cell s={around[i][1]} />
                </div>
              )}
              <div className="sl-shade" />
            </div>
          );
        })}
        <div className={`sl-line${won ? " win" : ""}`} aria-hidden="true" />

        {/* The result, in the empty panel at the top of the machine */}
        <div className={`sl-marquee${won ? " win" : ""}`} aria-live="polite">
          {busy || !result ? "GOOD LUCK!" : won ? gbp(win) : near ? "SO CLOSE!" : "£0"}
        </div>

        {/* Bet: tap to type an amount */}
        {editing ? (
          <div className="sl-disp bet" style={{ left: "16.4%", width: "31.5%" }}>
            <input
              autoFocus
              inputMode="numeric"
              aria-label="Bet"
              value={commas(draft)}
              onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
              onBlur={commitDraft}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitDraft();
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            className="sl-disp bet"
            style={{ left: "16.4%", width: "31.5%", cursor: busy ? "default" : "pointer" }}
            aria-label={`Bet ${bet}. Tap to type a bet.`}
            disabled={busy}
            onClick={() => {
              setDraft(bet > 0 ? String(bet) : "");
              setEditing(true);
            }}
          >
            <span className="t">BET</span>
            <span className="n">{bet > 0 ? short(bet) : ""}</span>
          </button>
        )}

        <div className="sl-disp cash" style={{ left: "52%", width: "31.6%" }}>
          <span className="t">777</span>
          <span className="n">{bet > 0 ? short(bet * 500) : ""}</span>
        </div>
      </div>

      <div className="sl-ctrl">
        <button type="button" className="sl-b" disabled={busy} onClick={halve}>
          HALF
        </button>
        <button type="button" className="sl-b" disabled={busy} onClick={() => step(-1)}>
          BET −
        </button>
        <button type="button" className="sl-b" disabled={busy} onClick={() => step(1)}>
          BET +
        </button>
        <button type="button" className="sl-b" disabled={busy} onClick={maxOut}>
          MAX
        </button>
        <button type="button" className={`sl-b${fast ? " on" : ""}`} aria-pressed={fast} onClick={() => setFast(!fast)}>
          FAST
        </button>
        <button type="button" className={`sl-b${auto ? " on" : ""}`} aria-pressed={auto} onClick={() => setAuto(!auto)}>
          AUTO
        </button>
        <button type="button" className="sl-b wide" disabled={busy} onClick={play}>
          {result && !busy ? "AGAIN" : "SPIN"}
        </button>
      </div>

      {message && (
        <p className="notice" role="alert" style={{ margin: "8px 10px 0", textAlign: "center" }}>
          {message}
        </p>
      )}

      <CasinoInfoBox game="Slots" ownerName={ownerName} limit={limit} wealth={wealth} />
    </section>
  );
}
