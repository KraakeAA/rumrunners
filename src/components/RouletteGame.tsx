"use client";

import { useEffect, useRef, useState } from "react";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import { InfoButton } from "@/components/CasinoInfo";
import { rouletteSound } from "@/lib/rouletteSound";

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
const SEG = 360 / WHEEL.length;
const SPIN_MS = 2400;
const FAST_MS = 700;
const FREE_SPEED = 30; // pockets per second while the server answers
const HISTORY = 10;

// The chips on the rail. Every chip can still go on any spot; the table just refuses a bet above the maximum.
const CHIPS = [100, 1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000];
const CHIP_COLOURS: Record<number, string> = {
  1: "#6d6a62",
  10: "#27527a",
  100: "#2f5aa8",
  1000: "#8b8b8b",
  10000: "#4e3478",
  100000: "#2a7a45",
  1000000: "#b33a3a",
  10000000: "#0f4a4a",
  100000000: "#8a6d1a",
  1000000000: "#8a5a14"
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const short = (n: number) =>
  n >= 1_000_000_000 ? `${+(n / 1_000_000_000).toFixed(1)}b` : n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}m` : n >= 1_000 ? `${+(n / 1_000).toFixed(1)}k` : String(n);

const colourOf = (n: number) => (n === 0 ? "#1b7a3d" : REDS.has(n) ? "#a62020" : "#141414");
const keyOf = (type: string, number?: number) => (type === "number" ? `number:${number}` : type);

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "system-ui, sans-serif";
const GOLD = "#e4c04d";

// ---- The machine ---------------------------------------------------------------------------
// public/images/casino/roulette-cabinet.webp is the whole machine (1024 x 1614). Everything live is drawn on top of it in
// the same units, so each number below is a position measured on that picture.
const VB = "0 0 1024 1614";
const CX = 510;
const CY = 360;

// The table: the zero on the left, 12 columns of numbers (3 6 9 ... on the top row) and "2 to 1" on the right.
const TX = 62;
const TY = 619;
const ZW = 54;
const CW = 65;
const RH = 92;
const COLW = 66;
const GX = TX + ZW + 5;
const DY = TY + 3 * RH + 8;
const DOZH = 50;
const OY = DY + DOZH + 6;
const OUTH = 54;

type Spot = { key: string; type: string; number?: number; label: string; x: number; y: number; w: number; h: number };

function buildSpots(): Spot[] {
  const spots: Spot[] = [];
  spots.push({ key: "number:0", type: "number", number: 0, label: "Number 0", x: TX, y: TY, w: ZW, h: 3 * RH });
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 12; c++) {
      const n = (c + 1) * 3 - r;
      spots.push({ key: `number:${n}`, type: "number", number: n, label: `Number ${n}`, x: GX + c * CW, y: TY + r * RH, w: CW, h: RH });
    }
  }
  ["col3", "col2", "col1"].forEach((t, r) => {
    spots.push({ key: t, type: t, label: `Column ${t.slice(3)}, pays 2 to 1`, x: GX + 12 * CW, y: TY + r * RH, w: COLW, h: RH });
  });
  ["dozen1", "dozen2", "dozen3"].forEach((t, i) => {
    spots.push({ key: t, type: t, label: `${i + 1}${["st", "nd", "rd"][i]} 12, pays 2 to 1`, x: GX + i * 4 * CW, y: DY, w: 4 * CW, h: DOZH });
  });
  const names: Record<string, string> = { low: "1-18", even: "Even", red: "Red", black: "Black", odd: "Odd", high: "19-36" };
  ["low", "even", "red", "black", "odd", "high"].forEach((t, i) => {
    spots.push({ key: t, type: t, label: `${names[t]}, pays 1 to 1`, x: GX + i * 2 * CW, y: OY, w: 2 * CW, h: OUTH });
  });
  return spots;
}
const SPOTS = buildSpots();

// Where the seven chip buttons and the four small buttons sit on the machine.
const CHIP_X = [107, 244, 380, 515, 650, 786, 922];
const PILL_X = [45, 288, 530, 772];

const arcPath = (r1: number, r2: number, a1: number, a2: number) => {
  const p = (r: number, ang: number): [number, number] => {
    const t = ((ang - 90) * Math.PI) / 180;
    return [CX + r * Math.cos(t), CY + r * Math.sin(t)];
  };
  const [x1, y1] = p(r2, a1);
  const [x2, y2] = p(r2, a2);
  const [x3, y3] = p(r1, a2);
  const [x4, y4] = p(r1, a1);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r2} ${r2} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L${x3.toFixed(2)} ${y3.toFixed(2)} A${r1} ${r1} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
};

const css = `
.rl-title { position: relative; text-align: center; margin: 14px 14px 6px; }
.rl-title b { display: block; font-family: Georgia, 'Times New Roman', serif; font-size: 22px; line-height: 1.05; letter-spacing: 8px; text-indent: 8px; color: #f0dca0; font-weight: 700; }
.rl-title i { display: block; font-style: normal; font-family: system-ui, sans-serif; font-size: 9px; letter-spacing: 2.3px; text-indent: 2.3px; color: #b9ad85; margin-top: 9px; }
.rl-snd { position: absolute; right: 0; top: -6px; z-index: 5; width: 34px; height: 34px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; padding: 0; border: 1px solid rgba(212,180,106,.5); background: rgba(0,0,0,.5); color: #f0dca0; cursor: pointer; border-radius: 50%; -webkit-tap-highlight-color: transparent; }
.rl-snd.off { opacity: .55; color: #a89c78; }
.rl-snd svg { width: 18px; height: 18px; display: block; }
.rl-status { display: flex; align-items: center; justify-content: center; gap: 12px; width: 100%; box-sizing: border-box; margin: 0 0 2px; padding: 0 14px; min-height: 22px; font: italic 600 15px/1.2 Times New Roman, Times, serif; letter-spacing: .6px; color: #ecd9a2; text-shadow: 0 1px 2px rgba(0,0,0,.7); }
.rl-status::before, .rl-status::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(201,164,58,0), #c9a43a); }
.rl-status::after { background: linear-gradient(270deg, rgba(201,164,58,0), #c9a43a); }
.rl-status span { flex: none; max-width: 78%; text-align: center; }
.rl-status.go span { animation: rlfade 1.1s ease-in-out infinite alternate; color: #ffe08a; }
.rl-status.win span { color: #7df09a; }
.rl-status.lose span { color: #f08a80; }
@keyframes rlfade { from { opacity: .55; } to { opacity: 1; } }
.rl { width: min(calc(100% - 4px), 480px, calc((100vh - 110px) * 0.6344)); width: min(calc(100% - 4px), 480px, calc((100svh - 110px) * 0.6344)); min-width: 250px; margin: 2px auto 0; aspect-ratio: 1024 / 1614; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.rl svg { width: 100%; height: 100%; display: block; overflow: visible; }
.rl .rl-hit { cursor: pointer; -webkit-tap-highlight-color: transparent; }
.rl .rl-off { opacity: .45; pointer-events: none; }
.rl-ball { animation: rlball .38s cubic-bezier(.3,.9,.4,1); }
@keyframes rlball { from { transform: translateY(-12px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
.rl-own { display: flex; align-items: center; gap: 8px; margin: 12px 10px 0; padding: 5px 8px 5px 10px; border-radius: 8px; background: linear-gradient(180deg, #26231e, #191714); border: 1px solid #4a4030; box-shadow: inset 0 1px 0 rgba(244,198,60,.14); }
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
  const [pos, setPos] = useState(0);
  const [shown, setShown] = useState<Spin | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [lastStack, setLastStack] = useState<PlacedChip[]>([]);
  const [counted, setCounted] = useState(0);
  const [sound, setSound] = useState(true);
  const [auto, setAuto] = useState(false);
  const [fast, setFast] = useState(false);

  const raf = useRef(0);
  const wheelRef = useRef<SVGGElement>(null);
  const hubRef = useRef<SVGCircleElement>(null);
  const hubText = useRef<SVGTextElement>(null);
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
    const k = keyOf(c.type, c.number);
    const found = bets.find((b) => keyOf(b.type, b.number) === k);
    if (found) found.amount += c.value;
    else bets.push({ type: c.type, number: c.number, amount: c.value });
    biggest[k] = Math.max(biggest[k] ?? 0, c.value);
  }
  const total = bets.reduce((sum, b) => sum + b.amount, 0);
  const amountOn = (key: string) => {
    const b = bets.find((x) => keyOf(x.type, x.number) === key);
    return b ? b.amount : 0;
  };
  const maxText = limit >= 1_000_000_000_000_000 ? "unlimited" : gbp(limit);

  function place(type: string, number?: number) {
    if (busy) return;
    setMessage("");
    const onSpot = stack.filter((c) => keyOf(c.type, c.number) === keyOf(type, number)).length;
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
    setStack((prev) => [...prev, { type, number, value: chip }]);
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
      const k = keyOf(c.type, c.number);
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

  // Turn the wheel to a position (in pockets) without redrawing the whole page, and keep the middle showing the pocket at the top.
  function showPos(p: number) {
    const N = WHEEL.length;
    wheelRef.current?.setAttribute("transform", `rotate(${(-p * SEG).toFixed(2)} ${CX} ${CY})`);
    const n = WHEEL[((Math.round(p) % N) + N) % N];
    hubRef.current?.setAttribute("fill", colourOf(n));
    if (hubText.current) hubText.current.textContent = String(n);
  }

  function stopAuto() {
    autoRef.current = false;
    setAuto(false);
    window.clearTimeout(autoTimer.current);
  }

  async function spin(again = false) {
    if (busy) return;
    if (bets.length === 0) {
      setMessage("Pick a chip and tap the table to place a bet first.");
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
    setBusy(true);
    setMessage("");
    setLastStack(stack);
    const spinMs = fastRef.current ? FAST_MS : SPIN_MS;
    // Keep the live balance check from showing the winnings before the wheel stops.
    holdBalance(spinMs + 4000);
    setShown(null);

    // The spin time runs from the tap: the wheel spins freely while the server answers,
    // then glides to a stop on the winning pocket.
    const N = WHEEL.length;
    const t0 = Date.now();
    let cur = pos;
    let last = performance.now();
    let lastFloor = Math.floor(cur);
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
          showPos(cur);
          setPos(((Math.round(cur) % N) + N) % N);
          onDone?.();
          return;
        }
      } else {
        return;
      }
      if (Math.floor(cur) !== lastFloor) {
        lastFloor = Math.floor(cur);
        rouletteSound.tick();
      }
      showPos(cur);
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
      const at = ((Math.round(cur) % N) + N) % N;
      showPos(at);
      setPos(at);
      releaseBalance();
      stopAuto();
      setBusy(false);
      return;
    }

    // The stake leaves the pocket straight away; the winnings arrive when the wheel stops.
    onCash(Math.max(0, cash - total));

    const result = d;
    const target = WHEEL.indexOf(result.result);
    const base = Math.ceil(cur) + (fastRef.current ? 8 : 14);
    const end = base + ((((target - base) % N) + N) % N);
    from = cur;
    dist = end - cur;
    dur = Math.max(500, spinMs - (Date.now() - t0));
    start = performance.now();
    onDone = () => {
      rouletteSound.drop();
      setShown(result);
      setHistory((h) => [result.result, ...h].slice(0, HISTORY));
      if (typeof result.money === "number") onCash(result.money);
      releaseBalance();
      // The croupier calls the number, then the win or lose sound.
      if (!fastRef.current) rouletteSound.say(result.result, REDS.has(result.result));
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
  const idleHub = shown ? shown.result : history[0] ?? null;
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

  const canPlay = !busy;
  const gold = "url(#rlGold)";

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
        <p role="alert" className="notice" style={{ margin: "2px 14px 0", textAlign: "center" }}>
          {message}
        </p>
      )}

      <div className="rl">
        <svg viewBox={VB} preserveAspectRatio="xMidYMid meet" role="group" aria-label="Roulette machine">
          <defs>
            <linearGradient id="rlGold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f6dc7a" />
              <stop offset=".45" stopColor="#c9a02c" />
              <stop offset="1" stopColor="#8a6a14" />
            </linearGradient>
            <linearGradient id="rlSpin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f8de7c" />
              <stop offset="1" stopColor="#b08418" />
            </linearGradient>
          </defs>

          {/* The machine */}
          <image href="/images/casino/roulette-cabinet.webp" x="0" y="0" width="1024" height="1614" pointerEvents="none" />

          {/* The last results */}
          <text x="118" y="92" textAnchor="middle" dominantBaseline="central" fontSize="20" fontWeight="700" letterSpacing="2" fill={GOLD} fontFamily={SANS}>
            LAST
          </text>
          {Array.from({ length: HISTORY }).map((_, i) => {
            const n = history[i];
            const x = 220 + i * 78;
            return n === undefined ? (
              <circle key={`h${i}`} cx={x} cy={92} r={25} fill="#0a140e" stroke="#3a3411" strokeWidth="3" />
            ) : (
              <g key={`h${i}-${n}-${history.length}`}>
                <circle cx={x} cy={92} r={27} fill={colourOf(n)} stroke="#d6b04a" strokeWidth={i === 0 ? 5 : 2.5} />
                <text x={x} y={93} textAnchor="middle" dominantBaseline="central" fontSize="24" fontWeight="700" fill="#fff" fontFamily={SANS}>
                  {n}
                </text>
              </g>
            );
          })}

          {/* The wheel */}
          <g ref={wheelRef} transform={`rotate(${(-pos * SEG).toFixed(2)} ${CX} ${CY})`}>
            {WHEEL.map((n, k) => {
              const mid = k * SEG;
              const t = ((mid - 90) * Math.PI) / 180;
              const tx = CX + 139 * Math.cos(t);
              const ty = CY + 139 * Math.sin(t);
              const rot = mid > 90 && mid < 270 ? mid + 180 : mid;
              return (
                <g key={n} className={canPlay ? "rl-hit" : undefined} onClick={() => place("number", n)} role="button" aria-label={`Number ${n}`}>
                  <path d={arcPath(112, 166, mid - SEG / 2, mid + SEG / 2)} fill={colourOf(n)} stroke="#d6b04a" strokeWidth="1.6" />
                  <text x={tx} y={ty} transform={`rotate(${rot} ${tx} ${ty})`} textAnchor="middle" dominantBaseline="central" fontSize="20" fontWeight="700" fill="#fff" fontFamily={SERIF} pointerEvents="none">
                    {n}
                  </text>
                  {amountOn(`number:${n}`) > 0 && <path d={arcPath(112, 166, mid - SEG / 2, mid + SEG / 2)} fill="rgba(255,224,138,.35)" stroke="#ffe08a" strokeWidth="3" pointerEvents="none" />}
                </g>
              );
            })}
            {landed !== null && !busy && (
              <path d={arcPath(110, 168, WHEEL.indexOf(landed) * SEG - SEG / 2, WHEEL.indexOf(landed) * SEG + SEG / 2)} fill="none" stroke="#ffe08a" strokeWidth="5" pointerEvents="none" />
            )}
          </g>
          <circle cx={CX} cy={CY} r="108" fill="#0d3a20" stroke="#d6b04a" strokeWidth="4" pointerEvents="none" />
          <circle cx={CX} cy={CY} r="96" fill="none" stroke="#1f6b3c" strokeWidth="2" pointerEvents="none" />
          <circle ref={hubRef} cx={CX} cy={CY} r="68" fill={idleHub === null ? "#0d3a20" : colourOf(idleHub)} stroke="#f6dc7a" strokeWidth="6" pointerEvents="none" />
          <text ref={hubText} x={CX} y={CY + 2} textAnchor="middle" dominantBaseline="central" fontSize="58" fontWeight="700" fill="#fff" fontFamily={SERIF} pointerEvents="none">
            {idleHub === null ? "" : idleHub}
          </text>
          <path d={`M${CX - 15} ${CY - 172} L${CX + 15} ${CY - 172} L${CX} ${CY - 144} Z`} fill={gold} stroke="#6b4a10" strokeWidth="2.5" pointerEvents="none" />
          {landed !== null && !busy && (
            <g className="rl-ball" pointerEvents="none">
              <circle cx={CX} cy={CY - 139} r="9" fill="#f7f7f7" stroke="#999" strokeWidth="1.5" />
            </g>
          )}

          {/* The table */}
          {SPOTS.map((s) => {
            const isNum = s.type === "number";
            const isCol = s.type.startsWith("col");
            const isDoz = s.type.startsWith("dozen");
            const fill = isNum ? colourOf(s.number as number) : "#14502b";
            const cx = s.x + s.w / 2;
            const cy = s.y + s.h / 2;
            const label: Record<string, string> = { low: "1-18", even: "EVEN", odd: "ODD", high: "19-36" };
            return (
              <g key={s.key} className={canPlay ? "rl-hit" : undefined} role="button" aria-label={s.label} onClick={() => place(s.type, s.number)}>
                <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.number === 0 ? 12 : 0} fill={fill} stroke="#d6b04a" strokeWidth="2" />
                {isNum && (
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={s.number === 0 ? 38 : 28} fontWeight="700" fill="#fff" fontFamily={SERIF} pointerEvents="none">
                    {s.number}
                  </text>
                )}
                {isCol && (
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize="22" fontWeight="700" fill={GOLD} fontFamily={SERIF} pointerEvents="none">
                    2:1
                  </text>
                )}
                {isDoz && (
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize="27" fontWeight="700" fill="#f7efdb" fontFamily={SERIF} pointerEvents="none">
                    {s.type.slice(5)}
                    {["st", "nd", "rd"][Number(s.type.slice(5)) - 1]} 12
                  </text>
                )}
                {label[s.type] && (
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize="26" fontWeight="700" fill="#f7efdb" fontFamily={SERIF} pointerEvents="none">
                    {label[s.type]}
                  </text>
                )}
                {(s.type === "red" || s.type === "black") && (
                  <path d={`M${cx} ${cy - 22} L${cx + 40} ${cy} L${cx} ${cy + 22} L${cx - 40} ${cy} Z`} fill={s.type === "red" ? "#a62020" : "#141414"} stroke="#d6b04a" strokeWidth="2.5" pointerEvents="none" />
                )}
                {landed !== null && !busy && isNum && s.number === landed && <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="rgba(255,255,255,.28)" stroke="#fff" strokeWidth="4" pointerEvents="none" />}
                {amountOn(s.key) > 0 && <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="none" stroke="#ffe08a" strokeWidth="3" pointerEvents="none" />}
              </g>
            );
          })}
          {SPOTS.filter((s) => amountOn(s.key) > 0).map((s) => {
            const amount = amountOn(s.key);
            const x = s.x + s.w / 2;
            const y = s.y + s.h / 2;
            const body = CHIP_COLOURS[biggest[s.key]] ?? "#8a6d1a";
            return (
              <g key={`chip-${s.key}`} pointerEvents="none">
                <circle cx={x} cy={y} r="25" fill={body} stroke="#fff" strokeWidth="4" />
                <circle cx={x} cy={y} r="17.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeDasharray="5 4" />
                <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central" fontSize={short(amount).length > 3 ? 13 : 16} fontWeight="700" fill="#fff" fontFamily={SANS}>
                  {short(amount)}
                </text>
              </g>
            );
          })}

          {/* Bet and win */}
          <text x="270" y="1118" textAnchor="middle" dominantBaseline="central" fontSize="18" letterSpacing="5" fill="#9a9078" fontFamily={SANS} pointerEvents="none">
            BET
          </text>
          <text x="270" y="1155" textAnchor="middle" dominantBaseline="central" fontSize={gbp(total).length > 16 ? 28 : gbp(total).length > 12 ? 34 : 40} fontWeight="700" fill={GOLD} fontFamily={SERIF} pointerEvents="none">
            {gbp(total)}
          </text>
          <text x="753" y="1118" textAnchor="middle" dominantBaseline="central" fontSize="18" letterSpacing="5" fill="#9a9078" fontFamily={SANS} pointerEvents="none">
            WIN
          </text>
          <text x="753" y="1155" textAnchor="middle" dominantBaseline="central" fontSize={gbp(counted).length > 16 ? 28 : gbp(counted).length > 12 ? 34 : 40} fontWeight="700" fill={counted > 0 ? "#7df09a" : "#f1e8d3"} fontFamily={SERIF} pointerEvents="none">
            {gbp(counted)}
          </text>

          {/* The chips */}
          {CHIPS.map((c, i) => {
            const x = CHIP_X[i];
            const on = chip === c;
            const body = CHIP_COLOURS[c];
            return (
              <g key={c} className={busy ? "rl-off" : "rl-hit"} role="button" aria-label={`Chip of ${gbp(c)}`} aria-pressed={on} onClick={() => setChip(c)}>
                {on && <circle cx={x} cy={1257} r="51" fill="none" stroke="#fff" strokeWidth="5" />}
                <circle cx={x} cy={1257} r="46" fill="transparent" />
                <circle cx={x} cy={1257} r="38" fill={body} stroke="#e8dcc0" strokeWidth="4" />
                <circle cx={x} cy={1257} r="28" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="7 5" opacity=".8" />
                                <text x={x} y={1258} textAnchor="middle" dominantBaseline="central" fontSize={short(c).length > 3 ? 16 : short(c).length > 2 ? 19 : 22} fontWeight="700" fill="#fff" fontFamily={SANS} pointerEvents="none">
                  {short(c)}
                </text>
              </g>
            );
          })}

          {/* Undo, clear, repeat, double */}
          {(
            [
              ["UNDO", undo, stack.length === 0],
              ["CLEAR", clearAll, stack.length === 0],
              ["REPEAT", repeatBet, lastStack.length === 0],
              ["DOUBLE", doubleUp, stack.length === 0]
            ] as [string, () => void, boolean][]
          ).map(([label, fn, none], i) => {
            const x0 = PILL_X[i];
            return (
              <g key={label} className={busy || none ? "rl-off" : "rl-hit"} role="button" aria-label={label} onClick={fn}>
                <rect x={x0} y={1345} width={208} height={60} rx="28" fill="transparent" />
                <text x={x0 + 104} y={1376} textAnchor="middle" dominantBaseline="central" fontSize="24" fontWeight="700" letterSpacing="3" fill={GOLD} fontFamily={SANS} pointerEvents="none">
                  {label}
                </text>
              </g>
            );
          })}

          {/* Auto, spin and fast */}
          <g className="rl-hit" role="button" aria-label={auto ? "Auto play on. Tap to stop." : "Auto play"} aria-pressed={auto} onClick={toggleAuto}>
            <circle cx="155" cy="1512" r="52" fill="transparent" />
            {auto && <circle cx="155" cy="1512" r="37" fill={GOLD} />}
            <text x="155" y="1513" textAnchor="middle" dominantBaseline="central" fontSize="19" fontWeight="700" letterSpacing="1" fill={auto ? "#2a1d02" : GOLD} fontFamily={SANS} pointerEvents="none">
              AUTO
            </text>
          </g>
          <g className="rl-hit" role="button" aria-label={fast ? "Fast spin on. Tap to turn off." : "Fast spin"} aria-pressed={fast} onClick={toggleFast}>
            <circle cx="869" cy="1512" r="52" fill="transparent" />
            {fast && <circle cx="869" cy="1512" r="37" fill={GOLD} />}
            <text x="869" y="1513" textAnchor="middle" dominantBaseline="central" fontSize="19" fontWeight="700" letterSpacing="1" fill={fast ? "#2a1d02" : GOLD} fontFamily={SANS} pointerEvents="none">
              FAST
            </text>
          </g>
          <g className={busy ? "rl-off" : "rl-hit"} role="button" aria-label="Spin" onClick={() => void spin()}>
            <circle cx="511" cy="1512" r="78" fill="transparent" />
            <circle cx="511" cy="1512" r="64" fill={busy ? "#4a4a4a" : "url(#rlSpin)"} stroke="#6b4a10" strokeWidth="3" />
            <text x="511" y="1513" textAnchor="middle" dominantBaseline="central" fontSize="38" fontWeight="700" letterSpacing="3" fill={busy ? "#8a8a8a" : "#2a1d02"} fontFamily={SERIF} pointerEvents="none">
              {busy ? "…" : "SPIN"}
            </text>
          </g>
        </svg>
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
  );
}
