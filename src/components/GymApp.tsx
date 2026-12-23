"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent as RTouchEvent } from "react";
import { useGame } from "@/components/GameContext";
import { useGymHalf } from "@/components/HalfTimerBadge";
import { clock } from "@/components/EnergyBar";
import { smokesCarry } from "@/lib/smokes";
import { GUNS } from "@/lib/store";
import { agilityBonus, staminaDiscount } from "@/lib/training";

// App only. The Gym: three stats as cards, one big card for the chosen stat, four sessions to train.
// Gymnasium.tsx is the website version and still does the same job; /api/gym is unchanged except it also reports max energy and XP bonuses.

type Session = { key: string; name: string; energy: number; xp: number };
type StatKey = "strength" | "stamina" | "agility";
type Stat = {
  key: StatKey;
  label: string;
  blurb: string;
  level: number;
  into: number;
  needed: number;
  maxed: boolean;
  sessions: Session[];
};
type Data = {
  jailed: boolean;
  maxLevel: number;
  maxEnergy?: number;
  bonuses?: { label: string; pct: number }[];
  stats: Stat[];
  perks: { energySaved: number; jailBonus: number };
};

const GREEN = "#6fcf6f";
const BLUE = "#9fc4e4";

const SUB: Record<StatKey, string> = {
  strength: "Lifting, wrestling and more",
  stamina: "Skipping, running and boxing",
  agility: "Rope work, climbing and sparring"
};
const INTENSITY = ["Light", "Standard", "Hard", "Intense"];

const ICONS: Record<string, string> = {
  strength: "M2 9h2V7h3v10H4v-2H2zm20 0h-2V7h-3v10h3v-2h2zM8 11h8v2H8z",
  stamina: "M13.500 3a2 2 0 110 4 2 2 0 010-4zM9 8l3-1 3 3 3 1-.5 2-3.500-1-1-1-1 4 3 3v5h-2v-4l-3-2-1 3-4 1-.5-2 3-.8L10 12l-3 1v3H5v-4.500z",
  agility: "M12 2a2 2 0 110 4 2 2 0 010-4zM4 8l8 2 8-2 .5 2-6.500 2v3l3 7h-2.200L12 17l-2.300 5H7.500l3-7v-3L4 10z",
  bolt: "M13 2L4 14h6l-1 8 9-12h-6z",
  lock: "M7 10V7a5 5 0 0110 0v3h2v12H5V10zm2 0h6V7a3 3 0 00-6 0z"
};
function Ic({ n, size = 18 }: { n: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flex: "0 0 auto" }}>
      <path d={ICONS[n]} />
    </svg>
  );
}

const fmt = (n: number) => n.toLocaleString("en-GB");
const pct1 = (x: number) => `${Math.round(x * 1000) / 10}%`;

