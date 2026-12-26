"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { InfoButton } from "@/components/CasinoInfo";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import { RACE_COLOURS, raceColour } from "@/lib/racetrack";
import { commas } from "@/lib/commas";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Racetrack as a full-screen app screen: a big track with a crowded grandstand, a countdown, a proper
// race, a photo-finish flash and confetti for a win. Same game and same /api/game/racetrack as the website page.

type Result = {
  error?: string;
  money?: number;
  bet?: number;
  payout?: number;
  fullPayout?: number;
  net?: number;
  pick?: string;
  winner?: string;
  takeover?: boolean;
  previousOwner?: string | null;
};

type Props = {
  cash: number;
  onCash: (cash: number) => void;
  ownerName?: string | null;
  ownerCrewColor?: string | null;
  wealth?: string | null;
  maxBet?: number;
  onPlayed?: (info: { takeover: boolean; previousOwner: string | null; payout: number; win?: number }) => void;
  onBack?: () => void;
};

const STAND_H = 66;
const HORSE_W = 26;
const HORSE_H = 45;
const RUN_MS = 2800;
const COATS = ["#6b4423", "#4a2e18", "#8a5a2b", "#3b2414", "#7a4a22"];
const PRESETS = [100, 1000, 5000, 25000];
const NO_LIMIT = 1_000_000_000_000_000;
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Steady "random" numbers, so the crowd and the confetti never jump about between renders.
const rnd = (i: number, n: number) => {
  const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const CROWD = Array.from({ length: 84 }, (_, i) => ({
  x: rnd(i, 1) * 98 + 1,
  y: 6 + Math.floor(rnd(i, 2) * 3) * 14 + rnd(i, 3) * 4,
  c: ["#c9a24a", "#8a2f27", "#2f6fe0", "#d9cfae", "#3d7a3f", "#b9b0a0", "#6b3d8a"][Math.floor(rnd(i, 4) * 7)],
  d: rnd(i, 5) * 1.6,
  s: 5 + rnd(i, 6) * 2.5
}));
const CAMERAS = Array.from({ length: 9 }, (_, i) => ({ x: rnd(i, 7) * 94 + 3, y: 4 + rnd(i, 8) * 40, d: rnd(i, 9) * 3 }));
const CONFETTI = Array.from({ length: 44 }, (_, i) => ({
  x: rnd(i, 11) * 100,
  dx: (rnd(i, 12) - 0.5) * 90,
  d: rnd(i, 13) * 0.7,
  t: 1.6 + rnd(i, 14) * 1.4,
  r: 360 + rnd(i, 15) * 720,
  c: ["#f3d37a", "#dc2f25", "#2f6fe0", "#2ea84a", "#f47bb7", "#ffffff", "#8a3fd0"][Math.floor(rnd(i, 16) * 7)],
  w: 5 + rnd(i, 17) * 5
}));

// A horse seen from above, facing up, with a jockey in the given silks.
function Horse({ silk, coat, edge }: { silk: string; coat: string; edge: string }) {
  return (
    <svg viewBox="0 0 22 38" width={HORSE_W} height={HORSE_H} aria-hidden="true" style={{ display: "block", overflow: "visible", filter: "drop-shadow(2px 4px 2px rgba(0,0,0,.55))" }}>
      <path d="M11 33 q-2 3 -1 5 q1 -2 1 -3 q0 1 1 3 q1 -2 -1 -5z" fill="#1c130c" />
      <ellipse cx="11" cy="22" rx="5.6" ry="10" fill={coat} stroke="#1c130c" strokeWidth="0.6" />
      <ellipse cx="11" cy="8.5" rx="2.7" ry="6" fill={coat} stroke="#1c130c" strokeWidth="0.6" />
      <path d="M8.6 4 l-1 -3.2 l2.2 2z M13.4 4 l1 -3.2 l-2.2 2z" fill="#1c130c" />
      <path d="M4.6 15 v4 M17.4 15 v4 M4.8 26 v4 M17.2 26 v4" stroke="#1c130c" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M5.6 19 l-3 4 M16.4 19 l3 4" stroke={edge} strokeWidth="1.3" strokeLinecap="round" />
      <ellipse cx="11" cy="20.5" rx="4.4" ry="5.2" fill={silk} stroke={edge} strokeWidth="0.8" />
      <circle cx="11" cy="15.8" r="2.6" fill={silk} stroke={edge} strokeWidth="0.8" />
    </svg>
  );
}

// A number that counts up to its value.
function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let f = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - start) / 900);
      setV(Math.round(to * (1 - Math.pow(1 - u, 3))));
      if (u < 1) f = requestAnimationFrame(step);
    };
    f = requestAnimationFrame(step);
    return () => cancelAnimationFrame(f);
  }, [to]);
  return <>{gbp(v)}</>;
}

