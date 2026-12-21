"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import { InfoButton } from "@/components/CasinoInfo";
import { rouletteSound } from "@/lib/rouletteSound";

type Played = { takeover: boolean; previousOwner: string | null; payout: number };

type Bet = { type: string; number?: number; numbers?: number[]; amount: number };
type PlacedChip = { type: string; number?: number; numbers?: number[]; value: number };

// The most chips that can sit on one spot of the table, whatever they are worth.
const MAX_CHIPS_PER_SPOT = 25;

type Spin = {
  result: number;
  win: boolean;
  payout: number;
  bet: number;
  money?: number;
  takeover?: boolean;
  previousOwner?: string | null;
};

const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

// The order of the pockets round a European wheel, starting from zero at the top.
const WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];
const N = WHEEL.length;
const SEG = 360 / N;
const SPIN_MS = 5200;
const FAST_MS = 1700;
const WHEEL_SPEED = 80; // degrees a second while the server answers
const BALL_SPEED = 520; // degrees a second, the other way
const IDLE_SPEED = 9; // degrees a second while nobody is spinning
const HISTORY = 10;

// The chips. Every chip can go on any spot; the table just refuses a bet above the maximum.
const CHIPS = [100, 1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000];
const CHIP_COLOURS: Record<number, string> = {
  100: "#2f5aa8",
  1000: "#7d7d7d",
  10000: "#4e3478",
  100000: "#2a7a45",
  1000000: "#b33a3a",
  10000000: "#0f5a5a",
  100000000: "#a07a1a"
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const short = (n: number) =>
  n >= 1_000_000_000 ? `${+(n / 1_000_000_000).toFixed(1)}b` : n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}m` : n >= 1_000 ? `${+(n / 1_000).toFixed(1)}k` : String(n);

const colourOf = (n: number) => (n === 0 ? "#1b7a3d" : REDS.has(n) ? "#a62020" : "#141414");
const keyOf = (type: string, number?: number, numbers?: number[]) => (type === "number" ? `number:${number}` : numbers ? `${type}:${numbers.join("-")}` : type);

const SERIF = "'Times New Roman', Times, serif";
const SANS = "system-ui, sans-serif";
const GOLD = "#e4c04d";

// ---- The wheel -----------------------------------------------------------------------------
// public/images/casino/roulette-wheel.webp is the bowl and the middle (1024 x 1024). The pockets, the numbers and the ball are
// drawn on top of it in the same units, so every number below is a position measured on that picture.
const C = 512;
const R_CONE = 192; // inside of the pocket ring
const R_POCKET = 240; // where the pockets begin
const R_RIM = 333; // outside of the pocket ring
const R_TRACK = 368; // the ball's track
const R_REST = 292; // the ball in its pocket
const R_NUM = 307; // the numbers

const pt = (r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
};
const arcPath = (r1: number, r2: number, a1: number, a2: number) => {
  const [x1, y1] = pt(r2, a1);
  const [x2, y2] = pt(r2, a2);
  const [x3, y3] = pt(r1, a2);
  const [x4, y4] = pt(r1, a1);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r2} ${r2} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L${x3.toFixed(2)} ${y3.toFixed(2)} A${r1} ${r1} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
};
// All the metal dividers between the pockets, as one path.
const FRETS = Array.from({ length: N }, (_, k) => {
  const a = (k - 0.5) * SEG;
  const [x1, y1] = pt(R_POCKET, a);
  const [x2, y2] = pt(R_RIM, a);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
}).join("");

// ---- The betting board ---------------------------------------------------------------------
// The board in the sliding panel: three rows of numbers, the columns, the dozens and the even-money bets.
const DOZENS = [
  { type: "dozen1", text: "1st 12" },
  { type: "dozen2", text: "2nd 12" },
  { type: "dozen3", text: "3rd 12" }
];
const EVENS: { type: string; text: string; tone?: string }[] = [
  { type: "low", text: "1-18" },
  { type: "even", text: "EVEN" },
  { type: "red", text: "RED", tone: "red" },
  { type: "black", text: "BLACK", tone: "black" },
  { type: "odd", text: "ODD" },
  { type: "high", text: "19-36" }
];

// A casino chip with striped edges, drawn at any size.
function ChipArt({ x, y, r, colour, label, size, lift }: { x: number; y: number; r: number; colour: string; label: string; size: number; lift?: boolean }) {
  const dy = lift ? -8 : 0;
  return (
    <g transform={`translate(0 ${dy})`}>
      <ellipse cx={x + 2} cy={y + r * 0.88 - dy} rx={r * 0.92} ry={r * 0.2} fill="#000" opacity=".4" />
      <circle cx={x} cy={y} r={r} fill={colour} stroke="rgba(0,0,0,.55)" strokeWidth="2" />
      <circle cx={x} cy={y} r={r - r * 0.13} fill="none" stroke="#fff" strokeWidth={r * 0.26} strokeDasharray="2 2" pathLength={32} opacity=".92" />
      <circle cx={x} cy={y} r={r * 0.66} fill={colour} stroke="rgba(255,255,255,.85)" strokeWidth={Math.max(1.5, r * 0.05)} />
      <circle cx={x} cy={y} r={r * 0.66} fill="url(#rlGloss)" />
      <circle cx={x} cy={y} r={r} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="1.5" />
      {label && (
        <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight="700" fill="#fff" stroke="rgba(0,0,0,.55)" strokeWidth={size * 0.14} paintOrder="stroke" fontFamily={SANS}>
          {label}
        </text>
      )}
    </g>
  );
}

const css = `
.rl-title { position: relative; text-align: center; margin: 6px 14px 0; }
.rl-title b { display: block; font-family: Georgia, 'Times New Roman', serif; font-size: 17px; line-height: 1.1; letter-spacing: 6px; text-indent: 6px; color: #f0dca0; font-weight: 700; }
.rl-title i { display: none; font-style: normal; font-family: system-ui, sans-serif; font-size: 9px; letter-spacing: 2.3px; text-indent: 2.3px; color: #b9ad85; margin-top: 9px; }
.rl-snd { position: absolute; right: 0; top: -4px; z-index: 5; width: 28px; height: 28px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; padding: 0; border: 1px solid rgba(212,180,106,.5); background: rgba(0,0,0,.5); color: #f0dca0; cursor: pointer; border-radius: 50%; -webkit-tap-highlight-color: transparent; }
.rl-snd.off { opacity: .55; color: #a89c78; }
.rl-snd svg { width: 15px; height: 15px; display: block; }
.rl-status { display: flex; align-items: center; justify-content: center; gap: 12px; width: 100%; box-sizing: border-box; margin: 2px 0 2px; padding: 0 14px; min-height: 18px; font: italic 600 14px/1.2 Times New Roman, Times, serif; letter-spacing: .6px; color: #ecd9a2; text-shadow: 0 1px 2px rgba(0,0,0,.7); }
.rl-status::before, .rl-status::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(201,164,58,0), #c9a43a); }
.rl-status::after { background: linear-gradient(270deg, rgba(201,164,58,0), #c9a43a); }
.rl-status span { flex: none; max-width: 78%; text-align: center; }
.rl-status.go span { animation: rlfade 1.1s ease-in-out infinite alternate; color: #ffe08a; }
.rl-status.win span { color: #7df09a; }
.rl-status.lose span { color: #f08a80; }
@keyframes rlfade { from { opacity: .55; } to { opacity: 1; } }
.rl-wrap { width: min(calc(100% - 4px), 460px); margin: 0 auto; }
.rl-wheel { width: 100%; aspect-ratio: 1 / 1; filter: drop-shadow(0 10px 14px rgba(0,0,0,.7)); }
.rl-wheel svg, .rl-rail svg { width: 100%; height: 100%; display: block; overflow: visible; }
.rl-last { display: flex; align-items: center; justify-content: center; gap: 5px; margin: 2px 0 5px; }
.rl-last small { font: 700 9px/1 system-ui, sans-serif; letter-spacing: 1.6px; color: #b8944a; margin-right: 3px; }
.rl-last span { width: 23px; height: 23px; border-radius: 50%; box-sizing: border-box; border: 1.5px solid #d6b04a; display: flex; align-items: center; justify-content: center; font: 700 11px/1 system-ui, sans-serif; color: #fff; }
.rl-last span.e { background: #0a140e; border-color: #3a3411; }
.rl-last span.f { box-shadow: 0 0 0 2px #fff6c8, 0 0 8px rgba(255,224,138,.8); }
.rl-wheel .hit, .rl-rail .hit { cursor: pointer; -webkit-tap-highlight-color: transparent; }
.rl-wheel { touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.rl-out { display: grid; gap: 4px; padding: 5px; border-radius: 12px; background: radial-gradient(ellipse at 50% 30%, #1b7040, #0a3b21); border: 2px solid #c9a43a; box-shadow: 0 3px 10px rgba(0,0,0,.6), inset 0 0 14px rgba(0,0,0,.45); }
.rl-out-row { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; }
.rl-ob { position: relative; height: 36px; border-radius: 7px; border: 1.5px solid #d6b04a; background: rgba(0,0,0,.22); color: #f7efdb; cursor: pointer; padding: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.rl-ob b { font: 700 12px/1 Georgia, 'Times New Roman', serif; letter-spacing: .3px; }
.rl-ob small { font: 600 7px/1 system-ui, sans-serif; letter-spacing: .8px; color: #e4c04d; text-transform: uppercase; }
.rl-ob.red { background: linear-gradient(180deg, #c42a2a, #8a1414); }
.rl-ob.black { background: linear-gradient(180deg, #2c2c2c, #0a0a0a); }
.rl-ob.has { border-color: #fff6c8; box-shadow: 0 0 8px rgba(255,236,160,.8); }
.rl-ob:disabled { opacity: .6; cursor: default; }
.rl-ob i { position: absolute; top: -7px; right: -4px; min-width: 20px; height: 20px; padding: 0 3px; box-sizing: border-box; border-radius: 10px; border: 2px dashed #fff; display: flex; align-items: center; justify-content: center; font: 700 10px/1 system-ui, sans-serif; font-style: normal; color: #fff; text-shadow: 0 1px 1px #000; box-shadow: 0 2px 3px rgba(0,0,0,.6); }
.rl-rail { width: 88%; aspect-ratio: 1000 / 150; margin: 5px auto 0; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.rl-rail .off { opacity: .55; pointer-events: none; }
.rl-drawer { position: fixed; left: 0; bottom: 132px; z-index: 30; display: flex; align-items: flex-end; transform: translateX(calc(-100% + 38px)); transition: transform .28s ease; }
.rl-drawer.open { transform: none; }
.rl-drawer-body { opacity: 0; transition: opacity .2s; }
.rl-drawer.open .rl-drawer-body { opacity: 1; }
.rl-drawer-body { width: calc(100vw - 38px); max-width: 640px; box-sizing: border-box; padding: 8px 8px 8px 8px; background: rgba(0,0,0,.55); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); border: 2px solid rgba(138,20,20,.9); border-left: 0; border-radius: 0 14px 0 0; box-shadow: 6px 0 18px rgba(0,0,0,.7); }
.rl-drawer .rl-out { box-shadow: none; background: rgba(8,50,28,.5); }
.rl-tab { flex: none; align-self: center; width: 38px; height: 150px; margin-left: -1px; padding: 0; border: 1px solid rgba(255,130,130,.4); border-left: 0; border-radius: 0 16px 16px 0; background: rgba(150,18,18,.2); color: #fff0d0; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; box-shadow: 3px 0 14px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.28), inset 0 0 14px rgba(255,120,120,.18); -webkit-tap-highlight-color: transparent; }
.rl-tab b { writing-mode: vertical-rl; transform: rotate(180deg); font: 700 13px/1 Georgia, 'Times New Roman', serif; letter-spacing: 4px; text-shadow: 0 1px 3px rgba(0,0,0,.7); }
.rl-tab i { font: 700 10px/1 system-ui, sans-serif; font-style: normal; background: rgba(255,246,200,.92); color: #5a0909; border-radius: 9px; padding: 3px 5px; }
.rl-tab svg { width: 14px; height: 14px; transition: transform .28s; }
.rl-drawer.open .rl-tab svg { transform: rotate(180deg); }
.rl-dock { position: sticky; bottom: 0; z-index: 20; margin: 8px -2px 0; padding: 4px 6px 8px; background: linear-gradient(180deg, rgba(8,10,9,.82), rgba(8,10,9,.97) 22%); border-top: 1px solid rgba(201,164,58,.45); box-shadow: 0 -8px 14px rgba(0,0,0,.55); }
.rl-dock .rl-rail { margin: 2px auto 0; }
.rl-dock .rl-go { margin-top: 2px; gap: 6px; grid-template-columns: 1fr 1fr auto 1fr 1fr; }
.rl-dock .rl-go .rl-pill { height: 36px; font-size: 10px; letter-spacing: .5px; }
.rl-dock .rl-own { margin-top: 8px; }
.rl-bwrow { margin-top: 6px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.rl-bwrow .rl-cell { grid-column: auto; height: 38px; }
.rl-drawer .rl-pills { grid-template-columns: 1fr 1fr; }
.rl-drawer .rl-pills .rl-pill { height: 36px; }
.rl-drawer .rl-rail { width: 100%; margin: 0; }
/* On a desktop the betting table is not a pull-out tab: it sits open under the wheel, always on show. */
@media (min-width: 900px) {
  .rl-drawer { position: static; transform: none; transition: none; display: block; margin: 8px 0 0; }
  .rl-drawer .rl-drawer-body { opacity: 1; width: 100%; max-width: none; padding: 8px; border: 2px solid rgba(138,20,20,.9); border-radius: 14px; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
  .rl-drawer .rl-rail { width: 72%; margin: 5px auto 0; }
  .rl-tab { display: none; }
}
.rl-scroll { overflow: visible; border-radius: 6px; }
.rl-scroll::-webkit-scrollbar { width: 0; height: 0; }
.rl-scroll { scrollbar-width: none; }
.rl-board { position: relative; display: grid; grid-template-columns: 24px repeat(12, 1fr) 24px; grid-auto-rows: 34px; gap: 3px; }
.rl-board .rl-bc { font-size: 12px; }
.rl-board .rl-bc.col { font-size: 10px; }
.rl-board .rl-bc.side { font-size: 10px; letter-spacing: .3px; }
.rl-board .rl-bc i { min-width: 19px; height: 19px; font-size: 8px; padding: 0 2px; }
.rl-bc { position: relative; padding: 0; border: 1px solid rgba(214,176,74,.85); border-radius: 4px; background: rgba(0,0,0,.25); color: #f7efdb; font: 700 15px/1 'Times New Roman', Times, serif; cursor: pointer; display: flex; align-items: center; justify-content: center; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.rl-bc.red { background: #a62020; }
.rl-bc.black { background: #151515; }
.rl-bc.zero { background: #1b7a3d; }
.rl-bc.col { font-size: 12px; color: #e4c04d; }
.rl-bc.side { font-size: 11px; letter-spacing: .5px; }

.rl-bc.has { border-color: #fff6c8; box-shadow: 0 0 7px rgba(255,236,160,.85); }
.rl-bc:disabled { opacity: .65; cursor: default; }
.rl-bc i, .rl-sp i { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); min-width: 24px; height: 24px; padding: 0 3px; box-sizing: border-box; border-radius: 12px; border: 2px dashed #fff; display: flex; align-items: center; justify-content: center; font: 700 9px/1 system-ui, sans-serif; font-style: normal; color: #fff; text-shadow: 0 1px 1px #000; box-shadow: 0 1px 4px rgba(0,0,0,.8); z-index: 4; pointer-events: none; }
.rl-sp { position: absolute; transform: translate(-50%, -50%); z-index: 3; padding: 0; border: 0; background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.rl-sp::after { content: ""; position: absolute; top: 50%; left: 50%; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; background: rgba(255,236,160,.55); }
.rl-sp.has::after { display: none; }
.rl-sp:active::after { background: #fff6c8; box-shadow: 0 0 8px #fff6c8; }
.rl-sp:disabled { cursor: default; }
.rl-out-row .rl-pill { height: 36px; border-radius: 8px; font-size: 10px; letter-spacing: .8px; }
.rl-cell { grid-column: span 2; display: flex; align-items: center; justify-content: space-between; padding: 0 9px; height: 36px; border-radius: 8px; box-sizing: border-box; background: linear-gradient(180deg, #050606, #101311); border: 1.5px solid #8a6d1a; }
.rl-cell small { font: 600 8px/1 system-ui, sans-serif; letter-spacing: 1.5px; color: #9a9078; }
.rl-cell b { font: 700 15px/1 Georgia, 'Times New Roman', serif; color: ${GOLD}; white-space: nowrap; }
.rl-cell b.l { font-size: 12px; }
.rl-cell b.xl { font-size: 10px; }
.rl-cell.w b { color: #f1e8d3; }
.rl-cell.w b.on { color: #7df09a; }
.rl-bw { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 6px 0 0; }
.rl-bw > div { border-radius: 10px; padding: 3px 10px; display: flex; align-items: center; justify-content: space-between; background: linear-gradient(180deg, #050606, #101311); border: 1.5px solid #8a6d1a; box-shadow: inset 0 1px 0 rgba(255,224,138,.25), inset 0 0 12px rgba(0,0,0,.8), 0 2px 6px rgba(0,0,0,.6); }
.rl-bw small { display: block; font: 600 9px/1 system-ui, sans-serif; letter-spacing: 2px; color: #9a9078; }
.rl-bw b { display: block; margin: 0; font: 700 18px/1.1 Georgia, 'Times New Roman', serif; color: ${GOLD}; white-space: nowrap; }
.rl-bw b.l { font-size: 15px; }
.rl-bw b.xl { font-size: 12px; }
.rl-bw .w b { color: #f1e8d3; }
.rl-bw .w b.on { color: #7df09a; text-shadow: 0 0 10px rgba(125,240,154,.5); }
.rl-pills { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 6px; }
.rl-pill { height: 30px; border-radius: 15px; border: 1.5px solid #8a6d1a; background: linear-gradient(180deg, #2a261c, #14120d); color: ${GOLD}; font: 700 11px/1 system-ui, sans-serif; letter-spacing: 1.2px; cursor: pointer; padding: 0; box-shadow: inset 0 1px 0 rgba(255,224,138,.25), 0 2px 4px rgba(0,0,0,.5); -webkit-tap-highlight-color: transparent; }
.rl-pill:disabled { opacity: .4; cursor: default; }
.rl-go { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; margin-top: 8px; }
.rl-go .rl-pill { height: 34px; }
.rl-pill.on { background: linear-gradient(180deg, #f6dc7a, #b08418); color: #2a1d02; }
.rl-spin { width: 66px; height: 66px; border-radius: 50%; border: 3px solid #6b4a10; background: radial-gradient(circle at 50% 30%, #fbe48a, #c9a02c 55%, #8a6a14); color: #2a1d02; font: 700 16px/1 Georgia, 'Times New Roman', serif; letter-spacing: 1px; cursor: pointer; padding: 0; box-shadow: 0 0 0 2px #e4c04d, 0 0 0 4px #3a2a08, 0 4px 10px rgba(0,0,0,.7), inset 0 2px 3px rgba(255,255,255,.5); -webkit-tap-highlight-color: transparent; }
.rl-spin:disabled { background: radial-gradient(circle at 50% 30%, #6a6a6a, #3a3a3a); color: #9a9a9a; box-shadow: 0 0 0 3px #5a5a5a, 0 0 0 5px #2a2a2a; cursor: default; }
.rl-own { display: flex; align-items: center; gap: 8px; margin: 8px 0 0; padding: 3px 8px 3px 10px; border-radius: 8px; background: linear-gradient(180deg, #26231e, #191714); border: 1px solid #4a4030; box-shadow: inset 0 1px 0 rgba(244,198,60,.14); }
.rl-own-c { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 0; }
.rl-own-c + .rl-own-c { border-left: 1px solid #3d3a35; }
.rl-own-c small { font: 600 9px/1.3 system-ui, sans-serif; letter-spacing: 1.3px; text-transform: uppercase; color: #b8944a; }
.rl-own-c span { max-width: 100%; font: 600 13px/1.3 Times New Roman, Times, serif; color: #f7efdb; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rl-own-c a { color: #f7efdb; text-decoration: none; border-bottom: 1px solid rgba(247,239,219,.4); }
.rl-i { flex: none; width: 20px; height: 20px; border-radius: 50%; border: 1px solid #c9a43a; background: transparent; color: #d9b45a; font: italic 700 11px Times New Roman, Times, serif; padding: 0; cursor: pointer; line-height: 1; }
`;

export default function RouletteGame({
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
    const [stack, setStack] = useState<PlacedChip[]>([]);
  const [chip, setChip] = useState(1_000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [shown, setShown] = useState<Spin | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [lastStack, setLastStack] = useState<PlacedChip[]>([]);
  const [counted, setCounted] = useState(0);
  const [sound, setSound] = useState(true);
  const [auto, setAuto] = useState(false);
  const [fast, setFast] = useState(false);
  const [ballOn, setBallOn] = useState(false);
  const [open, setOpen] = useState(false);

  const raf = useRef(0);
  const wheelRef = useRef<SVGGElement>(null);
  const ballRef = useRef<SVGGElement>(null);
  const flashCircleRef = useRef<SVGCircleElement>(null);
  const flashTextRef = useRef<SVGTextElement>(null);
  const flashOn = useRef(false);
  const motion = useRef({ w: 0, b: 0, r: R_REST });
  const autoRef = useRef(false);
  const fastRef = useRef(false);
  const aliveRef = useRef(true);
  const autoTimer = useRef(0);
  const spinRef = useRef<((again?: boolean) => void) | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      cancelAnimationFrame(raf.current);
      window.clearTimeout(autoTimer.current);
      rouletteSound.hush();
      releaseBalance();
    };
  }, []);

  // The sound setting is remembered on this phone. Sound starts on.
  useEffect(() => {
    let on = true;
    try {
      on = window.localStorage.getItem("rr-roulette-sound") !== "0";
    } catch {
      // Private browsing can block storage. Sound stays on.
    }
    setSound(on);
    rouletteSound.setEnabled(on);
  }, []);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    rouletteSound.setEnabled(next);
    if (next) {
      rouletteSound.unlock();
      rouletteSound.chip();
    }
    try {
      window.localStorage.setItem("rr-roulette-sound", next ? "1" : "0");
    } catch {
      // Not remembered, that is fine.
    }
  }

  // Bring back the last results from the server, so the history survives a refresh or a new login.
  useEffect(() => {
    let live = true;
    fetch("/api/game/roulette", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (live && d && Array.isArray(d.history)) {
          setHistory((h) => (h.length ? h : (d.history as number[]).slice(0, HISTORY)));
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // With no spin going on the wheel keeps turning slowly, and the ball (once there is one) rides round in its pocket.
  useEffect(() => {
    if (busy) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const m = motion.current;
      m.w += IDLE_SPEED * dt;
      m.b += IDLE_SPEED * dt;
      m.r = R_REST;
      draw();
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, ballOn]);

  // Winnings count up quickly when the result appears.
  useEffect(() => {
    if (!shown) {
      setCounted(0);
      return;
    }
    const target = Math.max(0, shown.payout - shown.bet);
    if (target === 0) {
      setCounted(0);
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
  }, [shown]);

  // Every chip on the table, added up spot by spot.
  const bets: Bet[] = [];
  const biggest: Record<string, number> = {};
  for (const c of stack) {
    const k = keyOf(c.type, c.number, c.numbers);
    const found = bets.find((b) => keyOf(b.type, b.number, b.numbers) === k);
    if (found) found.amount += c.value;
    else bets.push({ type: c.type, number: c.number, numbers: c.numbers, amount: c.value });
    biggest[k] = Math.max(biggest[k] ?? 0, c.value);
  }
  const total = bets.reduce((sum, b) => sum + b.amount, 0);
  const amountOn = (key: string) => {
    const b = bets.find((x) => keyOf(x.type, x.number, x.numbers) === key);
    return b ? b.amount : 0;
  };
  const maxText = limit >= 1_000_000_000_000_000 ? "unlimited" : gbp(limit);

  function place(type: string, number?: number, numbers?: number[]) {
    if (busy) return;
    setMessage("");
    const onSpot = stack.filter((c) => keyOf(c.type, c.number, c.numbers) === keyOf(type, number, numbers)).length;
    if (onSpot >= MAX_CHIPS_PER_SPOT) {
      setMessage(`You can only put ${MAX_CHIPS_PER_SPOT} chips on one spot.`);
      return;
    }
    if (total + chip > limit) {
      setMessage(`The maximum bet here is ${maxText}.`);
      return;
    }
    rouletteSound.unlock();
    rouletteSound.chip();
    setShown(null);
    setStack((prev) => [...prev, { type, number, numbers, value: chip }]);
  }

  function undo() {
    if (busy || stack.length === 0) return;
    rouletteSound.clear();
    setMessage("");
    setShown(null);
    setStack((prev) => prev.slice(0, -1));
  }

  function clearAll() {
    if (busy || stack.length === 0) return;
    rouletteSound.clear();
    setMessage("");
    setShown(null);
    setStack([]);
  }

  function repeatBet() {
    if (busy || lastStack.length === 0) return;
    const again = lastStack.reduce((sum, c) => sum + c.value, 0);
    if (again > limit) {
      setMessage(`The maximum bet here is ${maxText}.`);
      return;
    }
    if (again > cash) {
      setMessage("You can't afford to repeat that bet.");
      return;
    }
    setMessage("");
    rouletteSound.unlock();
    rouletteSound.chip();
    setShown(null);
    setStack(lastStack);
  }

  function doubleUp() {
    if (busy || stack.length === 0) return;
    if (total * 2 > limit) {
      setMessage(`The maximum bet here is ${maxText}.`);
      return;
    }
    if (total * 2 > cash) {
      setMessage("You can't afford to double that bet.");
      return;
    }
    const counts: Record<string, number> = {};
    for (const c of stack) {
      const k = keyOf(c.type, c.number, c.numbers);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    if (Object.values(counts).some((n) => n * 2 > MAX_CHIPS_PER_SPOT)) {
      setMessage(`You can only put ${MAX_CHIPS_PER_SPOT} chips on one spot.`);
      return;
    }
    setMessage("");
    rouletteSound.unlock();
    rouletteSound.chip();
    setShown(null);
    setStack((prev) => [...prev, ...prev]);
  }

  // Put the wheel and the ball where the motion says, without redrawing the whole page.
  function draw() {
    const m = motion.current;
    wheelRef.current?.setAttribute("transform", `rotate(${m.w.toFixed(2)} ${C} ${C})`);
    const [bx, by] = pt(m.r, m.b);
    ballRef.current?.setAttribute("transform", `translate(${bx.toFixed(1)} ${by.toFixed(1)})`);
    // While the ball is running, the middle flashes the number of the pocket it is passing over.
    if (flashOn.current) {
      const k = ((Math.round((m.b - m.w) / SEG) % N) + N) % N;
      const n = WHEEL[k];
      if (flashTextRef.current && flashTextRef.current.textContent !== String(n)) {
        flashTextRef.current.textContent = String(n);
        flashCircleRef.current?.setAttribute("fill", colourOf(n));
      }
    }
  }

  function stopAuto() {
    autoRef.current = false;
    setAuto(false);
    window.clearTimeout(autoTimer.current);
  }

  async function spin(again = false) {
    if (busy) return;
    if (bets.length === 0) {
      setMessage("Pick a chip, open the TABLE tab and tap the board to place a bet.");
      stopAuto();
      return;
    }
    if (total < 100) {
      setMessage("The minimum bet is £100.");
      stopAuto();
      return;
    }
    if (again && total > cash) {
      setMessage("Auto play stopped: you can't afford that bet.");
      stopAuto();
      return;
    }
    rouletteSound.unlock();
    rouletteSound.start();
    rouletteSound.roll((fastRef.current ? FAST_MS : SPIN_MS) / 1000);
    flashOn.current = true;
    setBusy(true);
    setOpen(false);
    setMessage("");
    setLastStack(stack);
    setBallOn(true);
    const spinMs = fastRef.current ? FAST_MS : SPIN_MS;
    // Keep the live balance check from showing the winnings before the ball stops.
    holdBalance(spinMs + 4000);
    setShown(null);

    // The wheel and ball spin freely while the server answers, then the ball slows, drops and settles in the winning pocket.
    const m = motion.current;
    const t0 = Date.now();
    let last = performance.now();
    let phase: "free" | "ease" | "stop" = "free";
    let w0 = 0;
    let dw = 0;
    let kw = 3;
    let b0 = 0;
    let db = 0;
    let kb = 2.4;
    let start = 0;
    let dur = 1;
    let lastIdx = Math.floor((m.b - m.w) / SEG);
    let onDone: (() => void) | null = null;

    const tick = (now: number) => {
      if (phase === "free") {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        m.w += WHEEL_SPEED * dt;
        m.b -= BALL_SPEED * dt;
        m.r += (R_TRACK - m.r) * Math.min(1, dt * 5);
      } else if (phase === "ease") {
        const u = Math.min(1, (now - start) / dur);
        m.w = w0 + dw * (1 - Math.pow(1 - u, kw));
        m.b = b0 - db * (1 - Math.pow(1 - u, kb));
        if (u < 0.5) {
          m.r = R_TRACK;
        } else {
          const s = (u - 0.5) / 0.5;
          let r = R_TRACK - (R_TRACK - R_REST) * s * s;
          if (s > 0.8) r += 9 * ((1 - s) / 0.2) * Math.abs(Math.sin((s - 0.8) * 52));
          m.r = r;
        }
        if (u > 0.55) {
          const idx = Math.floor((m.b - m.w) / SEG);
          if (idx !== lastIdx) {
                        lastIdx = idx;
            rouletteSound.tick();
          }
        }
        if (u >= 1) {
          phase = "stop";
          draw();
          onDone?.();
          return;
        }
      } else {
        return;
      }
      draw();
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);

    let d: (Spin & { error?: string }) | null = null;
    try {
      const r = await fetch("/api/game/roulette", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bets: bets.map((b) => ({ type: b.type, number: b.number, numbers: b.numbers, amount: b.amount })) })
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(String(body.error ?? "That did not work."));
      } else {
        d = body;
      }
    } catch {
      setMessage("Unable to connect. Please try again.");
    }

    if (!d) {
      phase = "stop";
      cancelAnimationFrame(raf.current);
      rouletteSound.stopRoll();
      flashOn.current = false;
      // The ball simply drops into the nearest pocket.
      m.r = R_REST;
      m.b = Math.round((m.b - m.w) / SEG) * SEG + m.w;
      draw();
      releaseBalance();
      stopAuto();
      setBusy(false);
      return;
    }

    // The stake leaves the pocket straight away; the winnings arrive when the ball stops.
    onCash(Math.max(0, cash - total));

    const result = d;
    const target = WHEEL.indexOf(result.result);
    dur = Math.max(spinMs * 0.55, spinMs - (Date.now() - t0));
    // The wheel slows to a gentle stop.
    w0 = m.w;
    kw = 3;
    dw = (WHEEL_SPEED * (dur / 1000)) / kw;
    const wEnd = w0 + dw;
    // The ball runs the other way and must finish exactly over the winning pocket.
    b0 = m.b;
    const targetAngle = target * SEG + wEnd;
    const d0 = (((b0 - targetAngle) % 360) + 360) % 360;
    const wanted = (BALL_SPEED * (dur / 1000)) / 2.4;
    const turns = Math.max(2, Math.round((wanted - d0) / 360));
    db = d0 + turns * 360;
    kb = Math.min(5, Math.max(1.2, (BALL_SPEED * (dur / 1000)) / db));
    start = performance.now();
    onDone = () => {
      // Keep the numbers small: settle the wheel and ball at the same whole turn.
      flashOn.current = false;
      const shift = Math.floor(m.w / 360) * 360;
      m.w -= shift;
      m.b = target * SEG + m.w;
      m.r = R_REST;
      draw();
      rouletteSound.drop();
      setShown(result);
      setHistory((h) => [result.result, ...h].slice(0, HISTORY));
      if (typeof result.money === "number") onCash(result.money);
      releaseBalance();
      // The croupier calls the number, then the win or lose sound.
      rouletteSound.say(result.result, REDS.has(result.result));
      if (result.payout - result.bet > 0) rouletteSound.win(result.payout / Math.max(1, result.bet));
      else if (result.payout < result.bet) rouletteSound.lose();
      onPlayed?.({
        takeover: Boolean(result.takeover),
        previousOwner: result.previousOwner ?? null,
        payout: result.payout ?? 0
      });
      setBusy(false);
      if (autoRef.current && aliveRef.current) {
        window.clearTimeout(autoTimer.current);
        autoTimer.current = window.setTimeout(() => {
          if (autoRef.current && aliveRef.current) spinRef.current?.(true);
        }, fastRef.current ? 900 : 3200);
      }
    };
    phase = "ease";
  }
  // Auto play calls the newest version of spin, so it always sees the current bets and balance.
  useEffect(() => {
    spinRef.current = spin;
  });

  function toggleAuto() {
    rouletteSound.unlock();
    if (autoRef.current) {
      stopAuto();
      return;
    }
    autoRef.current = true;
    setAuto(true);
    if (!busy) void spin(true);
  }

  function toggleFast() {
    fastRef.current = !fast;
    setFast(!fast);
  }

  const landed = shown ? shown.result : null;
  const net = shown ? shown.payout - shown.bet : 0;
  const hubNumber = busy ? null : shown ? shown.result : history[0] ?? null;
  const redWord = (n: number) => (n === 0 ? "Zero" : `${n} ${REDS.has(n) ? "Red" : "Black"}`);

  // The croupier speaks.
  let status = "Place your bets, please";
  let statusKind = "";
  if (busy) {
    status = "No more bets, please";
    statusKind = "go";
  } else if (shown) {
    status = `${redWord(shown.result)}. ${net > 0 ? `You won ${gbp(net)}` : net < 0 ? `You lost ${gbp(-net)}` : "Bet returned"}`;
    statusKind = net > 0 ? "win" : net < 0 ? "lose" : "";
  } else if (total > 0) {
    status = `${gbp(total)} on the table. Spin when ready`;
  }

  const sizeClass = (s: string) => (s.length > 16 ? "xl" : s.length > 12 ? "l" : "");

  return (
    <div style={{ width: "100%", paddingBottom: 12 }}>
      <style>{css}</style>

      <div className="rl-title">
        <b>ROULETTE</b>
        <i>THE SPEAKEASY</i>
        <button
          type="button"
          className={`rl-snd${sound ? "" : " off"}`}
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

      <div className={`rl-status ${statusKind}`} role="status">
        <span>{status}</span>
      </div>
      {message && (
        <p role="alert" className="notice" style={{ margin: "2px 14px 6px", textAlign: "center" }}>
          {message}
        </p>
      )}

      <div className="rl-wrap">
        {/* The wheel */}
        <div className="rl-wheel">
          <svg viewBox="0 0 1024 1024" role="group" aria-label="Roulette wheel">
            <defs>
              <radialGradient id="rlRed" gradientUnits="userSpaceOnUse" cx={C} cy={C} r={R_RIM}>
                <stop offset=".72" stopColor="#e0443f" />
                <stop offset=".86" stopColor="#a81c1c" />
                <stop offset="1" stopColor="#5a0909" />
              </radialGradient>
              <radialGradient id="rlBlack" gradientUnits="userSpaceOnUse" cx={C} cy={C} r={R_RIM}>
                <stop offset=".72" stopColor="#4a4a4a" />
                <stop offset=".86" stopColor="#181818" />
                <stop offset="1" stopColor="#000" />
              </radialGradient>
              <radialGradient id="rlGreen" gradientUnits="userSpaceOnUse" cx={C} cy={C} r={R_RIM}>
                <stop offset=".72" stopColor="#35b365" />
                <stop offset=".86" stopColor="#177a3d" />
                <stop offset="1" stopColor="#09441f" />
              </radialGradient>
              <radialGradient id="rlCone" gradientUnits="userSpaceOnUse" cx={C} cy={C} r={R_POCKET}>
                <stop offset=".78" stopColor="#08150d" />
                <stop offset=".9" stopColor="#1f4a31" />
                <stop offset="1" stopColor="#0a1a10" />
              </radialGradient>
              <radialGradient id="rlShade" gradientUnits="userSpaceOnUse" cx={C} cy={C} r={R_RIM}>
                <stop offset=".72" stopColor="rgba(0,0,0,.5)" />
                <stop offset=".8" stopColor="rgba(0,0,0,0)" />
                <stop offset=".93" stopColor="rgba(0,0,0,0)" />
                <stop offset="1" stopColor="rgba(0,0,0,.55)" />
              </radialGradient>
              <linearGradient id="rlChrome" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset=".5" stopColor="#9a9a9a" />
                <stop offset="1" stopColor="#f2f2f2" />
              </linearGradient>
              <radialGradient id="rlBall" cx=".35" cy=".3" r=".8">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset=".5" stopColor="#e4e4e4" />
                <stop offset="1" stopColor="#8d8d8d" />
              </radialGradient>
              <linearGradient id="rlGlare" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="rgba(255,255,255,.28)" />
                <stop offset=".55" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
              <radialGradient id="rlGloss" cx=".4" cy=".25" r=".9">
                <stop offset="0" stopColor="rgba(255,255,255,.4)" />
                <stop offset=".6" stopColor="rgba(255,255,255,0)" />
              </radialGradient>
              <filter id="rlBlur" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
            </defs>

            <image href="/images/casino/roulette-wheel.webp" x="0" y="0" width="1024" height="1024" pointerEvents="none" />

            {/* The sloped middle of the wheel under the pockets */}
            <circle cx={C} cy={C} r={(R_POCKET + R_CONE) / 2} fill="none" stroke="url(#rlCone)" strokeWidth={R_POCKET - R_CONE} />

            {/* The pockets, the dividers and the numbers turn together */}
            <g ref={wheelRef} transform="rotate(0 512 512)">
              {WHEEL.map((n, k) => {
                const mid = k * SEG;
                const fill = n === 0 ? "url(#rlGreen)" : REDS.has(n) ? "url(#rlRed)" : "url(#rlBlack)";
                const [tx, ty] = pt(R_NUM, mid);
                return (
                  <g key={n}>
                    <path d={arcPath(R_POCKET, R_RIM, mid - SEG / 2, mid + SEG / 2)} fill={fill} />
                                        <text x={tx} y={ty} transform={`rotate(${mid} ${tx} ${ty})`} textAnchor="middle" dominantBaseline="central" fontSize="31" fontWeight="700" fill="#fff" stroke="rgba(0,0,0,.45)" strokeWidth="3" paintOrder="stroke" fontFamily={SERIF}>
                      {n}
                    </text>
                  </g>
                );
              })}
              <path d={FRETS} stroke="#000" strokeOpacity=".55" strokeWidth="5" fill="none" transform="translate(1.5 2)" pointerEvents="none" />
              <path d={FRETS} stroke="#e6e6e6" strokeWidth="3" fill="none" pointerEvents="none" />
              {WHEEL.map((n, k) => {
                const on = amountOn(`number:${n}`) > 0;
                if (!on) return null;
                const [cx, cy] = pt(R_NUM - 6, k * SEG);
                return (
                  <g key={`bet${n}`} pointerEvents="none">
                    <path d={arcPath(R_POCKET + 2, R_RIM - 2, k * SEG - SEG / 2 + 1, k * SEG + SEG / 2 - 1)} fill="rgba(255,236,160,.28)" stroke="#ffe08a" strokeWidth="4" strokeLinejoin="round" />
                    <ChipArt x={cx} y={cy} r={20} colour={CHIP_COLOURS[biggest[`number:${n}`]] ?? "#a07a1a"} label="" size={0} />
                  </g>
                );
              })}
              {landed !== null && !busy && (
                <path d={arcPath(R_POCKET - 2, R_RIM + 2, WHEEL.indexOf(landed) * SEG - SEG / 2, WHEEL.indexOf(landed) * SEG + SEG / 2)} fill="rgba(255,236,160,.22)" stroke="#ffe08a" strokeWidth="6" strokeLinejoin="round" />
              )}
            </g>

            {/* Edges and depth */}
            <circle cx={C} cy={C} r={(R_POCKET + R_RIM) / 2} fill="none" stroke="url(#rlShade)" strokeWidth={R_RIM - R_POCKET} pointerEvents="none" />
            <circle cx={C} cy={C} r={R_POCKET} fill="none" stroke="#c9a43a" strokeWidth="4" pointerEvents="none" />
            <circle cx={C} cy={C} r={R_RIM + 1} fill="none" stroke="url(#rlChrome)" strokeWidth="5" pointerEvents="none" />

            {/* The result, in the middle */}
            <circle cx={C} cy={C} r="76" fill="#04070a" />
            {busy && (
              <g>
                <circle ref={flashCircleRef} cx={C} cy={C} r="62" fill="#141414" stroke="#f6dc7a" strokeWidth="5" />
                <circle cx={C} cy={C} r="62" fill="url(#rlGloss)" />
                <text ref={flashTextRef} x={C} y={C + 2} textAnchor="middle" dominantBaseline="central" fontSize="68" fontWeight="700" fill="#fff" stroke="rgba(0,0,0,.4)" strokeWidth="4" paintOrder="stroke" fontFamily={SERIF} />
              </g>
            )}
            {hubNumber !== null && (
              <g>
                <circle cx={C} cy={C} r="62" fill={colourOf(hubNumber)} stroke="#f6dc7a" strokeWidth="5" />
                <circle cx={C} cy={C} r="62" fill="url(#rlGloss)" />
                <text x={C} y={C + 2} textAnchor="middle" dominantBaseline="central" fontSize="68" fontWeight="700" fill="#fff" stroke="rgba(0,0,0,.4)" strokeWidth="4" paintOrder="stroke" fontFamily={SERIF}>
                  {hubNumber}
                </text>
              </g>
            )}

            <circle key={busy ? "b" : "i"} cx={C} cy={C} r="69" fill="none" stroke={GOLD} strokeWidth="6" strokeLinecap="round" strokeDasharray="70 363" opacity={busy ? 0.9 : 0.55}>
              <animateTransform attributeName="transform" type="rotate" from={`0 ${C} ${C}`} to={`360 ${C} ${C}`} dur={busy ? "0.9s" : "5s"} repeatCount="indefinite" />
            </circle>

            {/* The ball */}
            {ballOn && (
              <g ref={ballRef} transform={`translate(${pt(R_REST, 0)[0]} ${pt(R_REST, 0)[1]})`} pointerEvents="none">
                <ellipse cx="5" cy="7" rx="12" ry="9" fill="#000" opacity=".55" filter="url(#rlBlur)" />
                <circle cx="0" cy="0" r="13" fill="url(#rlBall)" />
                <circle cx="-4" cy="-5" r="3.2" fill="#fff" opacity=".95" />
              </g>
            )}

            {/* Light across the glass */}
            <ellipse cx="400" cy="300" rx="330" ry="190" transform="rotate(-35 400 300)" fill="url(#rlGlare)" pointerEvents="none" opacity=".55" />
          </svg>
        </div>

        {/* The last results */}
        <div className="rl-last" aria-label="Last results">
          <small>LAST</small>
          {Array.from({ length: HISTORY }).map((_, i) => {
            const n = history[i];
            return n === undefined ? (
              <span key={`h${i}`} className="e" />
            ) : (
              <span key={`h${i}-${n}-${history.length}`} className={i === 0 ? "f" : ""} style={{ background: colourOf(n) }}>
                {n}
              </span>
            );
          })}
        </div>

        {/* The table slides out from the left */}
        <div className={`rl-drawer${open ? " open" : ""}`}>
          <div className="rl-drawer-body">
{/* The outside bets */}
            <div className="rl-out">
              <div className="rl-scroll">
                <div className="rl-board">
                  {(() => {
                    const cell = (type: string, num: number | undefined, text: string, cls: string, style: CSSProperties) => {
                      const amount = amountOn(keyOf(type, num));
                      return (
                        <button key={keyOf(type, num)} type="button" className={`rl-bc ${cls}${amount > 0 ? " has" : ""}`} style={style} onClick={() => place(type, num)} disabled={busy} aria-label={text}>
                          <span>{text}</span>
                          {amount > 0 && <i style={{ background: CHIP_COLOURS[biggest[keyOf(type, num)]] ?? "#a07a1a" }}>{short(amount)}</i>}
                        </button>
                      );
                    };
                    // The board lies on its side: the zero on the left, twelve columns of three, the 2:1 bets on the right,
                    // then the dozens and the even-money bets underneath. These work out where the lines between cells are.
                    const CW = "((100% - 87px) / 12)";
                    const colC = (c: number) => `calc(27px + ${c} * (${CW} + 3px) + ${CW} / 2)`;
                    const colE = (c: number) => `calc(27px + ${c} * (${CW} + 3px) - 1.5px)`;
                    const rowC = (r: number) => `${r * 37 + 17}px`;
                    const rowE = (r: number) => `${r * 37 - 1.5}px`;
                    const spot = (type: string, nums: number[], left: string, top: string, w: number, h: number) => {
                      const key = keyOf(type, undefined, nums);
                      const amount = amountOn(key);
                      return (
                        <button key={key} type="button" className={`rl-sp${amount > 0 ? " has" : ""}`} style={{ left, top, width: w, height: h }} onClick={() => place(type, undefined, nums)} disabled={busy} aria-label={`${type} ${nums.join(", ")}`}>
                          {amount > 0 && <i style={{ background: CHIP_COLOURS[biggest[key]] ?? "#a07a1a" }}>{short(amount)}</i>}
                        </button>
                      );
                    };
                    const out: ReactElement[] = [cell("number", 0, "0", "zero", { gridColumn: 1, gridRow: "1 / span 3" })];
                    // Number n sits in column c, and the 3s are on the top row, the 1s on the bottom.
                    for (let n = 1; n <= 36; n++) {
                      out.push(cell("number", n, String(n), REDS.has(n) ? "red" : "black", { gridColumn: 2 + Math.floor((n - 1) / 3), gridRow: 3 - ((n - 1) % 3) }));
                    }
                    for (let k = 0; k < 3; k++) out.push(cell(`col${k + 1}`, undefined, "2:1", "col", { gridColumn: 14, gridRow: 3 - k }));
                    DOZENS.forEach((d, di) => out.push(cell(d.type, undefined, d.text, "side", { gridColumn: `${2 + di * 4} / span 4`, gridRow: 4 })));
                    EVENS.forEach((e, ei) => out.push(cell(e.type, undefined, e.text, `side ${e.tone ?? ""}`, { gridColumn: `${2 + ei * 2} / span 2`, gridRow: 5 })));
                    // Next to the zero
                    for (let k = 0; k < 3; k++) out.push(spot("split", [0, k + 1], colE(0), rowC(2 - k), 8, 26));
                    out.push(spot("street", [0, 1, 2], colE(0), rowE(2), 10, 10));
                    out.push(spot("street", [0, 2, 3], colE(0), rowE(1), 10, 10));
                    for (let c = 0; c < 12; c++) {
                      // Three numbers in a column: the street along the bottom edge.
                      out.push(spot("street", [3 * c + 1, 3 * c + 2, 3 * c + 3], colC(c), rowE(3), 16, 10));
                      // Two numbers one above the other.
                      for (let k = 1; k <= 2; k++) out.push(spot("split", [3 * c + k, 3 * c + k + 1], colC(c), rowE(3 - k), 16, 10));
                      if (c >= 1) {
                        // Side by side with the column before, and the corners and double streets.
                        for (let k = 0; k < 3; k++) out.push(spot("split", [3 * (c - 1) + 1 + k, 3 * c + 1 + k], colE(c), rowC(2 - k), 8, 26));
                        for (let k = 1; k <= 2; k++) {
                          const a = 3 * (c - 1) + k;
                          out.push(spot("corner", [a, a + 1, a + 3, a + 4], colE(c), rowE(3 - k), 10, 10));
                        }
                        out.push(spot("line", [3 * c - 2, 3 * c - 1, 3 * c, 3 * c + 1, 3 * c + 2, 3 * c + 3], colE(c), rowE(3), 10, 10));
                      }
                    }
                    return out;
                  })()}
                </div>
              </div>
              <div className="rl-bwrow">
                <div className="rl-cell">
                  <small>BET</small>
                  <b className={sizeClass(gbp(total))}>{gbp(total)}</b>
                </div>
                <div className="rl-cell w">
                  <small>WIN</small>
                  <b className={`${sizeClass(gbp(counted))}${counted > 0 ? " on" : ""}`}>{gbp(counted)}</b>
                                  </div>
              </div>
              {/* The chips */}
              <div className="rl-rail">
                <svg viewBox="0 0 1000 150" role="group" aria-label="Chips">
                  {CHIPS.map((c, i) => {
                    const x = 71 + i * 143;
                    const on = chip === c;
                    return (
                      <g key={c} className={busy ? "off" : "hit"} role="button" aria-label={`Chip of ${gbp(c)}`} aria-pressed={on} onClick={() => setChip(c)}>
                        <rect x={x - 70} y="4" width="140" height="142" fill="transparent" />
                        {on && <circle cx={x} cy={72} r="70" fill="none" stroke="#fff6c8" strokeWidth="5" opacity=".95" />}
                        <ChipArt x={x} y={80} r={58} colour={CHIP_COLOURS[c]} label={short(c)} size={short(c).length > 3 ? 27 : short(c).length > 2 ? 33 : 38} lift={on} />
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="rl-pills">
                <button type="button" className="rl-pill" onClick={clearAll} disabled={busy || stack.length === 0}>
                  CLEAR
                </button>
                <button type="button" className="rl-pill" onClick={repeatBet} disabled={busy || lastStack.length === 0}>
                  REPEAT
                </button>
              </div>
            </div>

          </div>
          <button type="button" className="rl-tab" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close the betting table" : "Open the betting table"}>
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 1.5L8.5 6 4 10.5" />
            </svg>
            <b>TABLE</b>
            {total > 0 && <i>{short(total)}</i>}
          </button>
        </div>

        <div className="rl-dock">
          <div className="rl-go">
            <button type="button" className={`rl-pill${auto ? " on" : ""}`} onClick={toggleAuto} aria-pressed={auto}>
              AUTO
            </button>
            <button type="button" className={`rl-pill${fast ? " on" : ""}`} onClick={toggleFast} aria-pressed={fast}>
              FAST
            </button>
            <button type="button" className="rl-spin" onClick={() => void spin()} disabled={busy} aria-label="Spin">
              {busy ? "…" : "SPIN"}
            </button>
            <button type="button" className="rl-pill" onClick={undo} disabled={busy || stack.length === 0}>
              UNDO
            </button>
            <button type="button" className="rl-pill" onClick={doubleUp} disabled={busy || stack.length === 0}>
              DOUBLE
            </button>
          </div>
          {/* Who owns the table, the top bet and how rich it is */}
          <div className="rl-own">
            <div className="rl-own-c">
              <small>Owner</small>
              <span>{ownerName ? <a href={`/profile/${encodeURIComponent(ownerName)}`}>{ownerName}</a> : "Rumrunners"}</span>
            </div>
            <div className="rl-own-c">
              <small>Max bet</small>
              <span>{limit >= 1_000_000_000_000_000 ? "No limit" : gbp(limit)}</span>
            </div>
            {wealth ? (
              <div className="rl-own-c">
                <small>Wealth</small>
                <span>{wealth}</span>
              </div>
            ) : null}
            <InfoButton game="Roulette" bare className="rl-i" />
          </div>
        </div>
      </div>
    </div>
  );
}
