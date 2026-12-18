"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  "77": "/images/casino/symbols/seven-double.webp",
  "777": "/images/casino/symbols/seven-triple.webp",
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
  ["7", "🍒", "BAR", "77", "7", "🍊", "BAR", "🍒"],
  ["BAR", "🍊", "7", "🍒", "777", "BAR", "7", "🍒"],
  ["🍊", "7", "🍒", "BAR", "🍒", "77", "🍊", "BAR"]
];
const rnd = () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));


// The machine picture is 964 x 1530 after trimming. Everything live (reels, jackpot numbers, buttons)
// sits over it at these spots, so they scale with the picture on any screen.
const PW = 964;
const PH = 1530;
const OX = 30;
const box = (x0: number, y0: number, x1: number, y1: number) => ({
  left: `${((x0 - OX) / PW) * 100}%`,
  top: `${(y0 / PH) * 100}%`,
  width: `${((x1 - x0) / PW) * 100}%`,
  height: `${((y1 - y0) / PH) * 100}%`
});
const dot = (cx: number, cy: number, r: number) => box(cx - r, cy - r, cx + r, cy + r);

const REELS = [box(193, 563, 388, 836), box(420, 563, 608, 836), box(640, 563, 833, 836)];
const LINE = box(193, 697, 833, 702);
const JP_DOUBLE = box(168, 412, 497, 496);
const JP_TRIPLE = box(535, 412, 866, 496);
const BET_STRIP = box(192, 898, 497, 968);
const WIN_STRIP = box(535, 898, 838, 968);
const BET_BAR = box(278, 1035, 757, 1108);
const MINUS = dot(205, 1067, 44);
const PLUS = dot(823, 1067, 44);
const PILLS = [box(200, 1132, 337, 1188), box(360, 1132, 503, 1188), box(524, 1132, 670, 1188), box(693, 1132, 830, 1188)];
const AUTO = dot(303, 1322, 44);
const FAST = dot(717, 1322, 44);
const SPIN = dot(513, 1320, 90);