const CSS = `
.ra{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;font-family:Georgia,'Times New Roman',serif;color:#e8e0d4;min-height:0}
.ra *{box-sizing:border-box}
.ra-hd{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 12px 7px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:44px}
.ra-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.ra-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000;line-height:1.1}
.ra-hd .s{font-size:10px;letter-spacing:1px;color:#b0904a;margin-top:2px}
.ra-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer;font-family:inherit}
.ra-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.ra-own{flex:0 0 auto;display:flex;align-items:center;gap:8px;height:30px;padding:0 12px;border-radius:12px;border:1px solid #6b5a30;background:linear-gradient(180deg,#17231c,#0e1712);font-size:12px}
.ra-own .sq{width:8px;height:14px;border-radius:2px;flex:0 0 auto}
.ra-own .nm{flex:1;min-width:0;color:#8f8873;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ra-own .nm a{color:#f7efdb;font-size:13px;text-decoration:underline;text-decoration-color:#6b5d3a;text-underline-offset:3px}
.ra-own .wl{color:#f3d37a;white-space:nowrap}
.ra-trk{position:relative;flex:1 1 0;min-height:0;border:1.5px solid #a08340;border-radius:18px;overflow:hidden;background:#2e7839}
.ra-turf{position:absolute;left:0;right:0;bottom:0;background:repeating-linear-gradient(180deg,#3a8844 0 26px,#2e7839 26px 52px)}
.ra-lane{position:absolute;bottom:0;border:0;padding:0;margin:0;background:none;border-left:1px dashed rgba(255,255,255,.22);cursor:pointer;touch-action:manipulation;-webkit-appearance:none}
.ra-lane.on{background:linear-gradient(180deg,rgba(255,255,255,.18),rgba(255,255,255,.05));box-shadow:inset 0 0 0 2px #e8341f}
.ra-lane .n{position:absolute;left:0;right:0;bottom:3px;text-align:center;font-size:9px;font-weight:700;color:rgba(255,255,255,.5)}
.ra-stand{position:absolute;left:0;right:0;top:0;background:linear-gradient(180deg,#0e0a07,#241a11 70%,#3a2c1c);border-bottom:4px solid #3a2c1c;pointer-events:none}
.ra-dot{position:absolute;border-radius:50%;animation:raBob 1.3s ease-in-out infinite}
.ra-cam{position:absolute;width:4px;height:4px;border-radius:50%;background:#fff;opacity:0;animation:raCam 3s linear infinite}
.ra-fin{position:absolute;left:0;right:0;height:10px;background:repeating-conic-gradient(#f4f4f0 0 25%,#151515 0 50%) 0 0/10px 10px;pointer-events:none;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.ra-rail{position:absolute;top:0;bottom:0;width:6px;background:linear-gradient(90deg,#fff,#c8c8c0);pointer-events:none}
.ra-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,rgba(255,255,255,.06),rgba(0,0,0,.38) 100%)}
.ra-horse{position:absolute;pointer-events:none}
.ra-horse.run>svg{animation:raGallop .2s ease-in-out infinite}
.ra-horse.win>svg{animation:raWin .5s ease-in-out 6}
.ra-dust{position:absolute;left:50%;width:18px;margin-left:-9px;height:30px;pointer-events:none;background:linear-gradient(180deg,rgba(235,220,170,.55),rgba(235,220,170,0));filter:blur(2px);animation:raDust .25s linear infinite}
.ra-ring{position:absolute;pointer-events:none;width:38px;height:56px;margin-left:-19px;border-radius:50%;border:2px dashed #fff;animation:raSpin 4s linear infinite}
.ra-beam{position:absolute;top:0;bottom:0;pointer-events:none;background:linear-gradient(180deg,rgba(255,226,120,.55),rgba(255,226,120,.08));animation:raBeam 1.6s ease-out both}
.ra-pill{position:absolute;z-index:4;left:50%;transform:translateX(-50%);top:8px;max-width:92%;padding:5px 13px;border-radius:999px;background:rgba(10,14,11,.92);border:1px solid #6b5a30;font-size:12px;color:#f1e8d3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ra-pill.err{border-color:#b3403a;color:#ffd9d2;background:rgba(70,22,20,.95)}
.ra-cd{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.28);pointer-events:none}
.ra-cd b{font-weight:400;font-size:110px;color:#ffe08a;text-shadow:0 0 34px rgba(0,0,0,.8),0 5px 0 #6f5624;animation:raPop .38s ease-out both}
.ra-cd b.go{font-size:78px;letter-spacing:4px;color:#9be39f}
.ra-flash{position:absolute;inset:0;z-index:6;background:#fff;pointer-events:none;animation:raFlash .55s ease-out both}
.ra-res{position:absolute;z-index:7;left:14px;right:14px;top:46%;transform:translateY(-50%);padding:16px 14px 14px;border-radius:20px;text-align:center;background:rgba(10,14,11,.95);border:1.5px solid #a08340;box-shadow:0 10px 34px rgba(0,0,0,.75);animation:raCard .45s cubic-bezier(.2,1.3,.4,1) both;cursor:pointer}
.ra-res small{display:block;font-size:10px;letter-spacing:3px;color:#b0904a;text-transform:uppercase}
.ra-res h3{margin:4px 0 2px;font-weight:400;font-size:28px}
.ra-res h3.w{color:#6fcf6f;text-shadow:0 0 18px rgba(111,207,111,.4)}
.ra-res h3.l{color:#e58a80}
.ra-res .amt{font-size:26px;color:#f3d37a}
.ra-res p{margin:4px 0 0;font-size:12px;color:#9a917b}
.ra-conf{position:absolute;top:-12px;z-index:6;pointer-events:none;border-radius:1px;animation:raConf linear both}
.ra-silks{flex:0 0 auto;display:grid;grid-template-columns:repeat(10,1fr);padding:5px 2px 4px;border:1px solid #2c3a31;border-radius:16px;background:#0e1713}
.ra-silk{border:0;background:none;padding:0;text-align:center;cursor:pointer;touch-action:manipulation;-webkit-appearance:none;color:#d9cfae;font:inherit}
.ra-silk i{display:block;width:27px;height:27px;margin:0 auto;border-radius:50%;border:2px solid rgba(255,255,255,.2);box-shadow:0 2px 5px rgba(0,0,0,.5),inset 0 -6px 8px rgba(0,0,0,.2),inset 0 2px 3px rgba(255,255,255,.35)}
.ra-silk.on i{border:3px solid #fff;box-shadow:0 0 0 2px #e8341f,0 2px 5px rgba(0,0,0,.5)}
.ra-silk span{display:block;font-size:8.5px;margin-top:2px}
.ra-silk.on span{color:#ffe08a}
.ra-bp{flex:0 0 auto;padding:6px 8px 8px;border:1.5px solid #a08340;border-radius:18px;background:linear-gradient(180deg,#1b2a21,#0b110d)}
.ra-row{display:flex;gap:6px}
.ra-pre{flex:1;padding:6px 0;text-align:center;border-radius:10px;border:1px solid #6b5a30;background:rgba(176,144,74,.12);font:13px Georgia,serif;color:#e4c482;cursor:pointer;touch-action:manipulation}
.ra-pre:disabled{opacity:.35}
.ra-in{display:flex;align-items:center;justify-content:center;gap:6px;height:36px;margin-top:5px;border-radius:12px;border:1px solid #3d4a41;background:#0a100c}
.ra-in i{font-style:normal;color:#8f8873;font-size:18px}
.ra-in input{width:60%;background:none;border:0;outline:0;color:#f7efdb;font:22px Georgia,serif;text-align:center}
.ra-lbl{display:flex;justify-content:space-between;font-size:10px;color:#8f8873;margin:3px 2px 0}
.ra-go{display:block;width:100%;margin-top:6px;padding:11px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 14px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;touch-action:manipulation}
.ra-go:disabled{opacity:.75;cursor:default}
@keyframes raBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes raCam{0%,90%,100%{opacity:0}93%{opacity:1;transform:scale(2.4)}96%{opacity:.2}}
@keyframes raGallop{0%,100%{transform:scale(1,1)}50%{transform:scale(1.05,.95)}}
@keyframes raWin{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-6px) scale(1.12)}}
@keyframes raDust{0%{opacity:.9;transform:scaleY(.8)}100%{opacity:.35;transform:scaleY(1.25)}}
@keyframes raSpin{to{transform:rotate(360deg)}}
@keyframes raBeam{0%{opacity:0}25%{opacity:1}100%{opacity:.55}}
@keyframes raPop{0%{transform:scale(1.8);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes raFlash{0%{opacity:.85}100%{opacity:0}}
@keyframes raCard{0%{transform:translateY(-50%) scale(.6);opacity:0}100%{transform:translateY(-50%) scale(1);opacity:1}}
@keyframes raConf{0%{transform:translate3d(0,0,0) rotate(0);opacity:1}100%{transform:translate3d(var(--dx),var(--h),0) rotate(var(--r));opacity:.9}}
`;

