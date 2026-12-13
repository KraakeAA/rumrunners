"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import { commas } from "@/lib/commas";
import { PLINKO_ROWS, PLINKO_RISKS, plinkoTable, type PlinkoRisk } from "@/lib/plinko-tables";

type Props = {
  cash: number;
  onCash: (cash: number) => void;
  maxBet?: number;
};

type Drop = {
  error?: string;
  money?: number;
  bet?: number;
  payout?: number;
  fullPayout?: number;
  rows?: number;
  risk?: string;
  path?: number[];
  bin?: number;
  multiplier?: number;
};

// A ball on its way down, with the whole route already decided by the server.
type Ball = {
  born: number;
  rows: number;
  pts: { x: number; y: number }[];
  ends: number[]; // when each leg finishes, in ms from the start
  rights: number[]; // how many right turns it has made on arriving at each peg row
  next: number; // the next leg whose arrival has not been shown yet
  bet: number;
  win: number;
  mult: number;
  bin: number;
  money: number;
  trail: { x: number; y: number }[];
  landed: boolean;
};

type Spark = { x: number; y: number; vx: number; vy: number; born: number; life: number; colour: string; sq?: boolean };
type Float = { x: number; y: number; text: string; born: number; colour: string };

type Geo = {
  w: number;
  h: number;
  cx: number;
  sp: number;
  rowGap: number;
  top: number;
  pegR: number;
  ballR: number;
  pocketY: number;
  pocketH: number;
  rows: number;
};

const GOLD = "#b9a36a";
const MAX_BALLS = 6;
const FALL_MS = 250;
const HOP_MS = 140;
const LAND_MS = 200;

function makeGeo(w: number, rows: number): Geo {
  const margin = 12;
  const sp = (w - margin * 2) / (rows + 1);
  const rowGap = sp * 0.9;
  const top = 30;
  const pegR = Math.max(2, Math.min(3.4, sp * 0.12));
  const ballR = Math.max(3.5, Math.min(7, sp * 0.27));
  const pocketH = Math.max(22, Math.min(30, sp * 1.1));
  const pocketY = top + (rows - 1) * rowGap + rowGap * 0.95;
  return { w, h: pocketY + pocketH + 10, cx: w / 2, sp, rowGap, top, pegR, ballR, pocketY, pocketH, rows };
}

const pegX = (g: Geo, r: number, j: number) => g.cx + (j - (r + 2) / 2) * g.sp;
const pegY = (g: Geo, r: number) => g.top + r * g.rowGap;

// What colour a pocket is: cool for a loss, then warming up as it pays more.
function pocketColour(m: number): { a: string; b: string; text: string } {
  if (m >= 100) return { a: "#ff5a7a", b: "#a3122f", text: "#fff" };
  if (m >= 20) return { a: "#ff8a4c", b: "#b3470f", text: "#fff" };
  if (m >= 5) return { a: "#ffb938", b: "#b87a08", text: "#2a1a00" };
  if (m >= 2) return { a: "#f4e04a", b: "#a89a1c", text: "#2a2600" };
  if (m >= 1) return { a: "#a7dc78", b: "#4f8a2e", text: "#10260a" };
  return { a: "#58b3ae", b: "#1f6560", text: "#04201e" };
}

const multFull = (m: number) => (m >= 1000 ? m.toLocaleString("en-GB") : m >= 10 ? String(Math.round(m)) : String(m));
const multText = (m: number) => (m >= 1000 ? `${Math.round(m / 100) / 10}k` : m >= 10 ? String(Math.round(m)) : String(m));

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Where a ball is at a moment, from the legs of its route.
function ballAt(g: Geo, b: Ball, t: number): { x: number; y: number } {
  let leg = 0;
  while (leg < b.ends.length - 1 && t >= b.ends[leg]) leg++;
  const start = leg === 0 ? 0 : b.ends[leg - 1];
  const u = Math.min(1, Math.max(0, (t - start) / (b.ends[leg] - start)));
  const p0 = b.pts[leg];
  const p1 = b.pts[leg + 1];
  if (leg === 0) return { x: p0.x, y: p0.y + (p1.y - p0.y) * u * u };
  const hop = g.rowGap * 0.36;
  return { x: p0.x + (p1.x - p0.x) * u, y: p0.y + (p1.y - p0.y) * u * u - hop * 4 * u * (1 - u) };
}