const css = `
.sl-wrap { background: radial-gradient(ellipse 90% 40% at 50% 52%, rgba(30,90,58,.45) 0%, rgba(14,32,22,.25) 55%, transparent 100%); }
.sl-title { position: relative; text-align: center; margin: 22px 14px 12px; }
.sl-title b { display: block; font-family: Georgia, 'Times New Roman', serif; font-size: 22px; line-height: 1.05; letter-spacing: 8px; text-indent: 8px; color: #f0dca0; font-weight: 700; }
.sl-title i { display: block; font-style: normal; font-family: system-ui, sans-serif; font-size: 9px; letter-spacing: 2.3px; text-indent: 2.3px; color: #b9ad85; margin-top: 9px; }
.sl { container-type: inline-size; position: relative; width: min(calc(100% - 16px), 440px, calc((100vh - 110px) * 0.63)); width: min(calc(100% - 16px), 440px, calc((100svh - 110px) * 0.63)); min-width: 250px; margin: 6px auto 0; aspect-ratio: 964 / 1530; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.sl-img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.sl-burst { position: absolute; left: -14%; right: -14%; top: 4%; height: 80%; pointer-events: none; background: repeating-conic-gradient(from 0deg at 50% 52%, rgba(255,226,140,.22) 0 7deg, transparent 7deg 14deg); -webkit-mask-image: radial-gradient(ellipse at 50% 52%, #000 22%, transparent 68%); mask-image: radial-gradient(ellipse at 50% 52%, #000 22%, transparent 68%); animation: slBurst .9s ease-out; }
.sl-ab { position: absolute; box-sizing: border-box; }
.sl-jp { display: flex; align-items: center; justify-content: center; gap: 1.2cqw; border-radius: 2.6cqw; overflow: visible; }
.sl-ja { font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 5.6cqw; color: #f6dd8e; line-height: 1; text-shadow: 0 .2cqw .4cqw #000, 0 0 1.6cqw rgba(255,190,70,.35); white-space: nowrap; }
.sl-ja { font-variant-numeric: tabular-nums; transition: color .4s, text-shadow .4s; }
.sl-ja.roll { color: #fff6cf; text-shadow: 0 .2cqw .4cqw #000, 0 0 2.4cqw rgba(255,214,110,.95), 0 0 4.4cqw rgba(255,170,50,.6); animation: slRoll .5s ease-in-out infinite alternate; }
@keyframes slRoll { from { transform: scale(1); } to { transform: scale(1.06); } }
.sl-ja.m { font-size: 4.6cqw; }
.sl-ja.l { font-size: 3.6cqw; }
.sl-jp.max .sl-ja { color: #ffe9a0; text-shadow: 0 .2cqw .4cqw #000, 0 0 2.2cqw rgba(255,200,80,.6); }
.sl-jp.hit { animation: slPulse .7s ease-in-out infinite alternate; box-shadow: 0 0 3.4cqw .8cqw rgba(255,214,90,.8), inset 0 0 2.4cqw rgba(255,230,140,.6); background: rgba(90,66,12,.45); }
.sl-tag { position: absolute; top: -2.7cqw; left: 50%; transform: translateX(-50%); background: linear-gradient(180deg,#fff0b0,#d9a93a); color: #3a2a06; font-family: system-ui, sans-serif; font-size: 2.3cqw; font-weight: 700; letter-spacing: .4cqw; padding: .4cqw 2.2cqw; border-radius: 2cqw; white-space: nowrap; z-index: 3; }
.sl-reel { position: absolute; overflow: hidden; border-radius: 2.6cqw; background: linear-gradient(90deg, #bfa874 0%, #efe2bd 14%, #f6ecd0 50%, #efe2bd 86%, #bfa874 100%); box-shadow: inset 0 0 1.6cqw rgba(60,40,10,.55); }
.sl-strip { position: absolute; left: 0; right: 0; top: 0; will-change: transform; }
.sl-strip.rest { transform: translateY(0); animation: slSettle .22s ease-out; }
.sl-strip.spin { animation: slSpin .3s linear infinite; filter: blur(1px); }
.sl-cell { height: 9.44cqw; display: block; padding: .15cqw; box-sizing: border-box; overflow: hidden; transition: opacity .2s; }
.sl.won .sl-cell { opacity: .45; }
.sl.won .sl-cell.hit { opacity: 1; }
.sl-cell.hit img { filter: drop-shadow(0 0 1.2cqw #fff3b0) drop-shadow(0 0 2.8cqw #ffb02e); animation: slGlow .55s ease-in-out infinite alternate; }
.sl-cell img { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; filter: drop-shadow(0 .4cqw .4cqw rgba(0,0,0,.4)); }
.sl-shade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(50,28,8,.62), rgba(50,28,8,.12) 20%, rgba(0,0,0,0) 34%, rgba(0,0,0,0) 66%, rgba(50,28,8,.12) 80%, rgba(50,28,8,.62)); }
.sl-line { position: absolute; background: #d8352a; pointer-events: none; z-index: 2; border-radius: .3cqw; }
.sl-line.win { background: #fff3b0; box-shadow: 0 0 2.6cqw .6cqw rgba(255,230,140,.95); animation: slBlink .5s steps(2) infinite; }
.sl-disp { display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; border-radius: 1.4cqw; }
.sl-disp .t { font-family: system-ui, sans-serif; font-size: 1.9cqw; line-height: 1; color: #b3a578; letter-spacing: .55cqw; text-indent: .55cqw; }
.sl-disp .n { font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 4cqw; line-height: 1; color: #f0dca0; margin-top: .8cqw; white-space: nowrap; }
.sl-disp .n.m { font-size: 3.2cqw; }
.sl-disp.win .n { color: #c9bd98; }
.sl-disp.win.on .n { color: #ffe27a; text-shadow: 0 0 2cqw #ffb02e; }
.sl-disp.win.near .n { color: #ffcf8a; font-size: 3.2cqw; letter-spacing: .3cqw; }
.sl-hit { position: absolute; box-sizing: border-box; appearance: none; -webkit-appearance: none; background: transparent; border: 0; padding: 0; margin: 0; display: flex; align-items: center; justify-content: center; cursor: pointer; color: #3a2a06; font-family: system-ui, sans-serif; font-weight: 700; -webkit-tap-highlight-color: transparent; }
.sl-hit:disabled { cursor: default; }
.sl-hit.round { border-radius: 50%; }
.sl-hit:active:not(:disabled) { transform: scale(.95); }
.sl-pm { font-family: Georgia, 'Times New Roman', serif; font-size: 7cqw; line-height: 1; font-weight: 700; text-shadow: 0 .2cqw 0 rgba(255,240,180,.7); }
.sl-pill { border-radius: 3cqw; font-size: 3.5cqw; letter-spacing: .1cqw; text-shadow: 0 .2cqw 0 rgba(255,240,180,.7); }
.sl-pill.on, .sl-hit.tog.on { background: radial-gradient(ellipse at 50% 35%, rgba(255,252,215,.75), rgba(255,226,130,.25) 70%); box-shadow: 0 0 2.4cqw rgba(255,235,150,.95), inset 0 0 0 .5cqw #fff6c8; }
.sl-pill:disabled, .sl-hit.tog:disabled, .sl-hit.pmb:disabled { opacity: .6; }
.sl-tog { font-size: 2.3cqw; letter-spacing: .2cqw; text-shadow: 0 .2cqw 0 rgba(255,240,180,.7); }
.sl-spin { font-family: Georgia, 'Times New Roman', serif; font-size: 5.8cqw; letter-spacing: .7cqw; text-indent: .7cqw; text-shadow: 0 .25cqw 0 rgba(255,244,190,.75); }
.sl-spin.again { font-size: 4cqw; letter-spacing: .3cqw; text-indent: .3cqw; }
.sl-spin:disabled { background: rgba(30,18,0,.38); }
.sl-spin:not(:disabled) { animation: slBreath 2.6s ease-in-out infinite; }
.sl-bar { display: flex; flex-direction: column; align-items: center; justify-content: center; }
.sl-bsub { font-family: system-ui, sans-serif; font-size: 1.8cqw; letter-spacing: .5cqw; text-indent: .5cqw; color: #a99c78; line-height: 1; }
.sl-bv { appearance: none; -webkit-appearance: none; background: none; border: 0; padding: 0; margin: .5cqw 0 0; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 4.6cqw; line-height: 1; color: #f1e8d3; cursor: pointer; max-width: 100%; }
.sl-bv.long { font-size: 3.6cqw; }
.sl-bin { width: 80%; box-sizing: border-box; background: transparent; border: 0; border-bottom: 1px solid rgba(212,180,106,.6); color: #f1e8d3; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 16px; text-align: center; outline: 0; padding: 0; margin-top: .5cqw; }
.sl-snd { position: absolute; right: 0; top: -6px; z-index: 5; width: 34px; height: 34px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; padding: 0; border: 1px solid rgba(212,180,106,.5); background: rgba(0,0,0,.5); color: #f0dca0; cursor: pointer; border-radius: 50%; -webkit-tap-highlight-color: transparent; }
.sl-snd.off { opacity: .55; color: #a89c78; }
.sl-snd svg { width: 18px; height: 18px; display: block; }
@keyframes slSpin { from { transform: translateY(-75.5cqw); } to { transform: translateY(0); } }
@keyframes slSettle { from { transform: translateY(-9.44cqw); } to { transform: translateY(0); } }
@keyframes slGlow { from { transform: scale(1); } to { transform: scale(1.08); } }
@keyframes slBlink { 50% { opacity: .35; } }
@keyframes slPulse { from { filter: brightness(1); } to { filter: brightness(1.25); } }
@keyframes slBurst { from { opacity: 0; transform: scale(.85); } to { opacity: 1; transform: scale(1); } }
@keyframes slBreath { 0%, 100% { box-shadow: 0 0 0 rgba(255,230,140,0); } 50% { box-shadow: 0 0 3.2cqw rgba(255,230,140,.55); } }
`;