const CSS = `
  .rr-gy { position: relative; display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; }
  .rr-gy-hd { position: relative; display: flex; align-items: center; justify-content: center; padding: 7px 12px 8px; margin-bottom: 6px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #34291a, #14110a); box-shadow: 0 0 12px rgba(176, 144, 74, 0.25); flex: 0 0 auto; min-height: 34px; box-sizing: border-box; }
  .rr-gy-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-gy-hd .t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-gy-hd .b { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 2px; font-family: inherit; font-size: 14px; color: #e4c482; cursor: pointer; }
  .rr-gy-scroll { flex: 1 1 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; padding: 8px 0 2px; }
  .rr-gy-in { display: flex; flex-direction: column; gap: 6px; flex: 0 0 auto; }
  .rr-gy.d1 .rr-gy-s .lu, .rr-gy.d1 .rr-gy-perk .more { display: none; }
  .rr-gy.d1 .rr-gy-in { gap: 5px; }
  .rr-gy.d2 .rr-gy-s .lu, .rr-gy.d2 .rr-gy-perk .more, .rr-gy.d2 .rr-gy-sub { display: none; }
  .rr-gy.d2 .rr-gy-in { gap: 4px; }
  .rr-gy.d2 .rr-gy-pic { height: 96px; }
  .rr-gy.d2 .rr-gy-ttl { top: 58px; font-size: 21px; }
  .rr-gy.d2 .rr-gy-ring { top: 8px; transform: scale(0.82); transform-origin: top right; }
  .rr-gy.d2 .rr-gy-s { padding: 6px 8px 7px; }
  .rr-gy.d2 .rr-gy-s .r { margin: 4px 0 5px; }
  .rr-gy.d3 .rr-gy-s .lu, .rr-gy.d3 .rr-gy-perk, .rr-gy.d3 .rr-gy-sub, .rr-gy.d3 .rr-gy-sc .m, .rr-gy.d3 .rr-gy-lvb { display: none; }
  .rr-gy.d3 .rr-gy-in { gap: 4px; }
  .rr-gy.d3 .rr-gy-pic { height: 84px; }
  .rr-gy.d3 .rr-gy-ttl { top: 48px; font-size: 20px; }
  .rr-gy.d3 .rr-gy-ring { top: 6px; transform: scale(0.72); transform-origin: top right; }
  .rr-gy.d3 .rr-gy-sc { padding: 3px 4px 4px; }
  .rr-gy.d3 .rr-gy-sc svg { display: none; }
  .rr-gy.d3 .rr-gy-bd { padding: 5px 12px 7px; }
  .rr-gy.d3 .rr-gy-s { padding: 5px 8px 6px; }
  .rr-gy.d3 .rr-gy-s .r { margin: 3px 0 5px; }
  .rr-gy.d3 .rr-gy-go { height: 27px; }
  .rr-gy-in.sl-l { animation: rr-gy-sl 0.22s ease-out; }
  .rr-gy-in.sl-r { animation: rr-gy-sr 0.22s ease-out; }
  @keyframes rr-gy-sl { from { opacity: 0.2; transform: translateX(34px); } to { opacity: 1; transform: none; } }
  @keyframes rr-gy-sr { from { opacity: 0.2; transform: translateX(-34px); } to { opacity: 1; transform: none; } }
  .rr-gy-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; flex: 0 0 auto; }
  .rr-gy-sc { border: 1px solid #4a4128; border-radius: 14px; background: linear-gradient(180deg, #1d2620, #121813); padding: 6px 4px 7px; text-align: center; font-family: inherit; color: inherit; cursor: pointer; }
  .rr-gy-sc.on { border: 2px solid #f0d27a; padding: 5px 3px 6px; background: linear-gradient(180deg, #3a3016, #1b1608); box-shadow: 0 0 12px rgba(240, 210, 122, 0.25); }
  .rr-gy-sc svg { display: block; margin: 0 auto 2px; color: #a9a08a; }
  .rr-gy-sc.on svg { color: #f0d27a; }
  .rr-gy-sc b { display: block; font-weight: 400; font-size: 13px; color: #e8dcb8; }
  .rr-gy-sc span { display: block; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #a9a08a; margin-top: 1px; }
  .rr-gy-sc.on span { color: #f0d27a; }
  .rr-gy-sc .m { height: 4px; border-radius: 2px; background: #0b0f0c; margin: 5px 8px 0; overflow: hidden; }
  .rr-gy-sc .m i { display: block; height: 100%; background: linear-gradient(90deg, #c69a48, #f0d27a); }
  .rr-gy-hero { position: relative; flex: 0 0 auto; border: 2px solid #b0904a; border-radius: 20px; overflow: hidden; box-shadow: 0 0 18px rgba(176, 144, 74, 0.25); background: #0a0d0a; }
  .rr-gy-pic { height: 134px; background: #111612 center / cover no-repeat; position: relative; }
  .rr-gy-pic.dark { filter: grayscale(0.8) brightness(0.6); }
  .rr-gy-pic::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 0, 0, 0.1), rgba(0, 0, 0, 0.2) 50%, rgba(8, 10, 8, 0.95)); }
  .rr-gy-ttl { position: absolute; left: 14px; top: 84px; z-index: 2; font-size: 24px; letter-spacing: 2px; color: #f8e7a6; text-shadow: 0 2px 4px #000; }
  .rr-gy-sub { position: absolute; left: 15px; top: 114px; z-index: 2; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #e8dcb8; text-shadow: 0 1px 3px #000; }
  .rr-gy-pills { position: absolute; left: 10px; right: 100px; top: 9px; z-index: 3; display: flex; gap: 6px; flex-wrap: wrap; }
  .rr-gy-pl { font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 0.8px; padding: 4px 9px; border-radius: 99px; background: rgba(0, 0, 0, 0.65); border: 1px solid; white-space: nowrap; display: flex; align-items: center; gap: 4px; }
  .rr-gy-ring { position: absolute; right: 10px; top: 42px; width: 84px; height: 84px; z-index: 3; }
  .rr-gy-ring .t { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .rr-gy-ring small { font-family: Arial, Helvetica, sans-serif; font-size: 8.5px; letter-spacing: 1.5px; color: #cdbb85; }
  .rr-gy-ring b { font-weight: 400; font-size: 28px; line-height: 1; color: #fff3c9; text-shadow: 0 2px 4px #000; }
  .rr-gy-ring em { font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: #a9a08a; font-style: normal; }
  .rr-gy-bd { padding: 7px 12px 9px; }
  .rr-gy-xp { display: flex; justify-content: space-between; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #cdbb85; margin-bottom: 4px; }
  .rr-gy-xp b { font-weight: 400; color: #fff3c9; }
  .rr-gy-bar { height: 14px; border-radius: 8px; background: #0b0f0c; border: 1px solid #6b5d3a; overflow: hidden; position: relative; box-sizing: border-box; }
  .rr-gy-bar i { display: block; height: 100%; background: linear-gradient(180deg, #f0d27a, #b0843a); }
  .rr-gy-bar span { position: absolute; inset: 0; text-align: center; font: 700 9px/12px Arial, Helvetica, sans-serif; color: #fff; text-shadow: 0 1px 1px #000; }
  .rr-gy-perk { margin-top: 7px; border: 1px solid #3f7a55; border-radius: 12px; background: linear-gradient(180deg, rgba(111, 207, 111, 0.12), rgba(111, 207, 111, 0.03)); padding: 5px 9px; font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; line-height: 1.3; color: #dfe9cf; }
  .rr-gy-perk .q { display: block; font-weight: 700; font-size: 9px; letter-spacing: 1.4px; color: ${GREEN}; text-transform: uppercase; margin-bottom: 1px; }
  .rr-gy-perk b { color: #fff3c9; }
  .rr-gy-perk .more { margin-top: 4px; padding-top: 4px; border-top: 1px solid rgba(111, 207, 111, 0.25); }
  .rr-gy-ses { display: grid; grid-template-columns: 1fr 1fr; gap: 9px 7px; flex: 0 0 auto; padding-top: 4px; }
  .rr-gy-s { position: relative; border: 1px solid #5a4d2c; border-radius: 16px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.3)), #1b2822; padding: 7px 8px 8px; }
  .rr-gy-s.no { opacity: 0.55; }
  .rr-gy-s .h { display: flex; align-items: center; gap: 7px; }
  .rr-gy-s .ic { width: 26px; height: 26px; border-radius: 50%; border: 1px solid #6b5d3a; background: #241f12; display: flex; align-items: center; justify-content: center; color: #e4c482; flex: none; }
  .rr-gy-s .n { font-size: 14px; line-height: 1.1; color: #f3e6bd; }
  .rr-gy-lvb { display: flex; gap: 2px; margin-top: 3px; }
  .rr-gy-lvb i { width: 11px; height: 3px; border-radius: 2px; background: #3a3626; }
  .rr-gy-lvb i.on { background: #e4c482; }
  .rr-gy-s .r { display: flex; align-items: baseline; justify-content: space-between; margin: 6px 0 2px; }
  .rr-gy-s .r b { font-weight: 400; font-size: 21px; color: #fff3c9; }
  .rr-gy-s .r b small { font-family: Arial, Helvetica, sans-serif; font-size: 9px; letter-spacing: 1px; color: #a9a08a; margin-left: 2px; }
  .rr-gy-s .r span { font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #cdbb85; display: flex; align-items: center; gap: 3px; }
  .rr-gy-s .lu { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #8fcf8f; margin-bottom: 5px; min-height: 13px; }
  .rr-gy-best { position: absolute; right: 8px; top: -8px; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 8.5px; letter-spacing: 1px; padding: 2px 8px; border-radius: 99px; background: linear-gradient(180deg, #e0be66, #a8893f); color: #2a1f08; border: 1px solid #fff3c9; }
  .rr-gy-go { width: 100%; display: flex; align-items: center; justify-content: center; height: 30px; border-radius: 99px; border: 1px solid #f0d27a; background: linear-gradient(180deg, #a8893f, #5a4620); color: #fff8e0; font-family: Georgia, serif; font-size: 13px; letter-spacing: 1.3px; text-transform: uppercase; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25); cursor: pointer; }
  .rr-gy-go.off { border-color: #4a4128; background: #1a1812; color: #8a826a; box-shadow: none; font-family: Arial, Helvetica, sans-serif; font-size: 11px; letter-spacing: 0.5px; text-transform: none; cursor: default; }
  .rr-gy-go:disabled { opacity: 0.6; }
  .rr-gy-jail { flex: 0 0 auto; margin-top: 2px; border: 1px solid #5a7fa0; border-radius: 20px; background: linear-gradient(180deg, rgba(159, 196, 228, 0.14), rgba(159, 196, 228, 0.04)); padding: 22px 16px; text-align: center; }
  .rr-gy-jail h4 { margin: 8px 0 4px; font-weight: 400; font-size: 20px; letter-spacing: 2px; color: #cfe2f3; text-transform: uppercase; }
  .rr-gy-jail p { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; line-height: 1.45; color: #b9cde0; }
  .rr-gy-top { flex: 0 0 auto; border: 1px solid #3f7a55; border-radius: 16px; background: linear-gradient(180deg, rgba(111, 207, 111, 0.12), rgba(111, 207, 111, 0.03)); padding: 16px 14px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.45; color: #dfe9cf; }
  .rr-gy-dim { position: absolute; inset: 0; z-index: 20; background: rgba(0, 0, 0, 0.6); }
  .rr-gy-pop { position: absolute; left: 50%; top: 44%; transform: translate(-50%, -50%); width: 292px; max-width: 92%; box-sizing: border-box; z-index: 21; border: 2px solid #f0d27a; border-radius: 22px; background: radial-gradient(ellipse at 50% 0, rgba(240, 210, 122, 0.3), #14180f 60%, #070906); padding: 16px 16px 14px; text-align: center; box-shadow: 0 0 40px rgba(240, 210, 122, 0.35), 0 12px 40px #000; }
  .rr-gy-pop .c { width: 50px; height: 50px; border-radius: 50%; border: 2px solid #f0d27a; background: #2a2417; margin: 0 auto 6px; display: flex; align-items: center; justify-content: center; color: #f0d27a; }
  .rr-gy-pop .k { font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 2px; color: ${GREEN}; }
  .rr-gy-pop h4 { margin: 3px 0 1px; font-weight: 400; font-size: 23px; letter-spacing: 2px; color: #f8e7a6; text-transform: uppercase; }
  .rr-gy-pop .big { font-size: 36px; color: #fff3c9; line-height: 1.1; }
  .rr-gy-pop p { margin: 4px 0 10px; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.4; color: #cdbb85; }
  .rr-gy-toast { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); z-index: 22; max-width: 86%; padding: 8px 16px; border-radius: 14px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.35; color: #fff; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.65); pointer-events: none; transition: opacity 0.7s ease; }
`;
export default function GymApp({
  onEnergy,
  onLevels
}: {
  onEnergy: (energy: number) => void;
  onLevels: (levels: { strength: number; stamina: number; agility: number }) => void;
}) {
  const { energy, go } = useGame();
  const rootRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [active, setActive] = useState<StatKey>("strength");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; good: boolean } | null>(null);
  const [toastOn, setToastOn] = useState(false);
  const [up, setUp] = useState<{ key: StatKey; level: number } | null>(null);
  const gym = useGymHalf();
  const halved = gym.active;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [dens, setDens] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [tick, setTick] = useState(0);
  const lastSig = useRef("");
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [slide, setSlide] = useState<"l" | "r" | "">("");

  // Fills the space between the top of the page and the bottom tab bar, and the page itself does not scroll.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    const fit = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const bar = document.querySelector(".rr-app-bar");
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      const top = root.getBoundingClientRect().top;
      setFitH(Math.max(300, Math.floor(barTop - top - 4)));
    };
    fit();
    const ticks = [150, 400, 900, 1800].map((ms) => window.setTimeout(fit, ms));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(body);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      ticks.forEach((x) => window.clearTimeout(x));
      ro?.disconnect();
      vv?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  const load = useCallback(async (): Promise<Data | null> => {
    try {
      const r = await fetch("/api/gym", { cache: "no-store" });
      if (!r.ok) return null;
      const d: Data = await r.json();
      setData(d);
      onLevels({
        strength: d.stats.find((s) => s.key === "strength")?.level ?? 0,
        stamina: d.stats.find((s) => s.key === "stamina")?.level ?? 0,
        agility: d.stats.find((s) => s.key === "agility")?.level ?? 0
      });
      return d;
    } catch {
      return null;
    }
  }, [onLevels]);

  useEffect(() => {
    load();
  }, [load]);

  // When Maisie's favour runs out, fetch the normal energy costs again.
  const wasHalved = useRef(false);
  useEffect(() => {
    if (wasHalved.current && !halved) load();
    wasHalved.current = halved;
  }, [halved, load]);

  // A result floats in the middle of the screen and fades.
  useEffect(() => {
    if (!toast) {
      setToastOn(false);
      return;
    }
    setToastOn(true);
    const fade = window.setTimeout(() => setToastOn(false), 2200);
    const gone = window.setTimeout(() => setToast(null), 2900);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [toast]);

  // Nothing on this page scrolls. If it does not fit, it gets tighter step by step, and as a last resort a little smaller.
  const sig = `${fitH}|${active}|${data ? `${data.jailed}${data.stats.map((x) => `${x.level}${x.maxed}`).join("")}${(data.bonuses ?? []).length}` : "-"}|${halved}`;
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !fitH || !data) return;
    if (lastSig.current !== sig) {
      lastSig.current = sig;
      setDens(0);
      setZoom(1);
      setTick((n) => n + 1);
      return;
    }
    if (el.scrollHeight <= el.clientHeight + 1) return;
    if (dens < 3) setDens(dens + 1);
    else setZoom(Math.max(0.6, (zoom * el.clientHeight) / el.scrollHeight));
  }, [sig, dens, zoom, fitH, data, tick]);

  async function train(stat: StatKey, session: string) {
    if (busy) return;
    setBusy(true);
    const before = data?.stats.find((x) => x.key === stat)?.level ?? 0;
    try {
      const r = await fetch("/api/gym", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stat, session })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.energy === "number") onEnergy(j.energy);
      const fresh = await load();
      const after = fresh?.stats.find((x) => x.key === stat)?.level ?? before;
      if (r.ok && after > before) setUp({ key: stat, level: after });
      else setToast({ text: r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."), good: r.ok });
    } catch {
      setToast({ text: "Could not reach the server.", good: false });
    } finally {
      setBusy(false);
    }
  }

  // What reaching a level gives you, in plain words, for each stat.
  function perkLines(key: StatKey, level: number, next: number): { title: string; main: ReactNode; more?: ReactNode } {
    if (key === "strength") {
      const gun = GUNS.find((g) => (g.strength ?? 0) > level);
      return {
        title: `Level ${next} gives you`,
        main: (
          <>
            Room for <b>{smokesCarry(next)} cases</b> on a smuggling run, up from {smokesCarry(level)}. Smuggling is where you sell cigarettes and cigars by the case.
          </>
        ),
        more: gun ? (
          <>
            Next gun in the Store: <b>{gun.name}</b> at level {gun.strength}. Strength also helps you in shootouts.
          </>
        ) : (
          <>You can already hold every gun in the Store. Strength also helps you in shootouts.</>
        )
      };
    }
    if (key === "stamina") {
      return {
        title: `Level ${next} gives you`,
        main: (
          <>
            <b>{Math.round(staminaDiscount(next) * 100)}% less energy</b> on crimes and auto theft (now {Math.round(staminaDiscount(level) * 100)}%). Your energy also comes back faster.
          </>
        )
      };
    }
    return {
      title: `Level ${next} gives you`,
      main: (
        <>
          <b>{pct1(agilityBonus(next))} better chance</b> when you break someone out of jail (now {pct1(agilityBonus(level))}).
        </>
      )
    };
  }

  // Swipe left or right anywhere on the page to move between Strength, Stamina and Agility.
  function swipeStart(e: RTouchEvent) {
    const t = e.touches[0];
    touch.current = t ? { x: t.clientX, y: t.clientY } : null;
  }
  function swipeEnd(e: RTouchEvent) {
    const s = touch.current;
    touch.current = null;
    const t = e.changedTouches[0];
    if (!s || !t || !data || up || busy) return;
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const keys = data.stats.map((x) => x.key);
    const i = keys.indexOf(active);
    const j = dx < 0 ? i + 1 : i - 1;
    if (j < 0 || j >= keys.length) return;
    setSlide(dx < 0 ? "l" : "r");
    setActive(keys[j]);
  }
    const stat = data?.stats.find((x) => x.key === active) ?? data?.stats[0];
  const bonus = (data?.bonuses ?? []).reduce((sum, b) => sum + b.pct, 0) / 100;
  const maxEnergy = data?.maxEnergy ?? 0;
  const ringLen = 2 * Math.PI * 38;

  let body: ReactNode = <div className="rr-gy-top">Loading…</div>;
  if (data && stat) {
    const pct = stat.maxed ? 100 : Math.min(100, Math.round((stat.into / Math.max(1, stat.needed)) * 100));
    const next = Math.min(data.maxLevel, stat.level + 1);
    const shownXp = (x: Session) => Math.round(x.xp * (1 + bonus));
    const bestIdx = stat.sessions.reduce((b, x, i, arr) => (shownXp(x) / x.energy > shownXp(arr[b]) / arr[b].energy ? i : b), 0);
    const perk = perkLines(stat.key, stat.level, next);
    const left = Math.max(0, stat.needed - stat.into);

    body = (
      <>
        <div className="rr-gy-stats">
          {data.stats.map((x) => {
            const p = x.maxed ? 100 : Math.min(100, Math.round((x.into / Math.max(1, x.needed)) * 100));
            return (
              <button key={x.key} type="button" className={`rr-gy-sc${x.key === active ? " on" : ""}`} onClick={() => { setSlide(""); setActive(x.key); }}>
                <Ic n={x.key} size={22} />
                <b>{x.label}</b>
                <span>Level {x.level}</span>
                <div className="m"><i style={{ width: `${p}%` }} /></div>
              </button>
            );
          })}
        </div>

        <div className="rr-gy-hero">
          <div className={`rr-gy-pic${data.jailed ? " dark" : ""}`} style={{ backgroundImage: `url(/images/gym/${stat.key}.png)` }} />
          <div className="rr-gy-pills">
            {maxEnergy > 0 && (
              <span className="rr-gy-pl" style={{ color: "#8fe3a1", borderColor: "#3f8f4e" }}>
                <Ic n="bolt" size={11} />
                ENERGY {energy}/{maxEnergy}
              </span>
            )}
            {halved && (
              <span className="rr-gy-pl" style={{ color: "#f0c14b", borderColor: "#f0c14b" }}>
                HALF ENERGY {clock(Math.ceil(gym.left / 1000))}
              </span>
            )}
            {(data.bonuses ?? []).map((b) => (
              <span key={b.label} className="rr-gy-pl" style={{ color: BLUE, borderColor: BLUE }}>
                {b.label} +{b.pct}% XP
              </span>
            ))}
          </div>
          <div className="rr-gy-ttl">{stat.label}</div>
          <div className="rr-gy-sub">{SUB[stat.key]}</div>
          <div className="rr-gy-ring">
            <svg width="84" height="84" viewBox="0 0 84 84">
              <circle cx="42" cy="42" r="38" fill="rgba(8,10,8,0.78)" stroke="#2a2417" strokeWidth="6" />
              <circle
                cx="42"
                cy="42"
                r="38"
                fill="none"
                stroke="#f0d27a"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringLen}
                strokeDashoffset={ringLen * (1 - pct / 100)}
                transform="rotate(-90 42 42)"
              />
            </svg>
            <div className="t">
              <small>LEVEL</small>
              <b>{stat.level}</b>
              <em>of {data.maxLevel}</em>
            </div>
          </div>
          <div className="rr-gy-bd">
            <div className="rr-gy-xp">
              <span>{stat.maxed ? "Fully trained" : `Next: level ${next}`}</span>
              <span>{stat.maxed ? "MAX" : (<><b>{fmt(stat.into)}</b> / {fmt(stat.needed)} xp</>)}</span>
            </div>
            <div className="rr-gy-bar">
              <i style={{ width: `${pct}%` }} />
              <span>{pct}%</span>
            </div>
            {!data.jailed && !stat.maxed && (
              <div className="rr-gy-perk">
                <span className="q">{perk.title}</span>
                {perk.main}
                {perk.more && <div className="more">{perk.more}</div>}
              </div>
            )}
          </div>
        </div>

        {data.jailed ? (
          <div className="rr-gy-jail">
            <span style={{ color: BLUE }}><Ic n="lock" size={34} /></span>
            <h4>Locked up</h4>
            <p>There is no training behind bars. Get out first, then come back to the gym.</p>
            <button type="button" className="rr-gy-go" style={{ marginTop: 12, height: 36, borderColor: BLUE, background: "linear-gradient(180deg, #4a6a88, #26384a)" }} onClick={() => go("Jail")}>
              Go to jail
            </button>
          </div>
        ) : stat.maxed ? (
          <div className="rr-gy-top">You have trained {stat.label} to the top. There is nothing more to learn here.</div>
        ) : (
          <div className="rr-gy-ses">
            {stat.sessions.map((x, i) => {
              const xp = shownXp(x);
              const can = energy >= x.energy;
              const need = Math.max(1, Math.ceil(left / Math.max(1, xp)));
              return (
                <div key={x.key} className={`rr-gy-s${can ? "" : " no"}`}>
                  {i === bestIdx && <div className="rr-gy-best">BEST VALUE</div>}
                  <div className="h">
                    <div className="ic"><Ic n={stat.key} size={15} /></div>
                    <div>
                      <div className="n">{x.name}</div>
                      <div className="rr-gy-lvb" title={INTENSITY[i] ?? ""}>
                        {[0, 1, 2, 3].map((k) => (
                          <i key={k} className={k <= i ? "on" : ""} />
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="r">
                    <b>+{xp}<small>XP</small></b>
                    <span style={{ color: halved ? "#f0c14b" : undefined }}>
                      <Ic n="bolt" size={12} />
                      {x.energy}
                    </span>
                  </div>
                  <div className="lu">{need === 1 ? "1 session to level up" : `${fmt(need)} sessions to level up`}</div>
                  {can ? (
                    <button type="button" className="rr-gy-go" disabled={busy} onClick={() => train(stat.key, x.key)}>
                      Train
                    </button>
                  ) : (
                    <div className="rr-gy-go off">Needs {x.energy} energy</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </>
    );
  }

  const upText = up
    ? up.key === "strength"
      ? `You can now carry ${smokesCarry(up.level)} cases when smuggling.${GUNS.some((g) => g.strength === up.level) ? ` You can now use the ${GUNS.find((g) => g.strength === up.level)?.name}.` : ""}`
      : up.key === "stamina"
        ? `Crimes and auto theft now cost you ${Math.round(staminaDiscount(up.level) * 100)}% less energy.`
        : `Your chance of breaking someone out of jail is now ${pct1(agilityBonus(up.level))} better.`
    : "";

  return (
    <div ref={rootRef} className={`rr-gy d${dens}`} style={{ height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" }}>
      <style>{CSS}</style>
      <div className="rr-gy-hd">
        <button type="button" className="b" onClick={() => go("Home")}>‹ Home</button>
        <span className="t">Gym</span>
      </div>
      <div className="rr-gy-scroll" ref={scrollRef} onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
        <div key={active} className={`rr-gy-in${slide ? ` sl-${slide}` : ""}`} style={zoom < 1 ? { zoom } : undefined}>{body}</div>
      </div>

      {toast && (
        <div className="rr-gy-toast" role="status" style={{ opacity: toastOn ? 1 : 0, background: toast.good ? "#24472b" : "#682a26", border: `1px solid ${toast.good ? "#3f8f4e" : "#b13f38"}` }}>
          {toast.text}
        </div>
      )}

      {up && (
        <>
          <div className="rr-gy-dim" onClick={() => setUp(null)} />
          <div className="rr-gy-pop" role="dialog">
            <div className="c"><Ic n={up.key} size={28} /></div>
            <div className="k">LEVEL UP</div>
            <h4>{data?.stats.find((x) => x.key === up.key)?.label}</h4>
            <div className="big">Level {up.level}</div>
            <p>{upText}</p>
            <button type="button" className="rr-gy-go" style={{ height: 36 }} onClick={() => setUp(null)}>
              Continue
            </button>
          </div>
        </>
      )}
    </div>
  );
}
