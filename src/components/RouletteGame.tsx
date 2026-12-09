"use client";

import { useEffect, useRef, useState } from "react";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import { InfoButton } from "@/components/CasinoInfo";

type Played = { takeover: boolean; previousOwner: string | null; payout: number };

type Bet = { type: string; number?: number; amount: number };
type PlacedChip = { type: string; number?: number; value: number };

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
const SPIN_MS = 1400;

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

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const short = (n: number) =>
  n >= 1_000_000_000 ? `${+(n / 1_000_000_000).toFixed(1)}b` : n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}m` : n >= 1_000 ? `${+(n / 1_000).toFixed(1)}k` : String(n);

const colourOf = (n: number) => (n === 0 ? "#1f6b3a" : REDS.has(n) ? "#a31f1f" : "#161616");

const keyOf = (type: string, number?: number) => (type === "number" ? `number:${number}` : type);

// ---- The table picture ------------------------------------------------------------------
// public/images/casino/roulette-table-wide.webp is the whole table in one picture (1400 x 875).
// Every figure below was measured on that picture; the tap areas and chips are laid on top of it.
const TW = 1400;
const TH = 875;

// 12 columns of numbers (3 6 9 ... on the top row) and 3 rows; the zero is on the left, "2 to 1" on the right.
const XC = [181, 272, 358, 446, 532, 618, 704, 790, 876, 962, 1046, 1130, 1213];
const YR = [213, 320, 430, 541];
const ZERO_X = [75, 181];
const TWO_X = [1213, 1328];
// 1st / 2nd / 3rd 12 under the grid, then the six outside bets under those.
const DOZ_X = [172, 521, 878, 1228];
const DOZ_Y = [545, 635];
const OUT_X = [172, 348, 521, 698, 878, 1052, 1228];
const OUT_Y = [637, 745];

// The LAST 10 strip picture (1400 x 228): the centre of each of its ten windows.
const SB_W = 1400;
const SB_H = 228;
const SB_CX = [341, 451, 562, 673, 785, 898, 1008, 1118, 1213, 1301];
const SB_CY = 138;
const SB_COUNT = 10;

// The half-wheel picture above the table (1600 x 900). Its five pockets sit on a circle (measured on the picture):
// the numbers slide round that circle, each one tilted to follow the arch.
const AW = 1600;
const AH = 900;
const ARC = { cx: 799, cy: 901, r: 607, step: 33.2 };
const FREE_SPEED = 30; // pockets per second while the server answers

type P = [number, number];
type Spot = { key: string; type: string; number?: number; label: string; pts: P[] };

const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1]
];

function buildSpots(): Spot[] {
  const spots: Spot[] = [];

  spots.push({ key: "number:0", type: "number", number: 0, label: "Number 0", pts: rect(ZERO_X[0], YR[0], ZERO_X[1], YR[3]) });

  // 1-36: the top row is 3, 6, 9 ... 36, the middle row 2, 5 ... 35 and the bottom row 1, 4 ... 34.
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 12; c++) {
      const n = (c + 1) * 3 - r;
      spots.push({ key: `number:${n}`, type: "number", number: n, label: `Number ${n}`, pts: rect(XC[c], YR[r], XC[c + 1], YR[r + 1]) });
    }
  }

  // 2 to 1 at the end of each row: the top row is column 3 (3, 6 ... 36), the bottom row is column 1.
  ["col3", "col2", "col1"].forEach((t, r) => {
    spots.push({ key: t, type: t, label: `Column ${t.slice(3)}, pays 2 to 1`, pts: rect(TWO_X[0], YR[r], TWO_X[1], YR[r + 1]) });
  });

  ["dozen1", "dozen2", "dozen3"].forEach((t, i) => {
    spots.push({ key: t, type: t, label: `${i + 1}${["st", "nd", "rd"][i]} 12, pays 2 to 1`, pts: rect(DOZ_X[i], DOZ_Y[0], DOZ_X[i + 1], DOZ_Y[1]) });
  });

  const outsideLabels: Record<string, string> = { low: "1-18", even: "Even", red: "Red", black: "Black", odd: "Odd", high: "19-36" };
  ["low", "even", "red", "black", "odd", "high"].forEach((t, i) => {
    spots.push({ key: t, type: t, label: `${outsideLabels[t]}, pays 1 to 1`, pts: rect(OUT_X[i], OUT_Y[0], OUT_X[i + 1], OUT_Y[1]) });
  });

  return spots;
}

const SPOTS = buildSpots();
const centre = (pts: P[]): P => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const pointsAttr = (pts: P[]) => pts.map((p) => `${p[0]},${p[1]}`).join(" ");

const css = `
.rl { container-type: inline-size; position: relative; width: calc(100% + 12px); margin: 0 -6px; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
@media (min-width: 640px) { .rl { width: 100%; max-width: 600px; margin: 0 auto; } }
.rl-board { position: relative; width: 100%; aspect-ratio: ${TW} / ${TH}; margin-top: 4px; }
.rl-board > img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.rl-board > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.rl-arch { position: relative; width: 50%; aspect-ratio: ${AW} / ${AH}; margin: 2px auto 0; }
.rl-arch > img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.rl-arch > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.rl-arch .go { cursor: pointer; -webkit-tap-highlight-color: transparent; }
.rl-sb { position: relative; width: 100%; aspect-ratio: ${SB_W} / ${SB_H}; }
.rl-sb > img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.rl-sb > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.rl-own { display: flex; align-items: center; gap: 8px; margin: 12px 10px 0; padding: 5px 8px 5px 10px; border-radius: 8px; background: linear-gradient(180deg, #26231e, #191714); border: 1px solid #4a4030; box-shadow: inset 0 1px 0 rgba(244,198,60,.14); }
.rl-own-c { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 0; }
.rl-own-c + .rl-own-c { border-left: 1px solid #3d3a35; }
.rl-own-c small { font: 600 9px/1.3 system-ui, sans-serif; letter-spacing: 1.3px; text-transform: uppercase; color: #b8944a; }
.rl-own-c span { max-width: 100%; font: 600 13px/1.3 Times New Roman, Times, serif; color: #f7efdb; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rl-own-c a { color: #f7efdb; text-decoration: none; border-bottom: 1px solid rgba(247,239,219,.4); }
.rl-i { flex: none; width: 20px; height: 20px; border-radius: 50%; border: 1px solid #c9a43a; background: transparent; color: #d9b45a; font: italic 700 11px Times New Roman, Times, serif; padding: 0; cursor: pointer; line-height: 1; }
.rl-slot { min-height: 48px; display: flex; align-items: center; justify-content: center; margin: 4px 0 0; }
.rl-status { display: flex; align-items: center; justify-content: center; gap: 12px; width: 100%; margin: 0; padding: 0 14px; box-sizing: border-box; font: italic 600 16px/1.2 Times New Roman, Times, serif; letter-spacing: .6px; color: #ecd9a2; text-shadow: 0 1px 2px rgba(0,0,0,.7); }
.rl-status::before, .rl-status::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(201,164,58,0), #c9a43a); }
.rl-status::after { background: linear-gradient(270deg, rgba(201,164,58,0), #c9a43a); }
.rl-status.go { animation: rlfade 1.1s ease-in-out infinite alternate; color: #ffe08a; }
@keyframes rlfade { from { opacity: .55; } to { opacity: 1; } }
.rl-res { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 14px; margin: 0 14px; padding: 5px 18px; border-radius: 8px; border: 1px solid rgba(255,255,255,.28); box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 2px 8px rgba(0,0,0,.5); color: #fff; animation: rlpop .3s ease-out; }
.rl-res.win { background: linear-gradient(180deg, #2fb34f, #17802f); animation: rlpop .3s ease-out, rlglow 1.3s ease-in-out .3s 2; }
.rl-res.win::after { content: ""; position: absolute; top: 0; bottom: 0; width: 35%; left: -50%; background: linear-gradient(100deg, rgba(255,255,255,0), rgba(255,255,255,.4), rgba(255,255,255,0)); animation: rlshine 1s ease-in-out .3s 1; }
.rl-res.lose { background: linear-gradient(180deg, #d63a2c, #a02218); }
.rl-res.even { background: linear-gradient(180deg, #46556f, #2c3a52); }
.rl-pk { flex: none; min-width: 34px; height: 34px; padding: 0 4px; box-sizing: border-box; border-radius: 7px; display: flex; align-items: center; justify-content: center; border: 2px solid rgba(255,255,255,.85); color: #f7efdb; font: 700 20px/1 Times New Roman, Times, serif; }
.rl-amt { display: flex; flex-direction: column; align-items: center; line-height: 1.1; }
.rl-amt small { font: 700 9px/1.3 system-ui, sans-serif; letter-spacing: 2.5px; opacity: .85; }
.rl-amt b { font: 700 24px/1.1 Times New Roman, Times, serif; letter-spacing: 1px; }
@keyframes rlpop { 0% { transform: scale(.7); opacity: 0; } 70% { transform: scale(1.06); opacity: 1; } 100% { transform: scale(1); } }
@keyframes rlglow { 0%,100% { box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 0 6px rgba(70,220,110,.4); } 50% { box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 0 20px rgba(120,255,160,.9); } }
@keyframes rlshine { from { left: -50%; } to { left: 120%; } }
.rl-chips { display: flex; gap: 5px; justify-content: center; align-items: center; flex-wrap: wrap; margin-top: 14px; padding: 0 6px; }
.rl-chip { position: relative; width: 28px; height: 28px; border-radius: 50%; border: 0; padding: 0; cursor: pointer; transition: transform .12s; }
.rl-chip:disabled { cursor: default; }
.rl-chip span { position: absolute; inset: 4px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #f7efdb; font-family: Times New Roman, Times, serif; font-weight: 700; text-shadow: 0 1px 1px rgba(0,0,0,.7); border: 1px solid rgba(232,220,192,.75); }
.rl-ctrl { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5px; padding: 5px 14px 0; }
.rl-b { appearance: none; -webkit-appearance: none; border: 0; border-radius: 8px; padding: 5px 0; font-size: 12px; font-weight: 700; letter-spacing: .4px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.rl-b:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.rl-b:active:not(:disabled) { transform: scale(.97); }
.rl-b.on { background: linear-gradient(180deg, #f4d77a, #c9a43a); color: #2a1d05; text-shadow: none; }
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
  const [chip, setChip] = useState(10);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pos, setPos] = useState(0);
  const [shown, setShown] = useState<Spin | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [lastStack, setLastStack] = useState<PlacedChip[]>([]);
  const [removeMode, setRemoveMode] = useState(false);
  const [counted, setCounted] = useState(0);
  const raf = useRef(0);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      releaseBalance();
    },
    []
  );

  // Bring back the last results from the server, so the history survives a refresh or a new login.
  useEffect(() => {
    let live = true;
    fetch("/api/game/roulette", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (live && d && Array.isArray(d.history)) {
          setHistory((h) => (h.length ? h : (d.history as number[]).slice(0, SB_COUNT)));
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Winnings count up quickly when the result appears.
  useEffect(() => {
    if (!shown) return;
    const target = Math.abs(shown.payout - shown.bet);
    if (shown.payout - shown.bet <= 0) {
      setCounted(target);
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
  for (const c of stack) {
    const found = bets.find((b) => keyOf(b.type, b.number) === keyOf(c.type, c.number));
    if (found) found.amount += c.value;
    else bets.push({ type: c.type, number: c.number, amount: c.value });
  }
  const total = bets.reduce((sum, b) => sum + b.amount, 0);
  // Every chip is always there; the table just refuses a bet above the maximum.
  const chipsAvailable = CHIPS;

  function place(type: string, number?: number) {
    if (busy) return;
    setMessage("");
    // In remove mode every tap takes the last chip off that spot instead of adding one.
    if (removeMode) {
      setStack((prev) => {
        const at = prev.map((c) => keyOf(c.type, c.number)).lastIndexOf(keyOf(type, number));
        return at < 0 ? prev : prev.filter((_, i) => i !== at);
      });
      return;
    }
    const onSpot = stack.filter((c) => keyOf(c.type, c.number) === keyOf(type, number)).length;
    if (onSpot >= MAX_CHIPS_PER_SPOT) {
      setMessage(`You can only put ${MAX_CHIPS_PER_SPOT} chips on one spot.`);
      return;
    }
    if (total + chip > limit) {
      setMessage(`The maximum bet here is ${limit >= 1_000_000_000_000_000 ? "unlimited" : gbp(limit)}.`);
      return;
    }
    setStack((prev) => [...prev, { type, number, value: chip }]);
  }

  function repeatBet() {
    if (busy || lastStack.length === 0) return;
    const again = lastStack.reduce((sum, c) => sum + c.value, 0);
    if (again > limit) {
      setMessage(`The maximum bet here is ${limit >= 1_000_000_000_000_000 ? "unlimited" : gbp(limit)}.`);
      return;
    }
    if (again > cash) {
      setMessage("You can't afford to repeat that bet.");
      return;
    }
    setMessage("");
    setRemoveMode(false);
    setStack(lastStack);
  }

  async function spin() {
    if (busy) return;
    if (bets.length === 0) {
      setMessage("Pick a chip and tap the table to place a bet first.");
      return;
    }
    if (total < 2500) {
      setMessage("The minimum bet is £2,500.");
      return;
    }
    setBusy(true);
    setMessage("");
    setRemoveMode(false);
    setLastStack(stack);
    // Keep the live balance check from showing the winnings before the wheel stops.
    holdBalance(SPIN_MS + 4000);
    setShown(null);

    // The spin time runs from the tap: the numbers spin freely while the server answers,
    // then glide to a stop on the winning pocket.
    const N = WHEEL.length;
    const t0 = Date.now();
    let cur = pos;
    let last = performance.now();
    let phase: "free" | "ease" | "stop" = "free";
    let from = 0;
    let dist = 0;
    let start = 0;
    let dur = 1;
    let onDone: (() => void) | null = null;
    const tick = (now: number) => {
      if (phase === "free") {
        cur += (FREE_SPEED * (now - last)) / 1000;
        last = now;
      } else if (phase === "ease") {
        const k = Math.min(1, (now - start) / dur);
        cur = from + dist * (1 - Math.pow(1 - k, 3));
        if (k >= 1) {
          phase = "stop";
          setPos((((Math.round(cur) % N) + N) % N));
          onDone?.();
          return;
        }
      } else {
        return;
      }
      setPos(cur);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);

    let d: (Spin & { error?: string }) | null = null;
    try {
      const r = await fetch("/api/game/roulette", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bets: bets.map((b) => ({ type: b.type, number: b.number, amount: b.amount })) })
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
      setPos((((Math.round(cur) % N) + N) % N));
      releaseBalance();
      setBusy(false);
      return;
    }

    // The stake leaves the pocket straight away; the winnings arrive when the wheel stops.
    onCash(Math.max(0, cash - total));

    const result = d;
    const target = WHEEL.indexOf(result.result);
    const base = Math.ceil(cur) + 12;
    const end = base + ((((target - base) % N) + N) % N);
    from = cur;
    dist = end - cur;
    dur = Math.max(700, SPIN_MS - (Date.now() - t0));
    start = performance.now();
    onDone = () => {
      setShown(result);
      setHistory((h) => [result.result, ...h].slice(0, SB_COUNT));
      if (typeof result.money === "number") onCash(result.money);
      releaseBalance();
      onPlayed?.({
        takeover: Boolean(result.takeover),
        previousOwner: result.previousOwner ?? null,
        payout: result.payout ?? 0
      });
      setBusy(false);
    };
    phase = "ease";
  }

  const amountOn = (key: string) => {
    const b = bets.find((x) => keyOf(x.type, x.number) === key);
    return b ? b.amount : 0;
  };

  const landed = shown ? shown.result : null;
  const net = shown ? shown.payout - shown.bet : 0;

  // The dealer speaks.
  let status = "Place your bets, please";
  if (busy) {
    status = "No more bets, please";
  } else if (total > 0) {
    status = `${gbp(total)} on the table. Spin when ready`;
  }
    return (
    <div style={{ width: "100%", paddingBottom: 12 }}>
      <style>{css}</style>

      <div className="rl">
        {/* The last 10 numbers */}
        <div className="rl-sb">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/casino/roulette-scoreboard.webp" alt="" draggable={false} />
          <svg viewBox={`0 0 ${SB_W} ${SB_H}`} preserveAspectRatio="none" aria-hidden="true">
            {history.slice(0, SB_COUNT).map((n, i) => {
              const x = SB_CX[i];
              const w = i >= SB_COUNT - 2 ? 72 : 88;
              return (
                <g key={`${i}-${n}-${history.length}`}>
                  <rect x={x - w / 2} y={SB_CY - 36} width={w} height="72" rx="14" fill={colourOf(n)} stroke={i === 0 ? "#ffe08a" : "#c69a48"} strokeWidth={i === 0 ? 4 : 2} />
                  <text x={x} y={SB_CY + 1} textAnchor="middle" dominantBaseline="central" fontSize="44" fill="#f7efdb" style={{ fontFamily: "Times New Roman, Times, serif", fontWeight: 700 }}>
                    {n}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* The result sits between the last 10 and the table; the slot keeps its height so nothing jumps. */}
        <div className="rl-slot">
          {shown && !busy ? (
            <div className={`rl-res ${net > 0 ? "win" : net < 0 ? "lose" : "even"}`} role="status">
              <div className="rl-pk" style={{ background: colourOf(shown.result) }}>
                {shown.result}
              </div>
              <div className="rl-amt">
                <small>{net > 0 ? "YOU WON" : net < 0 ? "YOU LOST" : "BET RETURNED"}</small>
                <b>
                  {net > 0 ? "+" : net < 0 ? "-" : ""}
                  {gbp(counted)}
                </b>
              </div>
            </div>
          ) : (
            <div className={`rl-status${busy ? " go" : ""}`} role="status">
              {status}
            </div>
          )}
        </div>

        <div className="rl-board">
          {/* The whole table in one picture */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/casino/roulette-table-wide.webp" alt="" draggable={false} />

          <svg viewBox={`0 0 ${TW} ${TH}`} preserveAspectRatio="none" role="group" aria-label="Roulette table" style={{ pointerEvents: "none" }}>
            {/* The winning number lights up */}
            {landed !== null &&
              SPOTS.filter((s) => s.type === "number" && s.number === landed).map((s) => (
                <polygon key="landed" points={pointsAttr(s.pts)} fill="rgba(255,255,255,0.28)" stroke="#ffffff" strokeWidth="6" />
              ))}

            {/* Tap areas */}
            {SPOTS.map((s) => (
              <polygon
                key={s.key}
                points={pointsAttr(s.pts)}
                fill="transparent"
                stroke={amountOn(s.key) > 0 ? "#ffe08a" : "none"}
                strokeWidth="4"
                role="button"
                aria-label={s.label}
                onClick={() => place(s.type, s.number)}
                style={{ pointerEvents: busy ? "none" : "all", cursor: "pointer" }}
              />
            ))}

            {/* Chips on the table */}
            {SPOTS.filter((s) => amountOn(s.key) > 0).map((s) => {
              const [x, y] = centre(s.pts);
              const amount = amountOn(s.key);
              return (
                <g key={`chip-${s.key}`} style={{ pointerEvents: "none" }}>
                  <circle cx={x} cy={y} r="34" fill="#e4b822" stroke="#5a4306" strokeWidth="3.5" />
                  <circle cx={x} cy={y} r="26" fill="none" stroke="#fff2a8" strokeWidth="2.5" strokeDasharray="8 7" />
                  <text
                    x={x}
                    y={y + 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={short(amount).length > 3 ? 22 : 27}
                    fill="#2a1c00"
                    style={{ fontFamily: "Arial, sans-serif", fontWeight: 700 }}
                  >
                    {short(amount)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* The half wheel: the numbers glide round the arch, the middle one is the result. Tap SPIN on the plate. */}
        <div className="rl-arch">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/casino/roulette-arch.webp" alt="" draggable={false} />
          <svg viewBox={`0 0 ${AW} ${AH}`} preserveAspectRatio="none" role="group" aria-label="Roulette wheel">
            <defs>
              <linearGradient id="rlGo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#e9937f" />
                <stop offset="0.55" stopColor="#d9532a" />
                <stop offset="1" stopColor="#c2431f" />
              </linearGradient>
            </defs>
            {[-3, -2, -1, 0, 1, 2, 3].map((j) => {
              const k = Math.floor(pos) + j;
              const o = k - pos;
              const ao = Math.abs(o);
              if (ao > 2.7) return null;
              const n = WHEEL[((k % WHEEL.length) + WHEEL.length) % WHEEL.length];
              const th = o * ARC.step;
              const rad = (th * Math.PI) / 180;
              const x = ARC.cx + ARC.r * Math.sin(rad);
              const y = ARC.cy - ARC.r * Math.cos(rad);
              const near = Math.max(0, 1 - ao);
              const sc = 1 + 0.28 * near;
              const w = 210 * sc;
              const h = 135 * sc;
              return (
                <g key={k} transform={`translate(${x} ${y}) rotate(${th})`} opacity={ao <= 2.05 ? 1 : Math.max(0, (2.7 - ao) / 0.65)}>
                  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="26" fill={colourOf(n)} stroke={near > 0.5 ? "#ffe08a" : "#c69a48"} strokeWidth={near > 0.5 ? 8 : 5} />
                  <text transform={`rotate(${-th * 0.6})`} x="0" y="4" textAnchor="middle" dominantBaseline="central" fontSize={100 * sc} fill="#f7efdb" style={{ fontFamily: "Times New Roman, Times, serif", fontWeight: 700 }}>
                    {n}
                  </text>
                </g>
              );
            })}
            <g className={busy ? undefined : "go"} role="button" aria-label="Spin" onClick={spin} style={{ pointerEvents: busy ? "none" : "all" }}>
              <rect x="590" y="615" width="420" height="160" rx="36" fill={busy ? "#4a4a4a" : "url(#rlGo)"} stroke="#f4c63c" strokeWidth="7" />
              <text x="800" y="697" textAnchor="middle" dominantBaseline="central" fontSize="92" fill={busy ? "#8a8a8a" : "#fff"} style={{ fontFamily: "system-ui, sans-serif", fontWeight: 700, letterSpacing: 3 }}>
                {busy ? "…" : "SPIN"}
              </text>
            </g>
          </svg>
        </div>

        {message && (
          <p role="alert" className="notice" style={{ margin: "4px 10px 0", textAlign: "center" }}>
            {message}
          </p>
        )}

        {/* Chips */}
        <div className="rl-chips">
          {chipsAvailable.map((c) => {
            const on = chip === c && !removeMode;
            const body = CHIP_COLOURS[c];
            return (
              <button
                key={c}
                type="button"
                className="rl-chip"
                disabled={busy}
                aria-label={`Chip of ${gbp(c)}`}
                aria-pressed={on}
                onClick={() => {
                  setChip(c);
                  setRemoveMode(false);
                }}
                style={{
                  // Ivory edge notches around a coloured body, like a casino chip seen from above.
                  background: `repeating-conic-gradient(#e8dcc0 0deg 15deg, ${body} 15deg 45deg)`,
                  boxShadow: on ? "0 0 0 2px #100d0c, 0 0 0 3.5px #f4c63c, 0 3px 8px rgba(0,0,0,0.6)" : "0 2px 4px rgba(0,0,0,0.6)",
                  transform: on ? "translateY(-3px)" : "none"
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

        {/* Table buttons */}
        <div className="rl-ctrl">
          <button
            type="button"
            className="rl-b"
            disabled={busy || stack.length === 0}
            onClick={() => {
              setStack([]);
              setRemoveMode(false);
            }}
          >
            CLEAR
          </button>
          <button type="button" className="rl-b" disabled={busy || lastStack.length === 0} onClick={repeatBet}>
            REPEAT
          </button>
          <button type="button" className={`rl-b${removeMode ? " on" : ""}`} aria-pressed={removeMode} disabled={busy} onClick={() => setRemoveMode((m) => !m)}>
            {removeMode ? "REMOVING…" : "REMOVE"}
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
  );
}