const potText = (n: number) => `£${n.toLocaleString("en-GB")}`;

// Counts a number up to its new value instead of jumping. A drop (a pot reset after a win) snaps straight to the new value.
// When bets keep arriving, a new target is picked up mid-roll and the number keeps gliding at the same pace (no restart, no stutter).
// Only a big rise lights the number up; small steady ticks just count quietly.
function useCountUp(target: number | null): { value: number | null; rolling: boolean } {
  const [value, setValue] = useState<number | null>(target);
  const [big, setBig] = useState(false);
  const cur = useRef<number | null>(target);
  const rolled = useRef(false);
  useEffect(() => {
    if (target === null) return;
    const from = cur.current;
    if (from === null || target <= from) {
      cur.current = target;
      rolled.current = false;
      setValue(target);
      setBig(false);
      return;
    }
    const gap = target - from;
    const ms = Math.min(3000, 900 + Math.sqrt(gap / Math.max(1, from)) * 6000);
    const smooth = rolled.current;
    let raf = 0;
    const start = performance.now();
    rolled.current = true;
    if (gap / Math.max(1, from) > 0.02) setBig(true);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = smooth ? t : 1 - Math.pow(1 - t, 2);
      const v = t >= 1 ? target : Math.floor(from + gap * eased);
      cur.current = v;
      setValue(v);
      if (t < 1) raf = requestAnimationFrame(step);
      else {
        rolled.current = false;
        setBig(false);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return { value, rolling: big };
}

// Which reels made the win, from the combination the game reports.
function winningReels(r: Result | null): boolean[] {
  const none = [false, false, false];
  if (!r || !r.reels || r.reels.length !== 3 || !((r.fullPayout ?? r.payout ?? 0) > 0)) return none;
  if (r.jackpotHit) return [true, true, true];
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

// The full-screen jackpot celebration: black screen, rays, falling coins and a counting-up prize.
// Tap to skip the count, tap again to collect.
function JackpotCelebration({ kind, amount, onClose }: { kind: "double" | "triple"; amount: number; onClose: () => void }) {
  const [shown, setShown] = useState(0);
  const [done, setDone] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const triple = kind === "triple";

  useEffect(() => {
    try {
      navigator.vibrate?.(triple ? [90, 60, 90, 60, 220] : [90, 60, 160]);
    } catch {
      // Not every phone can buzz.
    }
    const dur = triple ? 3600 : 2600;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(amount * e));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setDone(true);
    };
    raf = requestAnimationFrame(tick);
    const end = window.setTimeout(() => closeRef.current(), 25000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(end);
    };
  }, [amount, triple]);

  const bits = useMemo(
    () =>
      Array.from({ length: triple ? 46 : 32 }, (_, i) => ({
        left: (i * 37 + 11) % 100,
        delay: ((i * 53) % 30) / 10,
        dur: 2.4 + ((i * 29) % 20) / 10,
        size: 13 + ((i * 17) % 15),
        coin: i % 3 !== 0,
        hue: ["#fff3b0", "#e0b040", "#f2e6c4", "#c8372a"][i % 4]
      })),
    [triple]
  );

  function tap() {
    if (!done) {
      setShown(amount);
      setDone(true);
    } else {
      onClose();
    }
  }

  const node = (
    <div className="jc" role="dialog" aria-label={triple ? "Maximum jackpot" : "Mini jackpot"} onClick={tap}>
      <style>{`
.jc { position: fixed; inset: 0; z-index: 400; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; background: radial-gradient(ellipse 80% 55% at 50% 48%, rgba(120,84,12,.45), rgba(0,0,0,.97) 70%), #000; color: #f6dd8e; text-align: center; overflow: hidden; animation: jcFade .45s ease-out both; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.jc-rays { position: absolute; left: 50%; top: 46%; width: 190vmax; height: 190vmax; margin: -95vmax 0 0 -95vmax; pointer-events: none; background: repeating-conic-gradient(from 0deg, rgba(255,214,110,.26) 0 6deg, rgba(255,214,110,0) 6deg 15deg); -webkit-mask-image: radial-gradient(circle, #000 0%, transparent 38%); mask-image: radial-gradient(circle, #000 0%, transparent 38%); animation: jcSpin 28s linear infinite; }
.jc-bit { position: absolute; top: -40px; pointer-events: none; animation: jcFall linear infinite; }
.jc-bit.coin { border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff3b0, #e0b040 55%, #8a6d2b); border: 1px solid #6b5120; box-shadow: 0 0 8px rgba(255,200,80,.6); }
.jc-bit.rect { border-radius: 2px; }
.jc-top { position: relative; font-family: system-ui, sans-serif; font-size: 13px; letter-spacing: 5px; text-indent: 5px; color: #d8c486; animation: jcPop .6s .1s cubic-bezier(.2,1.5,.4,1) both; }
.jc-big { position: relative; margin-top: 6px; font-family: Georgia, 'Times New Roman', serif; font-weight: 800; font-size: min(17vw, 76px); line-height: 1; letter-spacing: .02em; background: linear-gradient(180deg, #fffbe0 0%, #ffe27a 38%, #e0a52a 70%, #a8741a 100%); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-fill-color: transparent; filter: drop-shadow(0 0 16px rgba(255,190,60,.75)) drop-shadow(0 3px 2px #000); animation: jcPop .7s .25s cubic-bezier(.2,1.5,.4,1) both, jcGlow 1.4s 1s ease-in-out infinite alternate; }
.jc-sym { position: relative; margin-top: 18px; width: min(76vw, 360px); filter: drop-shadow(0 0 26px rgba(255,180,50,.85)) drop-shadow(0 6px 6px #000); animation: jcPop .8s .45s cubic-bezier(.2,1.6,.4,1) both, jcFloat 2.2s 1.3s ease-in-out infinite alternate; }
.jc-amt { position: relative; margin-top: 20px; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: min(11.5vw, 52px); line-height: 1; color: #fff3b8; font-variant-numeric: tabular-nums; text-shadow: 0 0 22px rgba(255,190,60,.9), 0 3px 3px #000; animation: jcPop .6s .7s cubic-bezier(.2,1.5,.4,1) both; }
.jc-tap { position: relative; margin-top: 22px; height: 20px; font-family: system-ui, sans-serif; font-size: 12px; letter-spacing: 3px; text-indent: 3px; color: #c9b982; opacity: 0; }
.jc-tap.on { animation: jcBlink 1.2s ease-in-out infinite; }
@keyframes jcFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes jcSpin { to { transform: rotate(360deg); } }
@keyframes jcPop { from { opacity: 0; transform: scale(.25); } to { opacity: 1; transform: scale(1); } }
@keyframes jcGlow { from { filter: drop-shadow(0 0 10px rgba(255,190,60,.55)) drop-shadow(0 3px 2px #000); } to { filter: drop-shadow(0 0 26px rgba(255,210,90,.95)) drop-shadow(0 3px 2px #000); } }
@keyframes jcFloat { from { transform: translateY(-5px) scale(1); } to { transform: translateY(5px) scale(1.04); } }
@keyframes jcBlink { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
@keyframes jcFall { from { transform: translateY(0) rotate(0deg); } to { transform: translateY(112vh) rotate(540deg); } }
`}</style>
      <div className="jc-rays" aria-hidden="true" />
      {bits.map((b, i) => (
        <div
          key={i}
          className={`jc-bit ${b.coin ? "coin" : "rect"}`}
          aria-hidden="true"
          style={{
            left: `${b.left}%`,
            width: b.coin ? b.size : Math.round(b.size * 0.55),
            height: b.coin ? b.size : b.size,
            background: b.coin ? undefined : b.hue,
            animationDuration: `${b.dur}s`,
            animationDelay: `${b.delay}s`
          }}
        />
      ))}
      <div className="jc-top">{triple ? "MAXIMUM" : "MINI"}</div>
      <div className="jc-big">JACKPOT</div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="jc-sym" src={IMG[triple ? "777" : "77"]} alt="" draggable={false} />
      <div className="jc-amt">{potText(shown)}</div>
      <div className={`jc-tap${done ? " on" : ""}`}>TAP TO COLLECT</div>
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(node, document.body);
}

function Cell({ s, hit }: { s: string; hit?: boolean }) {
  return (
    <div className={`sl-cell${hit ? " hit" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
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
  const miniRoll = useCountUp(pots ? pots.double : null);
    const maxRoll = useCountUp(pots ? pots.triple : null);
  const [sound, setSound] = useState(true);
  const [celebrate, setCelebrate] = useState<{ kind: "double" | "triple"; amount: number } | null>(null);
  const jpTimer = useRef<number | undefined>(undefined);
  const winHold = useRef(0);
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
      // A jackpot shows its own big symbol on all three reels.
      const final =
        data.jackpotHit === "triple"
          ? ["777", "777", "777"]
          : data.jackpotHit === "double"
            ? ["77", "77", "77"]
            : data.reels && data.reels.length === 3
              ? data.reels
              : ["7", "BAR", "🍒"];
      setReels(final);
      const paid = (data.fullPayout ?? data.payout ?? 0) > 0;
      // Two the same and the third reel still to stop: a bigger pause before it drops.
      const tense = final[0] === final[1];
      const close = tense && !paid && final[2] !== final[0];
      const nextAround = [0, 1, 2].map(() => [rnd(), rnd()]);
      // A near miss shows the matching symbol just above the line on the third reel.
      if (close) nextAround[2][0] = final[0];
      // Now and then a losing spin lets a 77 or 777 sit just above or below the line on two reels, so it feels like a near thing.
      if (!paid && !close && Math.random() < 0.14) {
        const sym = Math.random() < 0.25 ? "777" : "77";
        const row = Math.random() < 0.5 ? 0 : 1;
        const pair = Math.random() < 0.5 ? [0, 1] : [1, 2];
        for (const r of pair) nextAround[r][row] = sym;
      }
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
      // Any win holds auto spin for a moment so the player can see it.
      winHold.current = paid ? (quick ? 1800 : 2600) : 0;
      if (data.jackpotHit) {
        slotSound.jackpot(data.jackpotHit === "triple");
        // Auto spin stops on a jackpot. The black screen comes up once the reels have shown the win.
        setAuto(false);
        const kind = data.jackpotHit;
        const amount = data.jackpotPaid && data.jackpotPaid > 0 ? data.jackpotPaid : (data.fullPayout ?? data.payout ?? 0);
        window.clearTimeout(jpTimer.current);
        jpTimer.current = window.setTimeout(() => setCelebrate({ kind, amount }), 1300);
      }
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
    return () => {
      slotSound.stopSpin();
      window.clearTimeout(jpTimer.current);
    };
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

  // The jackpot pots: fetched when the page opens, then every few seconds so other players' bets show up.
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
    const t = window.setInterval(load, 8000);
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
    }, (live.current.fast ? 350 : 800) + winHold.current);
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

  const potLen = (t: string) => (t.length > 13 ? "l" : t.length > 10 ? "m" : "");
  const Pot = ({ kind }: { kind: "double" | "triple" }) => {
    const roll = kind === "triple" ? maxRoll : miniRoll;
    const text = pots && roll.value !== null ? potText(roll.value) : "£ ···";
    const isHit = hitKind === kind;
    const triple = kind === "triple";
    return (
      <div className={`sl-ab sl-jp${triple ? " max" : ""}${isHit ? " hit" : ""}`} style={triple ? JP_TRIPLE : JP_DOUBLE}>
        <span className={`sl-ja ${potLen(text)}${roll.rolling ? " roll" : ""}`}>{text}</span>
        {isHit && <div className="sl-tag">JACKPOT HIT</div>}
      </div>
    );
  };

  return (
    <section className="sl-wrap" style={{ width: "100%", paddingBottom: 12 }}>
      <style>{css}</style>

      <div className="sl-title">
        <b>SLOTS</b>
        <i>THE SPEAKEASY{pots?.city ? ` · ${pots.city.toUpperCase()}` : ""}</i>
        <button
          type="button"
          className={`sl-snd${sound ? "" : " off"}`}
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? "Sound on. Tap to turn off." : "Sound off. Tap to turn on."}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" fillOpacity=".3" />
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
      </div>

      <div className={`sl${won ? " won" : ""}`}>
        {won && <div className="sl-burst" aria-hidden="true" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sl-img" src="/images/casino/slots-machine-realistic.webp" alt="" draggable={false} />

        <Pot kind="double" />
        <Pot kind="triple" />

        {[0, 1, 2].map((i) => {
          const spinning = busy && i >= stopped;
          return (
            <div className="sl-reel" key={i} style={REELS[i]}>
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
        <div className={`sl-line${won ? " win" : ""}`} style={LINE} aria-hidden="true" />

        <div className="sl-ab sl-disp" style={BET_STRIP}>
          <span className="t">BET</span>
                    <span className={`n${betText.length > 11 ? " m" : ""}`}>{betText}</span>
        </div>
        <div className={`sl-ab sl-disp win${won ? " on" : ""}${!busy && !won && near ? " near" : ""}`} style={WIN_STRIP} aria-live="polite">
          <span className="t">WIN</span>
          <span className={`n${won && gbp(win).length > 11 ? " m" : ""}`}>{won ? gbp(win) : !busy && near ? "SO CLOSE" : "£0"}</span>
        </div>

        <div className="sl-ab sl-bar" style={BET_BAR}>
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
        <button type="button" className="sl-hit round pmb" style={MINUS} disabled={busy} aria-label="Lower the bet" onClick={() => step(-1)}>
          <span className="sl-pm">−</span>
        </button>
        <button type="button" className="sl-hit round pmb" style={PLUS} disabled={busy} aria-label="Raise the bet" onClick={() => step(1)}>
          <span className="sl-pm">+</span>
        </button>

        <button type="button" className={`sl-hit sl-pill${bet === 1_000 ? " on" : ""}`} style={PILLS[0]} disabled={busy} onClick={() => pick(1_000)}>
          £1k
        </button>
        <button type="button" className={`sl-hit sl-pill${bet === 10_000 ? " on" : ""}`} style={PILLS[1]} disabled={busy} onClick={() => pick(10_000)}>
          £10k
        </button>
        <button type="button" className={`sl-hit sl-pill${bet === 100_000 ? " on" : ""}`} style={PILLS[2]} disabled={busy} onClick={() => pick(100_000)}>
          £100k
        </button>
        <button
          type="button"
          className={`sl-hit sl-pill${bet > 0 && bet === maxTop && ![1_000, 10_000, 100_000].includes(bet) ? " on" : ""}`}
          style={PILLS[3]}
          disabled={busy}
          onClick={maxOut}
        >
          Max
        </button>

        <button type="button" className={`sl-hit round tog sl-tog${auto ? " on" : ""}`} style={AUTO} aria-pressed={auto} onClick={() => setAuto(!auto)}>
          AUTO
        </button>
        <button type="button" className={`sl-hit round sl-spin${result && !busy ? " again" : ""}`} style={SPIN} disabled={busy} onClick={play}>
          {result && !busy ? "AGAIN" : "SPIN"}
        </button>
        <button type="button" className={`sl-hit round tog sl-tog${fast ? " on" : ""}`} style={FAST} aria-pressed={fast} onClick={() => setFast(!fast)}>
          FAST
        </button>

      </div>

      {message && (
        <p className="notice" role="alert" style={{ margin: "8px 10px 0", textAlign: "center" }}>
          {message}
        </p>
      )}

      <div style={{ marginTop: -8 }}>
        <CasinoInfoBox game="Slots" ownerName={ownerName} limit={limit} wealth={wealth} />
      </div>

      {celebrate && <JackpotCelebration kind={celebrate.kind} amount={celebrate.amount} onClose={() => setCelebrate(null)} />}
    </section>
  );
}
