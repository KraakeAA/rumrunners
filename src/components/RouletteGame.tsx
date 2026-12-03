"use client";

import { useEffect, useRef, useState } from "react";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import CasinoInfoBox from "@/components/CasinoInfoBox";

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
const STEP = 360 / WHEEL.length;
const SPIN_MS = 3000;

const CHIPS = [1, 10, 100, 1_000, 10_000, 100_000, 1_000_000, 100_000_000];
const CHIP_COLOURS: Record<number, string> = {
  1: "#6d6a62",
  10: "#27527a",
  100: "#2a6b45",
  1000: "#7d1f2b",
  10000: "#4e3478",
  100000: "#9a7a2a",
  1000000: "#1b1816",
  100000000: "#5c1a48"
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const short = (n: number) =>
  n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}m` : n >= 1_000 ? `${+(n / 1_000).toFixed(1)}k` : String(n);

const colourOf = (n: number) => (n === 0 ? "#1f6b3a" : REDS.has(n) ? "#a31f1f" : "#161616");
const colourName = (n: number) => (n === 0 ? "Green" : REDS.has(n) ? "Red" : "Black");

const keyOf = (type: string, number?: number) => (type === "number" ? `number:${number}` : type);

// ---- The table picture ------------------------------------------------------------------
// public/images/casino/roulette-table.webp is 1600 x 1000 in the numbers below. The hit areas
// are laid on top of it, so every figure here was measured on that picture.
const TW = 1600;
const TH = 1000;

// The 13 lines that run down the 12 number columns, and the 4 lines between the three rows.
const XL = [207, 308, 408, 507, 607, 705, 804, 902, 999, 1095, 1194, 1290, 1385];
const YR = [242, 366, 492, 620];
const COL_RIGHT = 1514;
const DOZEN_X = [196, 596, 1004, 1405];
const DOZEN_Y = [620, 728];
const OUT_X = [196, 398, 596, 799, 1004, 1202, 1405];
const OUT_Y = [728, 852];

// Where the ten scoreboard windows sit, measured on the 1600 x 260 scoreboard picture.
const SB_X = [389, 515, 641, 769, 896, 1025, 1153, 1277, 1386, 1487];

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

  // Zero: the tall cell on the left, slanted on its outer edge.
  spots.push({
    key: "number:0",
    type: "number",
    number: 0,
    label: "Number 0",
    pts: [
      [120, YR[0]],
      [XL[0], YR[0]],
      [XL[0], YR[3]],
      [88, YR[3]]
    ]
  });

  // 1-36, three to a column: the top row is 3, 6, 9... the bottom row is 1, 4, 7...
  for (let c = 0; c < 12; c++) {
    for (let r = 0; r < 3; r++) {
      const n = c * 3 + (3 - r);
      spots.push({ key: `number:${n}`, type: "number", number: n, label: `Number ${n}`, pts: rect(XL[c], YR[r], XL[c + 1], YR[r + 1]) });
    }
  }

  // 2 to 1 at the end of each row (top row = column 3, bottom row = column 1)
  ["col3", "col2", "col1"].forEach((t, r) => {
    spots.push({ key: t, type: t, label: `Column ${t.slice(3)}, pays 2 to 1`, pts: rect(XL[12], YR[r], COL_RIGHT, YR[r + 1]) });
  });

  // Dozens
  ["dozen1", "dozen2", "dozen3"].forEach((t, i) => {
    spots.push({
      key: t,
      type: t,
      label: `${i + 1}${["st", "nd", "rd"][i]} 12, pays 2 to 1`,
      pts: rect(DOZEN_X[i], DOZEN_Y[0], DOZEN_X[i + 1], DOZEN_Y[1])
    });
  });

  // Outside bets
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
.rl-wheel { position: relative; width: 66%; margin: 2cqw auto 0; aspect-ratio: 1 / 1; }
.rl-spin { position: absolute; inset: 0; width: 100%; height: 100%; padding: 0; border: 0; border-radius: 50%; background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.rl-spin:disabled { cursor: default; }
.rl-turn { position: absolute; inset: 0; }
.rl-turn img, .rl-sb img.rl-sbimg, .rl-table img.rl-tbimg { width: 100%; height: 100%; display: block; pointer-events: none; }
.rl-ball { position: absolute; inset: 0; pointer-events: none; }
.rl-pointer { position: absolute; left: 50%; top: -1.2cqw; width: 0; height: 0; transform: translateX(-50%); border-left: 2.2cqw solid transparent; border-right: 2.2cqw solid transparent; border-top: 3.6cqw solid #f4c63c; filter: drop-shadow(0 1px 1px rgba(0,0,0,.7)); pointer-events: none; z-index: 3; }
.rl-hub { position: absolute; left: 50%; top: 50%; width: 17%; aspect-ratio: 1 / 1; transform: translate(-50%, -50%); border-radius: 50%; display: grid; place-items: center; color: #f7efdb; font: 700 5.4cqw Georgia, serif; border: .5cqw solid #f4c63c; box-shadow: 0 0 2cqw rgba(0,0,0,.7); pointer-events: none; animation: rlPop .35s ease-out; }
.rl-status { margin: 1.5cqw 0 1cqw; min-height: 18px; text-align: center; font-size: 12px; font-family: system-ui, sans-serif; color: #d9b45a; }
.rl-sb { position: relative; width: 100%; aspect-ratio: 1600 / 260; }
.rl-sbn { position: absolute; top: 62%; width: 5.2cqw; aspect-ratio: 1 / 1; transform: translate(-50%, -50%); border-radius: 50%; display: grid; place-items: center; color: #f7efdb; font: 700 2.9cqw Georgia, serif; border: .35cqw solid #c69a48; box-sizing: border-box; }
.rl-sbn.new { border-color: #f4c63c; box-shadow: 0 0 1.4cqw rgba(244,198,60,.8); }
.rl-table { position: relative; width: 100%; aspect-ratio: 1600 / 1000; margin-top: 1cqw; }
.rl-table svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.rl-chips { display: flex; gap: 6px; justify-content: center; align-items: center; flex-wrap: wrap; margin-top: 8px; padding: 0 10px; }
.rl-chip { position: relative; width: 30px; height: 30px; border-radius: 50%; border: 0; padding: 0; cursor: pointer; transition: transform .12s; }
.rl-chip:disabled { cursor: default; }
.rl-chip span { position: absolute; inset: 4px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #f7efdb; font-family: Georgia, serif; font-weight: 700; text-shadow: 0 1px 1px rgba(0,0,0,.7); border: 1px solid rgba(232,220,192,.75); }
.rl-bet { margin: 8px 0 0; text-align: center; font-size: 12px; font-family: system-ui, sans-serif; color: #e8e0d4; }
.rl-ctrl { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5px; padding: 6px 14px 0; }
.rl-b { appearance: none; -webkit-appearance: none; border: 0; border-radius: 8px; padding: 6px 0; font-size: 12px; font-weight: 700; letter-spacing: .4px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); background: linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f); box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5); cursor: pointer; font-family: system-ui, sans-serif; }
.rl-b:disabled { background: linear-gradient(180deg, #5a5a5a, #3a3a3a); color: #8a8a8a; cursor: default; box-shadow: none; }
.rl-b:active:not(:disabled) { transform: scale(.97); }
.rl-b.on { background: linear-gradient(180deg, #f4d77a, #c9a43a); color: #2a1d05; text-shadow: none; }
@keyframes rlBall { from { transform: rotate(0deg); } to { transform: rotate(-1800deg); } }
@keyframes rlPop { from { transform: translate(-50%, -50%) scale(.4); opacity: 0; } to { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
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
  const [rot, setRot] = useState(0);
  const [spinId, setSpinId] = useState(0);
  const [shown, setShown] = useState<Spin | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [lastStack, setLastStack] = useState<PlacedChip[]>([]);
  const [removeMode, setRemoveMode] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      releaseBalance();
    },
    []
  );

  // Every chip on the table, added up spot by spot.
  const bets: Bet[] = [];
  for (const c of stack) {
    const found = bets.find((b) => keyOf(b.type, b.number) === keyOf(c.type, c.number));
    if (found) found.amount += c.value;
    else bets.push({ type: c.type, number: c.number, amount: c.value });
  }
  const total = bets.reduce((sum, b) => sum + b.amount, 0);
  const chipsAvailable = CHIPS.filter((c) => c <= limit);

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
      setMessage(`The maximum bet here is ${limit >= 2_000_000_000 ? "unlimited" : gbp(limit)}.`);
      return;
    }
    setStack((prev) => [...prev, { type, number, value: chip }]);
  }

  function repeatBet() {
    if (busy || lastStack.length === 0) return;
    const again = lastStack.reduce((sum, c) => sum + c.value, 0);
    if (again > limit) {
      setMessage(`The maximum bet here is ${limit >= 2_000_000_000 ? "unlimited" : gbp(limit)}.`);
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
    setBusy(true);
    setMessage("");
    setRemoveMode(false);
    setLastStack(stack);
    // Keep the live balance check from showing the winnings before the wheel stops.
    holdBalance(SPIN_MS + 4000);
    setShown(null);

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
      releaseBalance();
      setBusy(false);
      return;
    }

    // The stake leaves the pocket straight away; the winnings arrive when the wheel stops.
    onCash(Math.max(0, cash - total));

    // Turn the wheel so the winning pocket stops under the pointer at the top.
    const index = WHEEL.indexOf(d.result);
    const want = -index * STEP;
    const delta = (((want - rot) % 360) + 360) % 360;
    setRot(rot + 360 * 5 + delta);
    setSpinId((n) => n + 1);

    const result = d;
    timer.current = setTimeout(() => {
      setShown(result);
      setHistory((h) => [result.result, ...h].slice(0, 10));
      if (typeof result.money === "number") onCash(result.money);
      releaseBalance();
      onPlayed?.({
        takeover: Boolean(result.takeover),
        previousOwner: result.previousOwner ?? null,
        payout: result.payout ?? 0
      });
      setBusy(false);
    }, SPIN_MS + 150);
  }

  const amountOn = (key: string) => {
    const b = bets.find((x) => keyOf(x.type, x.number) === key);
    return b ? b.amount : 0;
  };

  const landed = shown ? shown.result : null;
  const net = shown ? shown.payout - shown.bet : 0;

  let status = "Place your chips on the table";
  let statusColour = "#d9b45a";
  if (busy && !shown) {
    status = "No more bets…";
  } else if (shown) {
    status = `${shown.result} ${colourName(shown.result)} · ${net === 0 ? "EVEN £0" : `${net > 0 ? "WIN" : "LOSS"} ${gbp(Math.abs(net))}`}`;
    statusColour = net > 0 ? "#7fe08f" : net < 0 ? "#f0a39a" : "#d9b45a";
  } else if (total > 0) {
    status = "Tap the wheel to spin";
  }

  return (
    <div style={{ width: "100%", paddingBottom: 12 }}>
      <style>{css}</style>

      <div className="rl">
        {/* The wheel. Tap it to spin. */}
        <div className="rl-wheel">
          <div className="rl-pointer" aria-hidden="true" />
          <button type="button" className="rl-spin" onClick={spin} disabled={busy} aria-label="Tap the wheel to spin">
            <div
              className="rl-turn"
              style={{
                transform: `rotate(${rot}deg)`,
                transition: spinId === 0 ? "none" : `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.6, 0.1, 1)`
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/casino/roulette-wheel.webp" alt="" draggable={false} />
            </div>

            {/* The ball runs the other way and settles at the top */}
            <div
              key={spinId}
              className="rl-ball"
              style={{ animation: spinId === 0 ? "none" : `rlBall ${SPIN_MS}ms cubic-bezier(0.12, 0.6, 0.1, 1) forwards` }}
            >
              <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style={{ display: "block" }}>
                <circle cx="50" cy="20" r="2.2" fill="#fbfbf5" stroke="#8a8a80" strokeWidth="0.4" />
              </svg>
            </div>
          </button>

          {shown && !busy ? (
            <div key={`hub-${spinId}`} className="rl-hub" style={{ background: colourOf(shown.result) }}>
              {shown.result}
            </div>
          ) : null}
        </div>

        <div className="rl-status" style={{ color: statusColour }} role="status">
          {status}
        </div>

        {/* The last ten numbers, newest on the left */}
        <div className="rl-sb">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="rl-sbimg" src="/images/casino/roulette-scoreboard.webp" alt="" draggable={false} />
          {history.map((n, i) => (
            <div key={`${i}-${n}-${history.length}`} className={`rl-sbn${i === 0 ? " new" : ""}`} style={{ left: `${(SB_X[i] / 1600) * 100}%`, background: colourOf(n) }}>
              {n}
            </div>
          ))}
        </div>

        {/* The table */}
        <div className="rl-table">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="rl-tbimg" src="/images/casino/roulette-table.webp" alt="" draggable={false} />
          <svg viewBox={`0 0 ${TW} ${TH}`} preserveAspectRatio="none" role="group" aria-label="Roulette table" style={{ pointerEvents: "none" }}>
            {/* The winning number lights up */}
            {landed !== null &&
              SPOTS.filter((s) => s.type === "number" && s.number === landed).map((s) => (
                <polygon key="landed" points={pointsAttr(s.pts)} fill="rgba(255,255,255,0.28)" stroke="#ffffff" strokeWidth="7" />
              ))}

            {/* Tap areas */}
            {SPOTS.map((s) => (
              <polygon
                key={s.key}
                points={pointsAttr(s.pts)}
                fill="transparent"
                stroke={amountOn(s.key) > 0 ? "#ffe08a" : "none"}
                strokeWidth="5"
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
                  <circle cx={x} cy={y} r="42" fill="#e4b822" stroke="#5a4306" strokeWidth="4" />
                  <circle cx={x} cy={y} r="33" fill="none" stroke="#fff2a8" strokeWidth="3" strokeDasharray="10 8" />
                  <text
                    x={x}
                    y={y + 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={short(amount).length > 3 ? 28 : 34}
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

        {message && (
          <p role="alert" className="notice" style={{ margin: "8px 10px 0", textAlign: "center" }}>
            {message}
          </p>
        )}

        <p className="rl-bet">Your bet: {gbp(total)}</p>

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

        <CasinoInfoBox game="Roulette" ownerName={ownerName} limit={limit} wealth={wealth} />
      </div>
    </div>
  );
}
