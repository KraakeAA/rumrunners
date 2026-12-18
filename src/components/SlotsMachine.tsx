"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CasinoInfoBox from "@/components/CasinoInfoBox";
import { commas } from "@/lib/commas";
import { slotSound } from "@/lib/slotSound";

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
  jackpotHit?: "double" | "triple" | null;
  jackpotPaid?: number;
  pots?: { double: number; triple: number };
  error?: string;
};

type Pots = { double: number; triple: number; city?: string };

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
.sl-wrap { background: radial-gradient(ellipse 90% 34% at 50% 52%, rgba(30,90,58,.5) 0%, rgba(14,32,22,.3) 55%, transparent 100%); }
.sl-head { position: relative; text-align: center; margin-top: 12px; }
.sl-ttl { font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 21px; letter-spacing: 7px; text-indent: 7px; color: #f0dca0; }
.sl-sub { font-family: system-ui, sans-serif; font-size: 9.5px; letter-spacing: 2px; color: #b9ad85; margin-top: 3px; text-transform: uppercase; }
.sl-snd { position: absolute; right: 14px; top: -2px; width: 32px; height: 32px; box-sizing: border-box; border-radius: 50%; border: 1px solid rgba(212,180,106,.5); background: rgba(0,0,0,.35); color: #f0dca0; display: flex; align-items: center; justify-content: center; padding: 0; cursor: pointer; appearance: none; -webkit-appearance: none; }
.sl-snd.off { opacity: .55; color: #a89c78; }
.sl-jps { display: grid; grid-template-columns: 1fr 1.12fr; gap: 9px; margin: 14px 14px 0; }
.sl-jp { position: relative; height: 78px; box-sizing: border-box; border-radius: 15px; border: 1px solid rgba(212,180,106,.45); background: linear-gradient(180deg,#1c1a12,#0d0c08); display: flex; flex-direction: column; align-items: center; justify-content: center; box-shadow: inset 0 1px 0 rgba(255,235,170,.18); }
.sl-jp.grand { border: 1.5px solid #e6c46a; background: linear-gradient(180deg,#2a2210,#100c05); box-shadow: 0 0 16px rgba(230,196,106,.35), inset 0 1px 0 rgba(255,235,170,.35); }
.sl-jp.hit { border: 1.5px solid #fff0b0; background: linear-gradient(180deg,#4a3a12,#1c1405); box-shadow: 0 0 22px rgba(255,214,90,.75), inset 0 1px 0 rgba(255,245,200,.5); animation: slPulse .7s ease-in-out infinite alternate; }
.sl-jtop { display: flex; gap: 2px; height: 20px; }
.sl-jtop img { height: 20px; width: 20px; display: block; }
.sl-jl { font-family: system-ui, sans-serif; font-size: 9.5px; letter-spacing: 2px; color: #c9b982; margin-top: 1px; }
.sl-ja { font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 18px; color: #f6dd8e; line-height: 1.1; text-shadow: 0 1px 2px #000; }
.sl-ja.long { font-size: 15px; }
.sl-tag { position: absolute; top: -8px; left: 50%; transform: translateX(-50%); background: linear-gradient(180deg,#fff0b0,#d9a93a); color: #3a2a06; font-family: system-ui, sans-serif; font-size: 9px; font-weight: 700; letter-spacing: 1.5px; padding: 2px 9px; border-radius: 9px; white-space: nowrap; }
.sl { container-type: inline-size; position: relative; width: calc(100% - 24px); max-width: 440px; margin: 6px auto 0; aspect-ratio: 9 / 10; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.sl-img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; -webkit-mask-image: radial-gradient(ellipse 60% 60% at 50% 50%, #000 72%, transparent 100%); mask-image: radial-gradient(ellipse 60% 60% at 50% 50%, #000 72%, transparent 100%); }
.sl-burst { position: absolute; left: -10%; right: -10%; top: 0; height: 98%; pointer-events: none; background: repeating-conic-gradient(from 0deg at 50% 52%, rgba(255,226,140,.22) 0 7deg, transparent 7deg 14deg); -webkit-mask-image: radial-gradient(ellipse at 50% 52%, #000 22%, transparent 68%); mask-image: radial-gradient(ellipse at 50% 52%, #000 22%, transparent 68%); animation: slBurst .9s ease-out; }
.sl-reel { position: absolute; top: 33.8%; height: 24.4%; width: 20.4%; overflow: hidden; border-radius: 1.6cqw; background: transparent; }
.sl-strip { position: absolute; left: 0; right: 0; top: 0; will-change: transform; }
.sl-strip.rest { transform: translateY(0); animation: slSettle .22s ease-out; }
.sl-strip.spin { animation: slSpin .3s linear infinite; filter: blur(1px); }
.sl-cell { height: 9.04cqw; display: block; padding: .5cqw; box-sizing: border-box; overflow: hidden; transition: opacity .2s; }
.sl.won .sl-cell { opacity: .45; }
.sl.won .sl-cell.hit { opacity: 1; }
.sl-cell.hit img { filter: drop-shadow(0 0 1.4cqw #fff3b0) drop-shadow(0 0 3.4cqw #ffb02e); animation: slGlow .55s ease-in-out infinite alternate; }
.sl-cell img { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; filter: drop-shadow(0 .5cqw .5cqw rgba(0,0,0,.45)); }
.sl-shade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(60,30,10,.35), rgba(0,0,0,0) 22%, rgba(0,0,0,0) 78%, rgba(60,30,10,.35)); }
.sl-line { position: absolute; left: 17%; width: 66%; top: 45.8%; height: .6cqw; background: #d8352a; pointer-events: none; z-index: 2; }
.sl-line.win { background: #fff3b0; box-shadow: 0 0 2.6cqw .6cqw rgba(255,230,140,.95); animation: slBlink .5s steps(2) infinite; }
.sl-sign { position: absolute; left: 15.5%; width: 69.5%; top: 12.8%; height: 11.8%; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; }
.sl-sign b { font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 5.2cqw; letter-spacing: .8cqw; text-indent: .8cqw; color: #f0dca0; text-shadow: 0 .3cqw .5cqw #000; line-height: 1.1; }
.sl-sign i { font-family: Georgia, 'Times New Roman', serif; font-style: normal; font-size: 2.7cqw; letter-spacing: 1.9cqw; text-indent: 1.9cqw; color: #c9a64e; margin-top: .6cqw; }
.sl-tray { position: absolute; left: 50%; top: 75.5%; transform: translateX(-50%); font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 5.4cqw; color: #ffe9a0; white-space: nowrap; text-shadow: 0 0 2.6cqw #ffb02e, 0 .5cqw .8cqw #000; pointer-events: none; z-index: 3; }
.sl-tray.close { color: #c9bd98; font-size: 4.2cqw; letter-spacing: .5cqw; text-shadow: 0 .4cqw .6cqw #000; }
.sl-coin { position: absolute; width: 3.8cqw; height: 3.8cqw; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff3b0, #e0b040 55%, #8a6d2b); border: 1px solid #6b5120; box-shadow: 0 1px 2px #000; pointer-events: none; z-index: 3; animation: slCoin .5s ease-out both; }
.sl-disp { position: absolute; top: 63.4%; height: 7.6%; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; background: transparent; border: 0; border-radius: 1cqw; padding: 0; appearance: none; -webkit-appearance: none; }
.sl-disp .t { font-family: system-ui, sans-serif; font-size: 2.2cqw; line-height: 1; color: #9d9270; letter-spacing: .55cqw; text-indent: .55cqw; }
.sl-disp .n { font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 3.9cqw; line-height: 1; color: #f0dca0; margin-top: .9cqw; white-space: nowrap; }
.sl-disp.win .n { color: #c9bd98; }
.sl-disp.win.on .n { color: #ffe27a; text-shadow: 0 0 2cqw #ffb02e; }
.sl-ctl { margin: -6px 14px 0; padding: 12px 12px 14px; border-radius: 24px; background: linear-gradient(180deg, rgba(26,32,26,.95), rgba(10,13,10,.98)); border: 1px solid rgba(240,220,160,.35); box-shadow: 0 10px 30px rgba(0,0,0,.55); position: relative; z-index: 4; font-family: system-ui, sans-serif; }
.sl-betrow { display: flex; align-items: center; justify-content: space-between; }
.sl-bmid { text-align: center; flex: 1; min-width: 0; }
.sl-bsub { font-size: 9.5px; letter-spacing: 2px; color: #b9ad85; }
.sl-bv { appearance: none; -webkit-appearance: none; background: none; border: 0; padding: 0; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 24px; line-height: 1.15; color: #f1e8d3; cursor: pointer; max-width: 100%; }
.sl-bv.long { font-size: 18px; }
.sl-bin { width: 100%; box-sizing: border-box; background: transparent; border: 0; border-bottom: 1px solid rgba(212,180,106,.5); color: #f1e8d3; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 22px; text-align: center; outline: 0; padding: 0; }
.sl-rb { appearance: none; -webkit-appearance: none; box-sizing: border-box; border-radius: 50%; border: 1px solid rgba(212,180,106,.5); background: rgba(0,0,0,.35); color: #f0dca0; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; font-family: system-ui, sans-serif; }
.sl-rb.sm { width: 38px; height: 38px; font-size: 23px; flex: none; }
.sl-rb.big { width: 56px; height: 56px; font-size: 11.5px; font-weight: 600; letter-spacing: .5px; background: linear-gradient(180deg, rgba(255,255,255,.07), rgba(0,0,0,.4)); }
.sl-rb.on { background: linear-gradient(180deg,#f6e7b4,#c9a24a); color: #2a1e08; border-color: #f6e7b4; }
.sl-rb:disabled { opacity: .45; cursor: default; }
.sl-rb:active:not(:disabled) { transform: scale(.96); }
.sl-segs { display: grid; grid-template-columns: repeat(4, 1fr); margin-top: 10px; height: 38px; border-radius: 19px; border: 1px solid rgba(212,180,106,.4); background: rgba(0,0,0,.4); padding: 3px; gap: 3px; box-sizing: border-box; }
.sl-seg { appearance: none; -webkit-appearance: none; border: 0; background: transparent; border-radius: 16px; color: #c4b88e; font-family: system-ui, sans-serif; font-size: 13.5px; font-weight: 600; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
.sl-seg.on { background: linear-gradient(180deg,#f6e7b4,#c9a24a); color: #2a1e08; }
.sl-seg:disabled { opacity: .5; cursor: default; }
.sl-act { display: flex; align-items: center; justify-content: space-between; margin-top: 14px; padding: 0 8px; }
.sl-spinwrap { width: 100px; height: 100px; border-radius: 50%; padding: 5px; box-sizing: border-box; background: conic-gradient(from 200deg,#8a6d2b,#f6e7b4,#a8802f,#f6e7b4,#8a6d2b); box-shadow: 0 0 22px rgba(240,200,100,.45), 0 8px 18px rgba(0,0,0,.6); }
.sl-spin { appearance: none; -webkit-appearance: none; border: 0; width: 100%; height: 100%; border-radius: 50%; background: radial-gradient(circle at 50% 28%,#fff1b8 0%,#e0b650 42%,#a8802f 100%); color: #2a1e08; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 22px; letter-spacing: 4px; text-indent: 4px; display: flex; align-items: center; justify-content: center; box-shadow: inset 0 2px 3px rgba(255,255,255,.7), inset 0 -6px 10px rgba(110,80,20,.55); cursor: pointer; padding: 0; }
.sl-spin.again { font-size: 17px; letter-spacing: 3px; text-indent: 3px; }
.sl-spin:disabled { filter: saturate(.6) brightness(.85); cursor: default; }
.sl-spin:active:not(:disabled) { transform: scale(.97); }
@keyframes slSpin { from { transform: translateY(-72.3cqw); } to { transform: translateY(0); } }
@keyframes slSettle { from { transform: translateY(-9cqw); } to { transform: translateY(0); } }
@keyframes slGlow { from { transform: scale(1); } to { transform: scale(1.08); } }
@keyframes slBlink { 50% { opacity: .35; } }
@keyframes slPulse { from { filter: brightness(1); } to { filter: brightness(1.25); } }
@keyframes slBurst { from { opacity: 0; transform: scale(.85); } to { opacity: 1; transform: scale(1); } }
@keyframes slCoin { from { transform: translateY(-5cqw); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
`;

const COINS: [number, number][] = [
  [38, 88], [43, 91], [48, 87.5], [53, 90.5], [58, 88], [41, 89.5], [46, 92], [51, 88.5], [56, 91.5], [61, 89], [36, 91]
];

const potText = (n: number) => `£${n.toLocaleString("en-GB")}`;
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
  const [pots, setPots] = useState<Pots | null>(null);
  const [sound, setSound] = useState(true);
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
    slotSound.unlock();
    slotSound.click();
    slotSound.startSpin();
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
        slotSound.stopSpin();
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
        if (i === 3) slotSound.stopSpin();
        slotSound.reelStop(i - 1);
        await wait(quick ? 130 : 320);
      }
      setNear(close);
      setResult(data);
      if (data.jackpotHit) slotSound.jackpot(data.jackpotHit === "triple");
      else if (paid) slotSound.win((data.fullPayout ?? data.payout ?? 0) / Math.max(1, stake));
      else if (close) slotSound.near();
      if (data.pots) setPots((p) => ({ ...(p ?? { double: 0, triple: 0 }), ...data.pots }));
      if (typeof data.money === "number") onCash(data.money);
      onPlayed?.({
        takeover: Boolean(data.takeover),
        previousOwner: data.previousOwner ?? null,
        payout: data.payout || 0,
        win: data.fullPayout ?? data.payout ?? 0
      });
    } catch {
      slotSound.stopSpin();
      setMessage("Unable to connect. Please try again.");
      setAuto(false);
      setStopped(3);
    } finally {
      busyRef.current = false;
      setBusy(false);
      setSpins((n) => n + 1);
    }
  }, [limit, onCash, onPlayed]);

  // The sound setting is remembered on this phone. Sound starts on.
  useEffect(() => {
    let on = true;
    try {
      on = window.localStorage.getItem("rr-slots-sound") !== "0";
    } catch {
      // Private browsing can block storage. Sound stays on.
    }
    setSound(on);
    slotSound.setEnabled(on);
    return () => slotSound.stopSpin();
  }, []);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    slotSound.setEnabled(next);
    if (next) {
      slotSound.unlock();
      slotSound.click();
    }
    try {
      window.localStorage.setItem("rr-slots-sound", next ? "1" : "0");
    } catch {
      // Not remembered, that is fine.
    }
  }

  // The jackpot pots: fetched when the page opens, then every so often so other players' bets show up.
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (busyRef.current) return;
      fetch("/api/game/slots/jackpots", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (alive && d && typeof d.double === "number") setPots({ double: d.double, triple: d.triple, city: d.city });
        })
        .catch(() => {});
    };
    load();
    const t = window.setInterval(load, 15000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);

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

  // The biggest bet allowed: the casino's limit, or all your cash if that is less.
  const maxTop = Math.max(0, Math.min(limit, 1_000_000_000_000_000, Math.floor(cash)));
  function maxOut() {
    if (busy) return;
    setBet(maxTop);
  }

  function pick(n: number) {
    if (busy) return;
    setBet(n);
  }

  function commitDraft() {
    const n = parseInt(draft.replace(/\D/g, ""), 10);
    if (Number.isSafeInteger(n) && n >= 1) setBet(Math.min(n, 1_000_000_000_000_000));
    setEditing(false);
  }
    const win = result?.fullPayout ?? result?.payout ?? 0;
  const won = !busy && win > 0;
  const hits = winningReels(result);
  const hitKind = !busy ? result?.jackpotHit ?? null : null;
  const betText = bet > 0 ? gbp(bet) : "£0";
  const city = (pots?.city ?? "").toUpperCase();

  const Pot = ({ kind }: { kind: "double" | "triple" }) => {
    const amount = pots ? pots[kind] : 0;
    const text = pots ? potText(amount) : "£ ···";
    const isHit = hitKind === kind;
    return (
      <div className={`sl-jp${kind === "triple" ? " grand" : ""}${isHit ? " hit" : ""}`}>
        <div className="sl-jtop">
          {Array.from({ length: kind === "triple" ? 3 : 2 }).map((_, k) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={k} src={IMG["7"]} alt="" draggable={false} />
          ))}
        </div>
        <div className="sl-jl">{kind === "triple" ? "TRIPLE SEVEN" : "DOUBLE SEVEN"}</div>
        <div className={`sl-ja${text.length > 13 ? " long" : ""}`}>{text}</div>
        {isHit && <div className="sl-tag">JACKPOT HIT</div>}
      </div>
    );
  };

  return (
    <section className="sl-wrap" style={{ width: "100%", paddingBottom: 12 }}>
      <style>{css}</style>

      <div className="sl-head">
        <button
          type="button"
          className={`sl-snd${sound ? "" : " off"}`}
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? "Sound on. Tap to turn off." : "Sound off. Tap to turn on."}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" fillOpacity=".25" />
            {sound ? (
              <>
                <path d="M15.5 9a4 4 0 0 1 0 6" />
                <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
              </>
            ) : (
              <path d="M16 9.5l5 5M21 9.5l-5 5" />
            )}
          </svg>
        </button>
        <div className="sl-ttl">SLOTS</div>
        <div className="sl-sub">The Speakeasy{city ? ` · ${city}` : ""}</div>
      </div>

      <div className="sl-jps">
        <Pot kind="double" />
        <Pot kind="triple" />
      </div>

      <div className={`sl${won ? " won" : ""}`}>
        {won && <div className="sl-burst" aria-hidden="true" />}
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

        <div className="sl-sign" aria-live="polite">
          <b>RUMRUNNERS</b>
          <i>SLOTS</i>
        </div>

        <div className="sl-disp" style={{ left: "16.4%", width: "31.5%" }}>
          <span className="t">BET</span>
          <span className="n">{betText}</span>
        </div>
        <div className={`sl-disp win${won ? " on" : ""}`} style={{ left: "52%", width: "31.6%" }}>
          <span className="t">WIN</span>
          <span className="n">{won ? gbp(win) : "£0"}</span>
        </div>

        {won && <div className="sl-tray">+{gbp(win)}</div>}
        {!busy && !won && near && <div className="sl-tray close">SO CLOSE!</div>}
        {won &&
          COINS.map(([x, y], k) => (
            <div key={k} className="sl-coin" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${k * 35}ms` }} />
          ))}
      </div>

      <div className="sl-ctl">
        <div className="sl-betrow">
          <button type="button" className="sl-rb sm" disabled={busy} aria-label="Lower the bet" onClick={() => step(-1)}>
            −
          </button>
          <div className="sl-bmid">
            <div className="sl-bsub">BET PER SPIN</div>
            {editing ? (
              <input
                className="sl-bin"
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
            ) : (
              <button
                type="button"
                className={`sl-bv${betText.length > 13 ? " long" : ""}`}
                disabled={busy}
                aria-label={`Bet ${bet}. Tap to type a bet.`}
                onClick={() => {
                  setDraft(bet > 0 ? String(bet) : "");
                  setEditing(true);
                }}
              >
                {betText}
              </button>
            )}
          </div>
          <button type="button" className="sl-rb sm" disabled={busy} aria-label="Raise the bet" onClick={() => step(1)}>
            +
          </button>
        </div>

        <div className="sl-segs">
          <button type="button" className={`sl-seg${bet === 1_000 ? " on" : ""}`} disabled={busy} onClick={() => pick(1_000)}>
            £1k
          </button>
          <button type="button" className={`sl-seg${bet === 10_000 ? " on" : ""}`} disabled={busy} onClick={() => pick(10_000)}>
            £10k
          </button>
          <button type="button" className={`sl-seg${bet === 100_000 ? " on" : ""}`} disabled={busy} onClick={() => pick(100_000)}>
            £100k
          </button>
          <button
            type="button"
            className={`sl-seg${bet > 0 && bet === maxTop && ![1_000, 10_000, 100_000].includes(bet) ? " on" : ""}`}
            disabled={busy}
            onClick={maxOut}
          >
            Max
          </button>
        </div>

        <div className="sl-act">
          <button type="button" className={`sl-rb big${auto ? " on" : ""}`} aria-pressed={auto} onClick={() => setAuto(!auto)}>
            AUTO
          </button>
          <div className="sl-spinwrap">
            <button type="button" className={`sl-spin${result && !busy ? " again" : ""}`} disabled={busy} onClick={play}>
              {result && !busy ? "AGAIN" : "SPIN"}
            </button>
          </div>
          <button type="button" className={`sl-rb big${fast ? " on" : ""}`} aria-pressed={fast} onClick={() => setFast(!fast)}>
            FAST
          </button>
        </div>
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