export default function RaceApp({ cash, onCash, ownerName, ownerCrewColor, wealth, maxBet, onPlayed, onBack }: Props) {
  const { ref, h } = useAppFit();
  const limit = maxBet ?? NO_LIMIT;
  const [bet, setBet] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [card, setCard] = useState(false);
  const [flash, setFlash] = useState(0);
  const [count, setCount] = useState("");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<number[]>(() => RACE_COLOURS.map(() => 0));
  const [th, setTh] = useState(300);
  const trkRef = useRef<HTMLDivElement>(null);
  const holdUntil = useRef(0);
  const frame = useRef(0);
  const alive = useRef(true);
  const holding = () => Date.now() < holdUntil.current;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelAnimationFrame(frame.current);
      releaseBalance();
    };
  }, []);

  // The track takes whatever height is left, so measure it to place the horses.
  useEffect(() => {
    const el = trkRef.current;
    if (!el) return;
    const measure = () => setTh(Math.max(200, el.clientHeight));
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [h]);

  const bottom0 = 12;
  const bottom1 = th - HORSE_H - (STAND_H + 12);
  const run = Math.max(60, bottom1 - bottom0);

  const resetRunners = () => {
    cancelAnimationFrame(frame.current);
    setProgress(RACE_COLOURS.map(() => 0));
  };

  function choose(key: string) {
    if (busy || holding()) return;
    setPick(key);
    setMessage("");
    setResult(null);
    setCard(false);
    resetRunners();
  }

  // Where each horse ends up: the winner on the line, the rest strung out behind it.
  function finishPositions(winner: string) {
    const others = RACE_COLOURS.filter((c) => c.key !== winner).map((c) => c.key);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    return RACE_COLOURS.map((c) => {
      if (c.key === winner) return 1;
      const place = others.indexOf(c.key);
      return 0.92 - place * 0.04 - Math.random() * 0.015;
    });
  }

  // The race itself: every horse surges and fades along the way, so the lead changes hands, and the winner takes the line.
  function dash(data: Result, onDone: () => void) {
    const targets = finishPositions(data.winner ?? "");
    const wob = RACE_COLOURS.map(() => ({ f: 1.5 + Math.random() * 2.5, p: Math.random() * 6.28, a: 0.05 + Math.random() * 0.05 }));
    const start = performance.now();
    const at = (u: number, i: number) => {
      const base = 1 - Math.pow(1 - u, 1.7);
      const w = wob[i].a * Math.sin(u * wob[i].f * 6.28 + wob[i].p) * Math.sin(u * Math.PI);
      return Math.max(0, Math.min(targets[i], (base + w) * targets[i]));
    };
    const step = (now: number) => {
      const u = Math.min(1, (now - start) / RUN_MS);
      if (u < 1) {
        setProgress(RACE_COLOURS.map((_, i) => at(u, i)));
        frame.current = requestAnimationFrame(step);
      } else {
        setProgress(targets);
        onDone();
      }
    };
    frame.current = requestAnimationFrame(step);
  }

  async function play() {
    if (holding() || busy) return;
    setMessage("");

    const stake = Number(bet);
    if (!Number.isSafeInteger(stake) || stake < 100) {
      setMessage("The minimum bet is £100.");
      return;
    }
    if (stake > limit) {
      setMessage(`The maximum bet is ${gbp(limit)}.`);
      return;
    }
    if (!pick) {
      setMessage("Choose a colour first.");
      return;
    }

    setBusy(true);
        setResult(null);
    setCard(false);
    resetRunners();
    holdBalance(9000);

    try {
      const response = await fetch("/api/game/racetrack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet: stake, colour: pick })
      });
      const data: Result = await response.json();

      if (!response.ok) {
        releaseBalance();
        setMessage(data.error || "The game could not be played.");
        setBusy(false);
        return;
      }

      for (const n of ["3", "2", "1"]) {
        if (!alive.current) return;
        setCount(n);
        await sleep(400);
      }
      if (!alive.current) return;
      setCount("GO!");
      await sleep(380);
      setCount("");
      setRunning(true);

      const win = data.fullPayout ?? data.payout ?? 0;
      dash(data, () => {
        setRunning(false);
        setFlash((f) => f + 1);
        setResult(data);
        setCard(true);
        if (win > 0) holdUntil.current = Date.now() + 1400;
        releaseBalance();
        if (typeof data.money === "number") onCash(data.money);
        if (onPlayed) {
          onPlayed({ takeover: Boolean(data.takeover), previousOwner: data.previousOwner ?? null, payout: data.payout || 0, win });
        }
        setBusy(false);
      });
    } catch {
      releaseBalance();
      setCount("");
      setRunning(false);
      setMessage("Unable to connect. Please try again.");
      setBusy(false);
    }
  }

  const won = (result?.fullPayout ?? result?.payout ?? 0) > 0;
  const winAmount = result?.fullPayout ?? result?.payout ?? 0;
  const pickedName = raceColour(result?.pick ?? "")?.label;
  const winnerName = raceColour(result?.winner ?? "")?.label;
  const stakeNum = Number(bet) || 0;
  const mult = raceColour(pick ?? "")?.mult ?? 0;
  const pickLabel = raceColour(pick ?? "")?.label;
  const winIdx = result ? RACE_COLOURS.findIndex((c) => c.key === result.winner) : -1;

  const setStake = (n: number) => {
    if (busy) return;
    setBet(String(Math.max(0, Math.min(n, limit))));
    setMessage("");
  };

  return (
    <div className="ra" ref={ref} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>

      <div className="ra-hd">
        {onBack && (
          <button type="button" className="b" onClick={onBack}>
            ‹ Home
          </button>
        )}
        <span className="t">Racetrack</span>
        <span className="s">Pick a colour · Win up to {RACE_COLOURS[RACE_COLOURS.length - 1].mult}:1</span>
        <InfoButton game="Racetrack" bare className="c" />
      </div>

      <div className="ra-own">
        {ownerName && ownerCrewColor ? <span className="sq" style={{ background: ownerCrewColor }} /> : null}
        <span className="nm">
          Owner{" "}
          {ownerName ? <a href={`/profile/${encodeURIComponent(ownerName)}`}>{ownerName}</a> : <span style={{ color: "#f7efdb", fontSize: 13 }}>Rumrunners</span>}
        </span>
        {wealth ? <span className="wl">{wealth}</span> : null}
      </div>

      <div className="ra-trk" ref={trkRef}>
        <div className="ra-turf" style={{ top: STAND_H }} />

        {/* Lanes: tap a lane to pick that colour */}
        {RACE_COLOURS.map((c, i) => (
          <button
            key={c.key}
            type="button"
            className={`ra-lane${pick === c.key ? " on" : ""}`}
            style={{ left: `${i * 10}%`, width: "10%", top: STAND_H, borderLeftColor: i === 0 ? "transparent" : undefined }}
            aria-label={`${c.label}, odds ${c.mult} to 1`}
            aria-pressed={pick === c.key}
            onClick={() => choose(c.key)}
          >
            <span className="n">{i + 1}</span>
          </button>
        ))}

        {/* The winning lane lights up */}
        {result && winIdx >= 0 && <div className="ra-beam" style={{ left: `${winIdx * 10}%`, width: "10%", top: STAND_H }} />}

        {/* Grandstand, crowd and bunting */}
        <div className="ra-stand" style={{ height: STAND_H }}>
          {CROWD.map((d, i) => (
            <span key={i} className="ra-dot" style={{ left: `${d.x}%`, top: d.y, width: d.s, height: d.s, background: d.c, animationDelay: `${d.d}s`, animationDuration: running ? "0.45s" : undefined }} />
          ))}
          {CAMERAS.map((d, i) => (
            <span key={i} className="ra-cam" style={{ left: `${d.x}%`, top: d.y, animationDelay: `${d.d}s` }} />
          ))}
          <svg width="100%" height="16" viewBox="0 0 360 16" preserveAspectRatio="none" style={{ position: "absolute", left: 0, right: 0, bottom: -1 }} aria-hidden="true">
            <path d="M0 2 Q180 12 360 2" stroke="#e4c482" strokeWidth="1.2" fill="none" />
            {Array.from({ length: 18 }, (_, i) => {
              const x = 10 + i * 20;
              const y = 2 + 7.5 * Math.sin((x / 360) * Math.PI);
              return <polygon key={i} points={`${x - 5},${y} ${x + 5},${y} ${x},${y + 9}`} fill={["#dc2f25", "#f3d37a", "#2f6fe0", "#2ea84a"][i % 4]} />;
            })}
          </svg>
                  </div>
        <div className="ra-fin" style={{ top: STAND_H + 4 }} />
        <div className="ra-rail" style={{ left: 0 }} />
        <div className="ra-rail" style={{ right: 0 }} />

        {/* The horses */}
        {RACE_COLOURS.map((c, i) => {
          const bot = bottom0 + progress[i] * run;
          const isWin = result?.winner === c.key;
          return (
            <div key={c.key}>
              {running && progress[i] > 0.03 && <div className="ra-dust" style={{ left: `${i * 10 + 5}%`, bottom: bot - 28 }} />}
              <div className={`ra-horse${running ? " run" : ""}${isWin ? " win" : ""}`} style={{ left: `${i * 10 + 5}%`, bottom: bot, marginLeft: -HORSE_W / 2 }}>
                <Horse silk={c.hex} coat={COATS[i % COATS.length]} edge={c.key === "black" ? "#9a9a9a" : "#14100a"} />
              </div>
              {pick === c.key && !running && <div className="ra-ring" style={{ left: `${i * 10 + 5}%`, bottom: bot - 6 }} />}
            </div>
          );
        })}

        <div className="ra-vig" />

        {(message || (!count && !card)) && (
          <div className={`ra-pill${message ? " err" : ""}`}>
            {message ||
              (running ? "And they're off!" : pick ? `You picked ${pickLabel}. Place your bet!` : "Pick a colour and place your bet!")}
          </div>
        )}

        {count && (
          <div className="ra-cd">
            <b key={count} className={count === "GO!" ? "go" : ""}>
              {count}
            </b>
          </div>
        )}

        {flash > 0 && <div key={flash} className="ra-flash" />}

        {result && won && card &&
          CONFETTI.map((p, i) => (
            <span
              key={`${flash}-${i}`}
              className="ra-conf"
              style={
                {
                  left: `${p.x}%`,
                  width: p.w,
                  height: p.w * 0.5,
                  background: p.c,
                  animationDelay: `${p.d}s`,
                  animationDuration: `${p.t}s`,
                  "--dx": `${p.dx}px`,
                  "--h": `${th + 30}px`,
                  "--r": `${p.r}deg`
                } as CSSProperties
              }
            />
          ))}

        {result && card && (
          <div className="ra-res" onClick={() => setCard(false)} role="button" aria-label="Close result">
            <small>{winnerName} wins</small>
            {won ? (
              <>
                <h3 className="w">You won!</h3>
                <div className="amt">
                  <CountUp to={winAmount} />
                </div>
              </>
            ) : (
              <>
                <h3 className="l">You lost</h3>
                <div className="amt" style={{ color: "#e4c482" }}>
                  {gbp(result.bet ?? 0)}
                </div>
              </>
            )}
            <p>You picked {pickedName}. Tap to close.</p>
          </div>
        )}
      </div>

      <div className="ra-silks">
        {RACE_COLOURS.map((c) => (
          <button key={c.key} type="button" className={`ra-silk${pick === c.key ? " on" : ""}`} aria-label={`${c.label}, odds ${c.mult} to 1`} aria-pressed={pick === c.key} onClick={() => choose(c.key)}>
            <i style={{ background: `radial-gradient(circle at 35% 30%, ${c.hex}, ${c.hex}cc)` }} />
            <span>{c.mult}:1</span>
          </button>
        ))}
      </div>

      <div className="ra-bp">
        <div className="ra-row">
          {PRESETS.map((n) => (
            <button key={n} type="button" className="ra-pre" disabled={busy || n > limit} onClick={() => setStake(n)}>
              {gbp(n)}
            </button>
          ))}
          <button type="button" className="ra-pre" disabled={busy} onClick={() => setStake(Math.floor(Math.min(cash, limit)))}>
            Max
          </button>
        </div>
        <div className="ra-in">
          <i>£</i>
          <input
            type="text"
            inputMode="numeric"
            value={commas(bet)}
            onChange={(e) => {
              setBet(e.target.value.replace(/[^0-9]/g, ""));
              setMessage("");
            }}
            disabled={busy}
            placeholder="Bet"
            aria-label="Racetrack bet amount"
          />
        </div>
        <div className="ra-lbl">
          <span>{pick && stakeNum >= 100 ? `Win ${gbp(stakeNum * mult)} if ${pickLabel} comes first` : "Pick a colour and a stake"}</span>
          <span>Max bet {limit >= NO_LIMIT ? "No limit" : gbp(limit)}</span>
        </div>
        <button type="button" className="ra-go" onClick={play} disabled={busy}>
          {busy ? "Racing…" : pick ? `Bet on ${pickLabel}${stakeNum >= 100 ? ` · ${gbp(stakeNum)}` : ""}` : "Pick a colour"}
        </button>
      </div>
    </div>
  );
}