// The part of the board that never moves: felt, rails, funnel, pocket trough, dividers and brass studs.
function buildStatic(g: Geo, dpr: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.round(g.w * dpr);
  c.height = Math.round(g.h * dpr);
  const x = c.getContext("2d");
  if (!x) return c;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);

  const bg = x.createLinearGradient(0, 0, 0, g.h);
  bg.addColorStop(0, "#1f6a45");
  bg.addColorStop(0.55, "#134c2f");
  bg.addColorStop(1, "#092819");
  x.fillStyle = bg;
  x.fillRect(0, 0, g.w, g.h);

  // A faint art deco diamond lattice in gold
  x.strokeStyle = "rgba(214,182,96,0.075)";
  x.lineWidth = 1;
  const step = g.sp * 1.1;
  x.beginPath();
  for (let i = -g.h; i < g.w + g.h; i += step) {
    x.moveTo(i, 0);
    x.lineTo(i + g.h, g.h);
    x.moveTo(i, 0);
    x.lineTo(i - g.h, g.h);
  }
  x.stroke();

  // Spotlight from the top, darker corners
  const glow = x.createRadialGradient(g.cx, 0, 4, g.cx, 0, g.w * 0.9);
  glow.addColorStop(0, "rgba(255,240,170,0.3)");
  glow.addColorStop(1, "rgba(255,240,170,0)");
  x.fillStyle = glow;
  x.fillRect(0, 0, g.w, g.h);
  const vg = x.createRadialGradient(g.cx, g.h * 0.5, g.w * 0.32, g.cx, g.h * 0.5, g.h * 0.85);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.5)");
  x.fillStyle = vg;
  x.fillRect(0, 0, g.w, g.h);

  // Gold rails down both sides, following the outer pegs
  x.lineWidth = 1.6;
  x.strokeStyle = "rgba(236,204,112,0.4)";
  for (const side of [0, 1]) {
    x.beginPath();
    for (let r = 0; r < g.rows; r++) {
      const px = pegX(g, r, side === 0 ? 0 : r + 2);
      const py = pegY(g, r);
      if (r === 0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
    const last = g.rows - 1;
    x.lineTo(pegX(g, last, side === 0 ? 0 : last + 2) + (side === 0 ? -g.sp * 0.5 : g.sp * 0.5), g.pocketY - 2);
    x.stroke();
  }

  // The brass chute the ball is dropped from
  const chute = x.createLinearGradient(g.cx - 11, 0, g.cx + 11, 0);
  chute.addColorStop(0, "#7a5a12");
  chute.addColorStop(0.5, "#f1d27a");
  chute.addColorStop(1, "#7a5a12");
  x.fillStyle = chute;
  x.beginPath();
  x.moveTo(g.cx - 11, 0);
  x.lineTo(g.cx + 11, 0);
  x.lineTo(g.cx + 4.5, 9);
  x.lineTo(g.cx - 4.5, 9);
  x.closePath();
  x.fill();
  x.strokeStyle = "rgba(0,0,0,0.5)";
  x.lineWidth = 1;
  x.stroke();

  // Dark trough behind the pockets, and brass dividers between them
  const half = ((g.rows + 1) * g.sp) / 2;
  x.fillStyle = "rgba(0,0,0,0.55)";
  roundRect(x, g.cx - half, g.pocketY - 3, half * 2, g.pocketH + 6, 5);
  x.fill();
  for (let k = 0; k <= g.rows + 1; k++) {
    const dx = g.cx + (k - g.rows / 2 - 0.5) * g.sp;
    const dv = x.createLinearGradient(dx - 1.2, 0, dx + 1.2, 0);
    dv.addColorStop(0, "#8a6a1c");
    dv.addColorStop(0.5, "#f1d27a");
    dv.addColorStop(1, "#8a6a1c");
    x.fillStyle = dv;
    x.fillRect(dx - 1.2, g.pocketY - 4, 2.4, g.pocketH + 8);
  }

  // Brass studs, each with a shadow and a highlight
  for (let r = 0; r < g.rows; r++) {
    for (let j = 0; j < r + 3; j++) {
      const px = pegX(g, r, j);
      const py = pegY(g, r);
      x.fillStyle = "rgba(0,0,0,0.38)";
      x.beginPath();
      x.arc(px + 1.2, py + 1.8, g.pegR * 1.05, 0, Math.PI * 2);
      x.fill();
      const pg = x.createRadialGradient(px - g.pegR * 0.4, py - g.pegR * 0.45, g.pegR * 0.1, px, py, g.pegR * 1.1);
      pg.addColorStop(0, "#fff7d1");
      pg.addColorStop(0.45, "#e2bd5a");
      pg.addColorStop(1, "#7d5c14");
      x.fillStyle = pg;
      x.beginPath();
      x.arc(px, py, g.pegR, 0, Math.PI * 2);
      x.fill();
    }
  }
  return c;
}

const chipBtn = (on: boolean, off: boolean): CSSProperties => ({
  height: 24,
  minWidth: 36,
  padding: "0 10px",
  borderRadius: 12,
  border: on ? "1px solid #ffeeb0" : "1px solid rgba(214,182,96,.35)",
  background: on ? "linear-gradient(180deg, #f3d37a 0%, #c99a2e 55%, #8f6d1f 100%)" : "linear-gradient(180deg, #357a56 0%, #1d4d37 55%, #143626 100%)",
  boxShadow: on
    ? "0 0 9px rgba(255,210,90,.55), inset 0 1px 0 rgba(255,255,255,.65), 0 1px 2px rgba(0,0,0,.5)"
    : "inset 0 1px 0 rgba(255,255,255,.22), 0 1px 2px rgba(0,0,0,.5)",
  color: on ? "#2a1c02" : "#efe6d2",
  fontFamily: "system-ui, -apple-system, Arial, sans-serif",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 0.2,
  textShadow: on ? "0 1px 0 rgba(255,255,255,.35)" : "0 1px 1px rgba(0,0,0,.6)",
  cursor: off ? "default" : "pointer",
  opacity: off && !on ? 0.5 : 1,
  boxSizing: "border-box",
  touchAction: "manipulation"
});

export default function PlinkoGame({ cash, onCash, maxBet }: Props) {
  const limit = maxBet ?? 100000;
  const [bet, setBet] = useState("");
  const [rows, setRows] = useState(12);
  const [risk, setRisk] = useState<PlinkoRisk>("medium");
  const [flying, setFlying] = useState(0);
  const [auto, setAuto] = useState(false);
  const [sound, setSound] = useState(false);
  const [info, setInfo] = useState(false);
  const [message, setMessage] = useState("");
  const [recent, setRecent] = useState<{ mult: number; win: boolean }[]>([]);
  const [width, setWidth] = useState(340);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const balls = useRef<Ball[]>([]);
  const sparks = useRef<Spark[]>([]);
  const floats = useRef<Float[]>([]);
  const pegHits = useRef<Map<string, number>>(new Map());
  const pocketHits = useRef<Map<number, number>>(new Map());
  const flash = useRef<{ born: number; x: number; colour: string; k: number } | null>(null);
  const shake = useRef(-9999);
  const staticLayer = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const raf = useRef(0);
  const running = useRef(false);
  const pending = useRef(0); // requests sent that have not come back yet
  const shown = useRef(0); // the cash the player sees while balls are still falling
  const lastMoney = useRef<number | null>(null);
  const autoRef = useRef(false);
  const audio = useRef<AudioContext | null>(null);
  const soundRef = useRef(false);
  const cashRef = useRef(cash);
  const onCashRef = useRef(onCash);
  const geoRef = useRef<Geo>(makeGeo(340, 12));
  const tableRef = useRef<number[]>(plinkoTable(12, "medium") ?? []);

  useEffect(() => {
    cashRef.current = cash;
    onCashRef.current = onCash;
  });

  const geo = makeGeo(width, rows);
  const table = plinkoTable(rows, risk) ?? [];
  geoRef.current = geo;
  tableRef.current = table;

  // The sound setting is remembered on this phone.
  useEffect(() => {
    try {
      if (window.localStorage.getItem("rr-plinko-sound") === "1") {
        setSound(true);
        soundRef.current = true;
      }
    } catch {
      // No storage: the setting just does not stick.
    }
  }, []);

  // Short clicks as the ball hits pegs. They only play once the player has switched sound on.
  const blip = useCallback((freq: number, vol = 0.045, ms = 70, type: OscillatorType = "triangle") => {
    if (!soundRef.current) return;
    try {
      if (!audio.current) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        audio.current = new Ctor();
      }
      const ac = audio.current;
      if (ac.state === "suspended") void ac.resume();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + ms / 1000);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + ms / 1000 + 0.02);
    } catch {
      // Sound is a bonus. Never let it break a game.
    }
  }, []);

  const draw = useCallback((now: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const g = geoRef.current;
    const mults = tableRef.current;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(g.w * dpr) || canvas.height !== Math.round(g.h * dpr)) {
      canvas.width = Math.round(g.w * dpr);
      canvas.height = Math.round(g.h * dpr);
    }
    // The felt, the rails, the studs and the dividers never change, so they are drawn once and reused.
    const key = `${g.w}|${g.rows}|${dpr}`;
    if (!staticLayer.current || staticLayer.current.key !== key) staticLayer.current = { key, canvas: buildStatic(g, dpr) };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, g.w, g.h);
    ctx.save();
    // A big win shakes the board for a moment.
    const shakeAge = now - shake.current;
    if (shakeAge < 350) {
      const a = (1 - shakeAge / 350) * 2.6;
      ctx.translate((Math.random() - 0.5) * a * 2, (Math.random() - 0.5) * a * 2);
    }
    ctx.drawImage(staticLayer.current.canvas, 0, 0, g.w, g.h);

    // Pockets: glossy tiles that dip when a ball lands, with a lamp glow above the one that was hit.
    for (let k = 0; k <= g.rows; k++) {
      const m = mults[k] ?? 0;
      const c = pocketColour(m);
      const x = g.cx + (k - g.rows / 2) * g.sp;
      const hitAt = pocketHits.current.get(k);
      const age = hitAt === undefined ? 9999 : now - hitAt;
      const dip = age < 160 ? Math.sin((age / 160) * Math.PI) * 4 : 0;
      const pw = g.sp - 3;
      const px = x - pw / 2;
      const py = g.pocketY + dip;
      if (age < 900) {
        const f = 1 - age / 900;
        const lamp = ctx.createRadialGradient(x, py, 1, x, py, g.sp * 1.6);
        lamp.addColorStop(0, c.a);
        lamp.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.55 * f;
        ctx.fillStyle = lamp;
        ctx.fillRect(x - g.sp * 1.6, py - g.sp * 1.6, g.sp * 3.2, g.sp * 1.6);
        ctx.globalAlpha = 1;
      }
      const grad = ctx.createLinearGradient(0, py, 0, py + g.pocketH);
      grad.addColorStop(0, c.a);
      grad.addColorStop(1, c.b);
      ctx.fillStyle = grad;
      roundRect(ctx, px, py, pw, g.pocketH, 5);
      ctx.fill();
      // Gloss on the top half, and a dark lip where the ball drops in.
      const gloss = ctx.createLinearGradient(0, py, 0, py + g.pocketH * 0.55);
      gloss.addColorStop(0, "rgba(255,255,255,0.38)");
      gloss.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gloss;
      roundRect(ctx, px + 1, py + 1, pw - 2, g.pocketH * 0.55, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(px + 2, py, pw - 4, 2);
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = 1;
      roundRect(ctx, px + 0.5, py + 0.5, pw - 1, g.pocketH - 1, 5);
      ctx.stroke();
      if (age < 900) {
        ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - age / 900)})`;
        roundRect(ctx, px, py, pw, g.pocketH, 5);
        ctx.fill();
      }
      ctx.font = `800 ${Math.max(8, Math.min(12, g.sp * 0.4))}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillText(multText(m), x, py + g.pocketH / 2 + 1.5);
      ctx.fillStyle = c.text;
      ctx.fillText(multText(m), x, py + g.pocketH / 2 + 0.5);
    }

    // Pegs that were just hit light up with a ring.
    pegHits.current.forEach((hitAt, k) => {
      const age = now - hitAt;
      if (age >= 320) return;
      const [rs, js] = k.split(",");
      const x = pegX(g, Number(rs), Number(js));
      const y = pegY(g, Number(rs));
      const f = age / 320;
      ctx.strokeStyle = `rgba(255,244,190,${0.8 * (1 - f)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, g.pegR + 1 + f * g.pegR * 3.2, 0, Math.PI * 2);
      ctx.stroke();
      if (age < 160) {
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(255,244,190,0.95)";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(x, y, g.pegR * 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    });

    // Sparks and confetti
    sparks.current = sparks.current.filter((s) => now - s.born < s.life);
    for (const s of sparks.current) {
      const t = (now - s.born) / 1000;
      const a = 1 - (now - s.born) / s.life;
      ctx.fillStyle = s.colour;
      ctx.globalAlpha = Math.max(0, a);
      const sx = s.x + s.vx * t;
      const sy = s.y + s.vy * t + 220 * t * t;
      if (s.sq) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(t * 9 + s.vx);
        ctx.fillRect(-2.5, -1.5, 5, 3);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Balls: a soft shadow on the felt, a glowing tail, then a shiny gold ball.
    for (const b of balls.current) {
      const tail = b.trail;
      for (let i = 0; i < tail.length; i++) {
        const f = (i + 1) / (tail.length + 1);
        ctx.fillStyle = `rgba(255,190,60,${0.3 * f})`;
        ctx.beginPath();
        ctx.arc(tail[i].x, tail[i].y, g.ballR * (0.35 + 0.5 * f), 0, Math.PI * 2);
        ctx.fill();
      }
      const p = ballAt(g, b, Math.min(now - b.born, b.ends[b.ends.length - 1]));
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.beginPath();
      ctx.ellipse(p.x + g.ballR * 0.35, p.y + g.ballR * 0.55, g.ballR * 0.95, g.ballR * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      const grd = ctx.createRadialGradient(p.x - g.ballR * 0.35, p.y - g.ballR * 0.4, g.ballR * 0.08, p.x, p.y, g.ballR);
      grd.addColorStop(0, "#fffbe6");
      grd.addColorStop(0.35, "#ffd24d");
      grd.addColorStop(0.8, "#c77d00");
      grd.addColorStop(1, "#7a4300");
      ctx.shadowColor = "rgba(255,190,60,0.9)";
      ctx.shadowBlur = 11;
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(p.x, p.y, g.ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(p.x - g.ballR * 0.35, p.y - g.ballR * 0.4, Math.max(1, g.ballR * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // A flash of coloured light from the pocket on a big win
    const fl = flash.current;
    if (fl) {
      const fa = (now - fl.born) / 700;
      if (fa < 1) {
        const r = g.w * (0.2 + 0.55 * fa);
        const gr = ctx.createRadialGradient(fl.x, g.pocketY + g.pocketH / 2, 2, fl.x, g.pocketY + g.pocketH / 2, r);
        gr.addColorStop(0, fl.colour);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = fl.k * 0.5 * (1 - fa);
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, g.w, g.h);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      } else {
        flash.current = null;
      }
    }

    // Winnings floating up out of a pocket
    floats.current = floats.current.filter((f) => now - f.born < 1100);
    for (const f of floats.current) {
      const age = (now - f.born) / 1100;
      ctx.globalAlpha = 1 - age * age;
      ctx.fillStyle = f.colour;
      ctx.font = `800 ${Math.round(14 + (1 - age) * 3)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.shadowColor = "rgba(0,0,0,0.8)";
      ctx.shadowBlur = 4;
      ctx.fillText(f.text, f.x, f.y - age * 34);
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }, []);

  // One step of the animation: move every ball along its route, show pegs it hits, and land the ones that arrive.
  const frame = useCallback(
    (now: number) => {
      const g = geoRef.current;
      for (const b of balls.current) {
        const t = now - b.born;
        // Pegs it has reached since the last frame
        while (b.next < b.ends.length && t >= b.ends[b.next]) {
          const leg = b.next;
          b.next++;
          if (leg < b.rows) {
            pegHits.current.set(`${leg},${b.rights[leg] + 1}`, now);
            blip(380 + leg * 22 + Math.random() * 40, 0.035, 55);
          } else if (!b.landed) {
            b.landed = true;
            pocketHits.current.set(b.bin, now);
            const c = pocketColour(b.mult);
            const x = g.cx + (b.bin - g.rows / 2) * g.sp;
            floats.current.push({
              x,
              y: g.pocketY - 4,
              text: b.win > 0 ? `+£${b.win.toLocaleString("en-GB")}` : `x${multFull(b.mult)}`,
              born: now,
              colour: b.win > b.bet ? "#ffe27a" : "#e8e0d4"
            });
            const n = b.mult >= 20 ? 46 : b.mult >= 5 ? 28 : b.mult >= 2 ? 16 : 6;
            for (let i = 0; i < n; i++) {
              const a = -Math.PI * Math.random();
              const sp = 60 + Math.random() * (b.mult >= 5 ? 170 : 90);
              sparks.current.push({ x, y: g.pocketY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, born: now, life: 600 + Math.random() * 500, colour: i % 3 === 0 ? "#fff6c4" : c.a });
            }
                        if (b.mult >= 5) {
              flash.current = { born: now, x, colour: c.a, k: b.mult >= 20 ? 1 : 0.6 };
            }
            if (b.mult >= 20) {
              shake.current = now;
              const cols = ["#ffd24d", "#ff5a7a", "#7ad7ff", "#a7dc78", "#fff6c4"];
              for (let i = 0; i < 44; i++) {
                const a = -Math.PI * (0.1 + 0.8 * Math.random());
                const sp = 90 + Math.random() * 190;
                sparks.current.push({ x, y: g.pocketY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, born: now, life: 1100 + Math.random() * 700, colour: cols[i % cols.length], sq: true });
              }
            }
            if (b.mult >= 2) {
              blip(520, 0.06, 110, "sine");
              window.setTimeout(() => blip(660, 0.06, 130, "sine"), 90);
              if (b.mult >= 10) window.setTimeout(() => blip(880, 0.06, 220, "sine"), 190);
            } else {
              blip(200, 0.05, 120, "sine");
            }
            // The cash catches up: the winnings are added now, the bet was taken when the ball was let go.
            shown.current += b.win;
            onCashRef.current(shown.current);
            setRecent((r) => [{ mult: b.mult, win: b.win > b.bet }, ...r].slice(0, 12));
            setMessage(
              b.win > b.bet
                ? `x${multFull(b.mult)}! You won £${b.win.toLocaleString("en-GB")}.`
                : b.win > 0
                  ? `x${multFull(b.mult)}. You got £${b.win.toLocaleString("en-GB")} back.`
                  : `x${multFull(b.mult)}. You lost £${b.bet.toLocaleString("en-GB")}.`
            );
          }
        }
        if (!b.landed) {
          const p = ballAt(g, b, t);
          b.trail.push(p);
          if (b.trail.length > 7) b.trail.shift();
        }
      }
      // A ball that has landed stays in its pocket a moment, then goes.
      const before = balls.current.length;
      balls.current = balls.current.filter((b) => !(b.landed && now - b.born > b.ends[b.ends.length - 1] + 450));
      if (balls.current.length !== before) {
        setFlying(balls.current.length + pending.current);
        if (balls.current.length === 0 && pending.current === 0) {
          // Everything is down: show exactly what the server says is in the pocket.
          releaseBalance();
          if (lastMoney.current !== null) {
            shown.current = lastMoney.current;
            onCashRef.current(lastMoney.current);
          }
        }
      }
      draw(now);
      const busy =
        balls.current.length > 0 ||
        sparks.current.length > 0 ||
        floats.current.length > 0 ||
        flash.current !== null ||
        now - shake.current < 400 ||
        [...pocketHits.current.values()].some((t) => now - t < 950) ||
        [...pegHits.current.values()].some((t) => now - t < 340);
      if (busy) {
        raf.current = requestAnimationFrame(frame);
      } else {
        running.current = false;
        pegHits.current.clear();
        pocketHits.current.clear();
        draw(now);
      }
    },
    [blip, draw]
  );

  const kick = useCallback(() => {
    if (running.current) return;
    running.current = true;
    raf.current = requestAnimationFrame(frame);
  }, [frame]);

  // Follow the width of the page, and draw the board whenever its shape changes.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(260, Math.min(560, Math.floor(el.clientWidth) - 2)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    draw(performance.now());
  }, [width, rows, risk, draw]);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      running.current = false;
      autoRef.current = false;
      releaseBalance();
    },
    []
  );

  const locked = flying > 0 || auto;

  async function dropBall(): Promise<boolean> {
    const stake = Number(bet);
    if (!Number.isSafeInteger(stake) || stake < 100) {
      setMessage("The minimum bet is £100.");
      return false;
    }
    if (stake > limit) {
      setMessage(`The maximum bet here is £${limit.toLocaleString("en-GB")}.`);
      return false;
    }
    if (balls.current.length + pending.current >= MAX_BALLS) return true;
    // Cash the player can still put down: what he sees now, less nothing, since the bet comes off the moment a ball drops.
    const have = balls.current.length + pending.current === 0 ? cashRef.current : shown.current;
    if (stake > have) {
      setMessage("You do not have enough cash.");
      return false;
    }
    if (balls.current.length + pending.current === 0) shown.current = cashRef.current;

    pending.current++;
    setFlying(balls.current.length + pending.current);
    holdBalance(60_000);
    // Take the stake off the displayed cash straight away.
    shown.current = have - stake;
    onCashRef.current(shown.current);
    blip(300, 0.04, 60);

    try {
      const response = await fetch("/api/game/plinko", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet: stake, rows, risk })
      });
      const data: Drop = await response.json().catch(() => ({}));
      pending.current--;
      if (!response.ok || !Array.isArray(data.path) || typeof data.bin !== "number") {
        // Nothing was taken: put the stake back on the display.
        shown.current += stake;
        onCashRef.current(shown.current);
        setMessage(data.error || "The ball could not be dropped.");
        setFlying(balls.current.length + pending.current);
        if (balls.current.length === 0 && pending.current === 0) releaseBalance();
        return false;
      }

      const g = geoRef.current;
      const path = data.path;
      const R = path.length;
      const rights: number[] = [0];
      for (let i = 0; i < R; i++) rights.push(rights[i] + path[i]);
      const standY = (r: number) => pegY(g, r) - g.pegR - g.ballR * 0.85;
      const pts: { x: number; y: number }[] = [{ x: g.cx, y: 4 }];
      for (let r = 0; r < R; r++) pts.push({ x: pegX(g, r, rights[r] + 1), y: standY(r) });
      pts.push({ x: g.cx + (data.bin - R / 2) * g.sp, y: g.pocketY + g.ballR + 3 });
      const ends: number[] = [FALL_MS];
      for (let i = 1; i < R; i++) ends.push(ends[i - 1] + HOP_MS);
      ends.push(ends[ends.length - 1] + LAND_MS);

      const win = data.fullPayout ?? data.payout ?? 0;
      lastMoney.current = typeof data.money === "number" ? data.money : lastMoney.current;
      balls.current.push({
        born: performance.now(),
        rows: R,
        pts,
        ends,
        rights,
        next: 0,
        bet: stake,
        win: data.payout ?? win,
        mult: data.multiplier ?? 0,
        bin: data.bin,
        money: data.money ?? 0,
        trail: [],
        landed: false
      });
      setFlying(balls.current.length + pending.current);
      kick();
      return true;
    } catch {
      pending.current--;
      shown.current += stake;
      onCashRef.current(shown.current);
      setMessage("Unable to connect. Please try again.");
      setFlying(balls.current.length + pending.current);
      if (balls.current.length === 0 && pending.current === 0) releaseBalance();
      return false;
    }
  }

  // Auto drops a ball every so often until it is stopped, or something goes wrong.
  async function toggleAuto() {
    if (autoRef.current) {
      autoRef.current = false;
      setAuto(false);
      return;
    }
    autoRef.current = true;
    setAuto(true);
    while (autoRef.current) {
      const ok = await dropBall();
      if (!ok) break;
      await new Promise((r) => window.setTimeout(r, 520));
    }
    autoRef.current = false;
    setAuto(false);
  }

  function setBetTo(n: number) {
    const v = Math.max(100, Math.min(limit, Math.floor(n)));
    setBet(String(v));
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    soundRef.current = next;
    try {
      window.localStorage.setItem("rr-plinko-sound", next ? "1" : "0");
    } catch {
      // Not remembered, that is all.
    }
    if (next) blip(520, 0.05, 90);
  }

  const stakeNow = Number(bet) || 0;

  return (
    <section
      style={{
        width: "calc(100% + 6px)",
        margin: "0 -3px",
        boxSizing: "border-box",
        overflow: "hidden",
        border: `2px solid ${GOLD}`,
        borderRadius: 6,
        background: "radial-gradient(ellipse at 50% 30%, #1f5a3a 0%, #123a25 70%, #0c2a1a 100%)",
        color: "#e8e0d4",
        boxShadow: "0 2px 12px rgba(0,0,0,.65)"
      }}
    >
      <div
        style={{
          padding: "4px 8px",
          minHeight: 36,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          boxSizing: "border-box",
          background: "linear-gradient(180deg, #2a6b47, #123a25)",
          borderBottom: `2px solid ${GOLD}`
        }}
      >
        <strong style={{ color: "#f7efdb", fontFamily: "system-ui, -apple-system, Arial, sans-serif", fontSize: 14, fontWeight: 500, textShadow: "0 1px 2px #000" }}>
          Plinko
        </strong>
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? "Sound on" : "Sound off"}
          title={sound ? "Sound on" : "Sound off"}
          style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", width: 30, height: 30, padding: 0, border: 0, background: "transparent", color: "#f4dfb7", fontSize: 16, cursor: "pointer", opacity: sound ? 1 : 0.55 }}
        >
          {sound ? "🔊" : "🔈"}
        </button>
        <button
          type="button"
          onClick={() => setInfo((v) => !v)}
          aria-expanded={info}
          aria-label="How to play"
          title="How to play"
          style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 24, height: 24, padding: 0, borderRadius: 12, border: "1px solid rgba(244,223,183,.7)", background: info ? "rgba(244,223,183,.25)" : "transparent", color: "#f4dfb7", fontSize: 14, fontWeight: 700, fontFamily: "Georgia, serif", cursor: "pointer" }}
        >
          i
        </button>
      </div>

      <div
        style={{
                    minHeight: 21,
          padding: "3px 8px",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          lineHeight: 1.3,
          color: "#f7efdb",
          background: "rgba(0,0,0,.28)",
          borderBottom: "1px solid rgba(185,163,106,.55)"
        }}
      >
        <span>Rumrunners</span>
      </div>

      {info && (
        <div style={{ margin: "8px auto 0", width: "95%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 6, background: "rgba(0,0,0,.42)", border: "1px solid rgba(185,163,106,.55)", fontFamily: "system-ui, sans-serif", fontSize: 12, lineHeight: 1.45, color: "#f1e8d3" }}>
          <div style={{ fontWeight: 700, color: "#ddc18d", marginBottom: 4 }}>How to play</div>
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            <li>Type your bet, or use ½, 2x and Max.</li>
            <li>Pick a risk. Low pays small wins often. High loses more but the edge pockets pay far more.</li>
            <li>Pick the rows. More rows means bigger top prizes.</li>
            <li>Press Drop ball. It bounces down the pegs and lands in a pocket.</li>
            <li>You are paid your bet times the number on that pocket. Under 1x is a loss, over 1x is a win.</li>
          </ol>
          <div style={{ marginTop: 4, color: "#d4cab2" }}>
            Up to {MAX_BALLS} balls can fall at once. Auto keeps dropping until you stop it. The speaker button turns sound on and off.
          </div>
        </div>
      )}

      <div
        style={{
          margin: "10px auto 8px",
          width: "95%",
          minHeight: 34,
          padding: "5px 8px",
          borderRadius: 6,
          background: "rgba(0,0,0,.35)",
          textAlign: "center",
          fontSize: 11,
          lineHeight: 1.3,
          color: "#f1e8d3",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxSizing: "border-box"
        }}
      >
        <span style={{ fontFamily: "system-ui, sans-serif" }}>{message || "Set your bet, choose your risk and drop the ball."}</span>
      </div>

      <div ref={wrapRef} style={{ width: "93%", margin: "0 auto", maxWidth: 560 }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`Plinko board with ${rows} rows of pegs`}
          style={{ display: "block", width: geo.w, height: geo.h, margin: "0 auto", border: "1px solid #8a8a80", borderRadius: 6, boxShadow: "0 2px 10px rgba(0,0,0,.6)" }}
        />
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4, margin: "6px 8px 0", minHeight: 20 }}>
        {recent.map((r, i) => {
          const c = pocketColour(r.mult);
          return (
            <span
              key={`${i}-${r.mult}`}
              style={{ padding: "1px 6px", borderRadius: 9, fontSize: 10, fontWeight: 700, fontFamily: "system-ui, sans-serif", background: `linear-gradient(180deg, ${c.a}, ${c.b})`, color: c.text, opacity: 1 - i * 0.05 }}
            >
              {multText(r.mult)}x
            </span>
          );
        })}
      </div>

      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 4, flexWrap: "wrap", padding: "8px 8px 0" }}>
        <span style={{ fontSize: 11, color: "#d4cab2", marginRight: 2 }}>Risk</span>
        {PLINKO_RISKS.map((k) => (
          <button key={k} type="button" disabled={locked} onClick={() => setRisk(k)} aria-pressed={risk === k} style={chipBtn(risk === k, locked)}>
            {k === "low" ? "Low" : k === "medium" ? "Medium" : "High"}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 4, flexWrap: "wrap", padding: "6px 8px 0" }}>
        <span style={{ fontSize: 11, color: "#d4cab2", marginRight: 2 }}>Rows</span>
        {PLINKO_ROWS.map((n) => (
          <button key={n} type="button" disabled={locked} onClick={() => setRows(n)} aria-pressed={rows === n} style={chipBtn(rows === n, locked)}>
            {n}
          </button>
        ))}
      </div>

      <div style={{ textAlign: "center", paddingTop: 10, fontSize: 13, color: "#f1e8d3" }}>£{cash.toLocaleString("en-GB")}</div>

      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 6, padding: "8px 8px 2px", boxSizing: "border-box", flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: "#d4cab2" }}>£</span>
        <input
          type="text"
          inputMode="numeric"
          value={commas(bet)}
          onChange={(e) => setBet(e.target.value.replace(/[^0-9]/g, ""))}
          disabled={auto}
          placeholder="Bet"
          aria-label="Plinko bet amount"
          style={{ width: "min(34%, 130px)", height: 30, padding: "0 8px", background: "#f1e8d3", color: "#1b1b18", border: 0, borderRadius: 4, fontSize: 16, boxSizing: "border-box" }}
        />
        <button type="button" disabled={auto} onClick={() => setBetTo((stakeNow || 100) / 2)} style={chipBtn(false, auto)}>
          ½
        </button>
                <button type="button" disabled={auto} onClick={() => setBetTo((stakeNow || 50) * 2)} style={chipBtn(false, auto)}>
          2x
        </button>
        <button type="button" disabled={auto} onClick={() => setBetTo(Math.min(limit, Math.max(100, cash)))} style={chipBtn(false, auto)}>
          Max
        </button>
      </div>

      <div style={{ display: "flex", justifyContent: "center", gap: 8, padding: "6px 8px 4px" }}>
        <button
          type="button"
          onClick={() => void dropBall()}
          disabled={auto || flying >= MAX_BALLS}
          style={{
            padding: "0 22px",
            height: 32,
            borderRadius: 16,
            background: "linear-gradient(180deg, #6aa5ff 0%, #2f6ae0 50%, #1c3f9a 100%)",
            boxShadow: "0 0 10px rgba(80,140,255,.45), inset 0 1px 0 rgba(255,255,255,.55), 0 2px 3px rgba(0,0,0,.55)",
            color: "#fff",
            fontFamily: "system-ui, -apple-system, Arial, sans-serif",
            fontWeight: 700,
            letterSpacing: 0.3,
            textShadow: "0 1px 2px rgba(0,0,0,.55)",
            border: "1px solid #d5e5ff",
            fontSize: 14,
            whiteSpace: "nowrap",
            cursor: auto || flying >= MAX_BALLS ? "default" : "pointer",
            opacity: auto || flying >= MAX_BALLS ? 0.55 : 1,
            touchAction: "manipulation"
          }}
        >
          Drop ball
        </button>
        <button
          type="button"
          onClick={() => void toggleAuto()}
          style={{
            padding: "0 20px",
            height: 32,
            borderRadius: 16,
            background: auto ? "linear-gradient(180deg, #f07a70 0%, #c63a30 50%, #7e1f19 100%)" : "linear-gradient(180deg, #f3d37a 0%, #c99a2e 55%, #8f6d1f 100%)",
            boxShadow: auto
              ? "0 0 10px rgba(240,90,80,.5), inset 0 1px 0 rgba(255,255,255,.45), 0 2px 3px rgba(0,0,0,.55)"
              : "0 0 10px rgba(255,210,90,.4), inset 0 1px 0 rgba(255,255,255,.65), 0 2px 3px rgba(0,0,0,.55)",
            color: auto ? "#fff" : "#2a1c02",
            fontFamily: "system-ui, -apple-system, Arial, sans-serif",
            fontWeight: 700,
            letterSpacing: 0.3,
            textShadow: auto ? "0 1px 2px rgba(0,0,0,.55)" : "0 1px 0 rgba(255,255,255,.35)",
            border: "1px solid rgba(255,244,200,.85)",
            fontSize: 14,
            whiteSpace: "nowrap",
            cursor: "pointer",
            touchAction: "manipulation"
          }}
        >
          {auto ? "Stop auto" : "Auto"}
        </button>
      </div>

      <div style={{ textAlign: "center", fontSize: 11, lineHeight: 1.4, color: "#f1e8d3", padding: "2px 8px 10px" }}>
        <div>
          <b>Maximum bet:</b> £{limit.toLocaleString("en-GB")}
        </div>
      </div>
    </section>
  );
}
