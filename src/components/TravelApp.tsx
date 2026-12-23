"use client";

import { useCallback, useEffect, useState } from "react";
import { CITY_STORIES, RAIL_MINUTES } from "@/lib/era";
import { CITY_LIST } from "@/lib/venues";
import { slugify } from "@/components/GameImage";
import { GoldIcon } from "@/components/CurrencyIcons";
import { useGame } from "@/components/GameContext";
import { GOLD_SHOP, goldCost } from "@/lib/goldshop";
import { FREE_OC_RESET, FREE_TRAVEL_RESET } from "@/lib/testing";
import { borderHeatNow } from "@/lib/borderheat";
import { useAppFit } from "@/lib/useAppFit";

// App only. Travel: a station card, a Railway / Drive switch, and the other cities as tickets.
// Travel.tsx is the website version. /api/travel and /api/gold are unchanged.

type DriveCar = {
  id: string;
  key?: string;
  name: string;
  plate: string;
  city: string;
  speed: number;
  boot: number;
  damage: number;
  heat: number;
  trips: Record<string, { miles: number; minutes: number }>;
  fuel: number;
  here: boolean;
  inTransit: boolean;
};
type TravelData = {
  cities: string[];
  currentCity: string;
  canTravel: boolean;
  cooldownUntil: string | null;
  cooldownTotalMs?: number;
  crates?: number;
  car?: DriveCar | null;
  driveCooldown?: { canTravel: boolean; cooldownUntil: string | null; cooldownTotalMs?: number };
  borderHeatRaw?: number;
  borderHeatAt?: string | null;
};
type Arrival = { city: string; welcome: string; history: string; vehicle: string; minutes: number; note: string };

const clock = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
const trip = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes} min`);
const cityPic = (name: string) => `url(/images/cities/${slugify(name)}.webp)`;

const CSS = `
  .rr-tv { position: relative; display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; transition: opacity 0.15s ease-out; }
  .rr-tv-hd { position: relative; display: flex; align-items: center; justify-content: center; padding: 7px 12px 8px; margin-bottom: 8px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #34291a, #14110a); box-shadow: 0 0 12px rgba(176, 144, 74, 0.25); flex: 0 0 auto; min-height: 34px; box-sizing: border-box; }
  .rr-tv-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-tv-hd .t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-tv-hd .b { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 2px; font-family: inherit; font-size: 14px; color: #e4c482; cursor: pointer; }
  .rr-tv-hero { position: relative; flex: 0 0 auto; border: 2px solid #b0904a; border-radius: 22px; overflow: hidden; box-shadow: 0 0 22px rgba(176, 144, 74, 0.3); background: #0a0d0a; }
  .rr-tv-hero.hot { border-color: #c4503f; box-shadow: 0 0 22px rgba(196, 80, 63, 0.3); }
  .rr-tv-pic { height: 104px; background: #111612 center 45% / cover no-repeat; position: relative; }
  .rr-tv-pic::after { content: ""; position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 40%, transparent 25%, rgba(0, 0, 0, 0.6)), linear-gradient(180deg, rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.3) 50%, #0a0d0a); }
  .rr-tv-pl { position: absolute; left: 10px; top: 10px; z-index: 4; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 0.9px; padding: 4px 10px; border-radius: 99px; background: rgba(0, 0, 0, 0.7); border: 1px solid; display: flex; align-items: center; gap: 5px; }
  .rr-tv-pl i { width: 7px; height: 7px; border-radius: 50%; }
  .rr-tv-in { position: absolute; left: 16px; top: 56px; z-index: 3; }
  .rr-tv-in small { display: block; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 9px; letter-spacing: 2px; color: #cdbb85; }
  .rr-tv-in b { font-weight: 400; font-size: 27px; letter-spacing: 2px; color: #f8e7a6; text-shadow: 0 2px 6px #000; }
  .rr-tv-board { position: absolute; right: 12px; top: 48px; z-index: 3; text-align: right; }
  .rr-tv-board small { display: block; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 8.5px; letter-spacing: 1.6px; color: #cdbb85; margin-bottom: 3px; }
  .rr-tv-flip { display: inline-flex; gap: 3px; align-items: center; }
  .rr-tv-flip i { font-style: normal; width: 22px; height: 32px; border-radius: 5px; background: linear-gradient(180deg, #1c1c1a 48%, #0b0b0a 52%); border: 1px solid #3a3320; display: flex; align-items: center; justify-content: center; font: 700 20px Arial, Helvetica, sans-serif; color: #f0d27a; box-shadow: inset 0 0 6px #000; }
  .rr-tv-flip b { font: 700 18px Arial, Helvetica, sans-serif; color: #f0d27a; margin: 0 1px; }
  .rr-tv-flip.rd i { color: #8fe3a1; }
  .rr-tv-bd { padding: 4px 14px 12px; }
  .rr-tv-bar { height: 7px; border-radius: 5px; background: #0b0f0c; border: 1px solid #4a4128; overflow: hidden; }
  .rr-tv-bar i { display: block; height: 100%; transition: width 1s linear; }
  .rr-tv-heat { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #e8b3ac; }
  .rr-tv-heat .b { flex: 1; height: 7px; border-radius: 4px; background: #0e1411; border: 1px solid #5b3a36; overflow: hidden; }
  .rr-tv-heat .b i { display: block; height: 100%; }
  .rr-tv-route { display: flex; align-items: flex-start; justify-content: space-between; position: relative; margin: 10px 6px 0; padding-top: 2px; }
  .rr-tv-route::before { content: ""; position: absolute; left: 8px; right: 8px; top: 8px; height: 2px; background: repeating-linear-gradient(90deg, #6b5d3a 0 6px, transparent 6px 10px); }
  .rr-tv-route div { position: relative; z-index: 1; text-align: center; width: 60px; font-family: Arial, Helvetica, sans-serif; font-size: 9.5px; color: #8a826a; }
  .rr-tv-route div i { display: block; width: 12px; height: 12px; border-radius: 50%; margin: 2px auto 4px; background: #1a1812; border: 2px solid #6b5d3a; }
  .rr-tv-route div.on { color: #f0d27a; }
  .rr-tv-route div.on i { background: #f0d27a; border-color: #fff3c9; box-shadow: 0 0 10px rgba(240, 210, 122, 0.8); }
  .rr-tv-mode { display: flex; gap: 6px; margin: 8px 0; flex: 0 0 auto; }
  .rr-tv-mode button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 7px 0; border-radius: 99px; border: 1px solid #4a4128; background: #141a16; font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; color: #a9a08a; cursor: pointer; }
  .rr-tv-mode button.on { border-color: #f0d27a; background: linear-gradient(180deg, #3a3016, #1b1608); color: #f0d27a; box-shadow: 0 0 10px rgba(240, 210, 122, 0.2); }
  .rr-tv-car { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; border: 1px solid #5a4d2c; border-radius: 16px; padding: 6px 10px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.3)), #1b2822; margin-bottom: 8px; }
  .rr-tv-car .im { width: 70px; height: 42px; border-radius: 9px; background: #111612; border: 1px solid #6b5d3a; flex: none; overflow: hidden; }
  .rr-tv-car .im img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .rr-tv-car .n { flex: 1; min-width: 0; }
  .rr-tv-car .n b { display: block; font-weight: 400; font-size: 14px; color: #f3e6bd; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-tv-car .n span { display: block; font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #a89f86; }
  .rr-tv-car .st { display: flex; gap: 10px; text-align: center; }
  .rr-tv-car .st div { font-family: Arial, Helvetica, sans-serif; font-size: 9px; letter-spacing: 1px; color: #a9a08a; }
  .rr-tv-car .st b { display: block; font: 400 15px Georgia, serif; color: #fff3c9; letter-spacing: 0; }
  .rr-tv-warn { flex: 0 0 auto; margin: -2px 0 8px; font-family: Arial, Helvetica, sans-serif; font-size: 11px; line-height: 1.4; color: #e0a24f; text-align: center; }
  .rr-tv-nocar { flex: 0 0 auto; margin-bottom: 8px; border: 1px solid #5a4d2c; border-radius: 16px; padding: 10px 12px; background: #1b2822; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.45; color: #c9bfa6; text-align: center; }
  .rr-tv-grid { flex: 0 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
  .rr-tv-t { position: relative; border: 1px solid #6b5d3a; border-radius: 16px; background: linear-gradient(180deg, #223029, #161e19); box-shadow: 0 3px 8px rgba(0, 0, 0, 0.5); }
  .rr-tv-t.ask { border-color: #f0d27a; box-shadow: 0 0 14px rgba(240, 210, 122, 0.3); }
  .rr-tv-t .p { height: 92px; border-radius: 15px 15px 0 0; position: relative; background: radial-gradient(ellipse at 50% 40%, #2a3a27, #0f1511); }
  .rr-tv-t .p::before { content: ""; position: absolute; inset: 8px 0 4px; background: var(--img) center / contain no-repeat; filter: sepia(1) saturate(1.8) brightness(0.85) drop-shadow(0 0 8px rgba(240, 210, 122, 0.4)); opacity: 0.8; }
  .rr-tv-t .tg { position: absolute; left: 8px; top: 7px; z-index: 2; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 8.5px; letter-spacing: 1.2px; color: #cdbb85; background: rgba(0, 0, 0, 0.55); border: 1px solid #4a4128; border-radius: 99px; padding: 2px 7px; }
  .rr-tv-t .perf { position: relative; height: 0; border-top: 2px dashed #3a3320; margin: 0 10px; }
  .rr-tv-t .perf::before, .rr-tv-t .perf::after { content: ""; position: absolute; top: -9px; width: 16px; height: 16px; border-radius: 50%; background: #0a0b0e; border: 1px solid #6b5d3a; }
  .rr-tv-t .perf::before { left: -19px; clip-path: inset(0 0 0 50%); }
  .rr-tv-t .perf::after { right: -19px; clip-path: inset(0 50% 0 0); }
  .rr-tv-t .nm { padding: 7px 10px 0; font-size: 16px; letter-spacing: 1px; color: #f8e7a6; }
  .rr-tv-t .rg { padding: 1px 10px 6px; font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #a89f86; }
  .rr-tv-t .rg em { font-style: normal; color: #ddc18d; }
  .rr-tv-go { display: flex; align-items: center; justify-content: center; width: calc(100% - 20px); margin: 0 10px 10px; height: 30px; border-radius: 99px; border: 1px solid #f0d27a; background: linear-gradient(180deg, #a8893f, #5a4620); color: #fff8e0; font-family: Georgia, serif; font-size: 12.5px; letter-spacing: 1.3px; text-transform: uppercase; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25); cursor: pointer; }
  .rr-tv-go.w { border-color: #4a4128; background: #1a1812; color: #9a917b; box-shadow: none; font: 700 12px Arial, Helvetica, sans-serif; letter-spacing: 0.5px; text-transform: none; cursor: default; }
  .rr-tv-go.cf { border-color: #fff3c9; background: linear-gradient(180deg, #e0c36a, #8a6a1f); color: #2a1f08; font-weight: 700; }
  .rr-tv-rs { flex: 0 0 auto; display: flex; gap: 6px; margin-top: 9px; }
  .rr-tv-rs button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 5px; height: 34px; border-radius: 99px; border: 1px solid #d6d6cc; background: linear-gradient(180deg, #a2a29c, #5e5e58); font: 12px Georgia, serif; color: #fff; cursor: pointer; }
  .rr-tv-rs button:disabled { opacity: 0.55; cursor: default; }
  .rr-tv.cp .rr-tv-pic { height: 80px; }
  .rr-tv.cp .rr-tv-in { top: 38px; }
  .rr-tv.cp .rr-tv-in b { font-size: 23px; }
  .rr-tv.cp .rr-tv-board { top: 32px; }
  .rr-tv.cp .rr-tv-route { margin-top: 6px; }
  .rr-tv.cp .rr-tv-t .p, .rr-tv.dr .rr-tv-t .p { height: 74px; }
  .rr-tv.cp.dr .rr-tv-t .p { height: 54px; }
  .rr-tv.cp.dr .rr-tv-route { display: none; }
  .rr-tv.dr .rr-tv-t .nm { font-size: 15px; }
  .rr-tv.dr .rr-tv-go { height: 28px; }
  .rr-tv.dr .rr-tv-route { display: none; }
  .rr-tv-dim { position: absolute; inset: 0; z-index: 20; background: rgba(0, 0, 0, 0.62); }
  .rr-tv-pop { position: absolute; left: 50%; top: 44%; transform: translate(-50%, -50%); width: 332px; max-width: 94%; box-sizing: border-box; z-index: 21; border: 2px solid #f0d27a; border-radius: 22px; background: radial-gradient(ellipse at 50% 0, rgba(240, 210, 122, 0.3), #14180f 60%, #070906); overflow: hidden; box-shadow: 0 0 40px rgba(240, 210, 122, 0.35), 0 12px 40px #000; text-align: center; }
  .rr-tv-pop .p { height: 140px; position: relative; background: radial-gradient(ellipse at 50% 40%, #2a3a27, #0f1511); }
  .rr-tv-pop .p::before { content: ""; position: absolute; inset: 8px 0 6px; background: var(--img) center / contain no-repeat; filter: sepia(1) saturate(1.8) brightness(0.9) drop-shadow(0 0 12px rgba(240, 210, 122, 0.5)); }
  .rr-tv-pop .p::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 55%, #10130d); }
  .rr-tv-pop .k { font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 2px; color: #6fcf6f; }
  .rr-tv-pop h4 { margin: 2px 0 6px; font-weight: 400; font-size: 26px; letter-spacing: 3px; color: #f8e7a6; text-transform: uppercase; }
  .rr-tv-pop p { margin: 0 18px 8px; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.45; color: #cdbb85; }
  .rr-tv-pop .nt { color: #ddc18d; }
  .rr-tv-pop .by { margin: 0 18px 10px; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #8a826a; }
  .rr-tv-pop .rr-tv-go { width: calc(100% - 36px); margin: 0 18px 16px; height: 36px; }
  .rr-tv-toast { position: absolute; left: 50%; top: 36%; transform: translate(-50%, -50%); z-index: 22; max-width: 86%; padding: 8px 16px; border-radius: 14px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.35; color: #fff; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.65); pointer-events: none; transition: opacity 0.7s ease; }
`;
export default function TravelApp({
  onArrive,
  isAdmin = false,
  onChanged
}: {
  onArrive: (city: string) => void;
  isAdmin?: boolean;
  onChanged?: () => void;
}) {
  const { go: goPage } = useGame();
  const { ref, h } = useAppFit();
  const [data, setData] = useState<TravelData | null>(null);
  const [tab, setTab] = useState<"rail" | "drive">("rail");
  const [confirm, setConfirm] = useState("");
  const [confirmReset, setConfirmReset] = useState<"travel" | "travelheat" | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const [toast, setToast] = useState<{ text: string; good: boolean } | null>(null);
  const [toastOn, setToastOn] = useState(false);
  const [loadErr, setLoadErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/travel", { cache: "no-store" });
      const b = await r.json();
      if (!r.ok) {
        setLoadErr(b.error || "Unable to load travel information.");
        return;
      }
      setLoadErr("");
      setData(b as TravelData);
    } catch {
      setLoadErr("Unable to connect. Please try again.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!confirm) return;
    const t = window.setTimeout(() => setConfirm(""), 4000);
    return () => window.clearTimeout(t);
  }, [confirm]);

  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  useEffect(() => {
    if (!toast) {
      setToastOn(false);
      return;
    }
    setToastOn(true);
    const fade = window.setTimeout(() => setToastOn(false), 2600);
    const gone = window.setTimeout(() => setToast(null), 3300);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [toast]);

  const resetItem = GOLD_SHOP.find((i) => i.key === "travel");
  const resetCost = resetItem ? goldCost(resetItem, FREE_OC_RESET, FREE_TRAVEL_RESET) : 10;
  const heatItem = GOLD_SHOP.find((i) => i.key === "travelheat");
  const heatCost = heatItem ? goldCost(heatItem, FREE_OC_RESET, FREE_TRAVEL_RESET) : 20;

  async function post(payload: Record<string, unknown>, url = "/api/travel") {
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      return { ok: r.ok, body: await r.json().catch(() => ({})) };
    } catch {
      return { ok: false, body: { error: "Unable to connect. Please try again." } };
    }
  }

  async function resetTimer(item: "travel" | "travelheat") {
    if (busy) return;
    const cost = item === "travel" ? resetCost : heatCost;
    if (cost > 0 && confirmReset !== item) {
      setConfirmReset(item);
      return;
    }
    setConfirmReset(null);
    setBusy(true);
    const { ok, body } = await post({ item }, "/api/gold");
    setToast({ text: ok ? body.message || "Your travel wait is cleared." : body.error || "That could not be completed.", good: ok });
    if (ok) {
      await load();
      onChanged?.();
    }
    setBusy(false);
  }

  async function travel(destination: string, driving: boolean) {
    if (busy || !data) return;
    setBusy(true);
    setConfirm("");
    const { ok, body } = await post({ action: driving ? "drive" : "travel", destination });
    setBusy(false);
    if (!ok) {
      setToast({ text: body.error || "Your journey could not be completed.", good: false });
      if (body.cooldownUntil) {
        if (body.mode === "drive") setData({ ...data, driveCooldown: { canTravel: false, cooldownUntil: body.cooldownUntil } });
        else setData({ ...data, cooldownUntil: body.cooldownUntil });
      }
      return;
    }
    const extra = body.message && (body.crashed || body.seized || body.borderHeat > 0) ? String(body.message) : "";
    setArrival({
      city: body.currentCity,
      welcome: body.welcome,
      history: body.history,
      vehicle: body.vehicle,
      minutes: body.minutes,
      note: extra
    });
    setData({ ...data, currentCity: body.currentCity });
    onArrive(body.currentCity);
    load();
  }

  if (!data) {
    return (
      <div ref={ref} className="rr-tv" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        <div className="rr-tv-hd">
          <button type="button" className="b" onClick={() => goPage("Home")}>‹ Home</button>
          <span className="t">Travel</span>
        </div>
        <div className="rr-tv-nocar">{loadErr || "Checking the timetables..."}</div>
      </div>
    );
  }
    const car = data.car ?? null;
  const driving = tab === "drive";
  const modeWait = driving ? data.driveCooldown : data;
  const waitMs = modeWait?.cooldownTotalMs && modeWait.cooldownTotalMs > 0 ? modeWait.cooldownTotalMs : RAIL_MINUTES * 60_000;
  const remaining = modeWait?.cooldownUntil ? Math.max(0, new Date(modeWait.cooldownUntil).getTime() - now) : 0;
  const heat = borderHeatNow(data.borderHeatRaw ?? 0, data.borderHeatAt, now);
  const heatLeftMin = Math.ceil((heat / 15) * 10);
  const canTravel = isAdmin || remaining === 0;
  const pct = remaining > 0 ? Math.max(0, Math.min(100, 100 - (remaining / waitMs) * 100)) : 100;
  const compact = (h ?? 700) < 640;
  const clk = clock(remaining);
  const hot = heat > 0;
  const heatColour = heat >= 60 ? "#e0584f" : heat >= 30 ? "#e0a24f" : "#6fcf6f";
  const dests = data.cities.filter((c) => c !== data.currentCity);
  const stations = CITY_LIST.map((c) => c.name);

  return (
    <div ref={ref} className={`rr-tv${compact ? " cp" : ""}${driving ? " dr" : ""}`} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="rr-tv-hd">
        <button type="button" className="b" onClick={() => goPage("Home")}>‹ Home</button>
        <span className="t">Travel</span>
      </div>

      <div className={`rr-tv-hero${hot ? " hot" : ""}`}>
        <div className="rr-tv-pic" style={{ backgroundImage: "url(/images/banners/railway.webp)" }} />
        {hot ? (
          <div className="rr-tv-pl" style={{ color: "#f0a69a", borderColor: "#c4503f" }}>
            <i style={{ background: "#e25a48", boxShadow: "0 0 8px #e25a48" }} />
            POLICE ON YOUR TAIL
          </div>
        ) : canTravel ? (
          <div className="rr-tv-pl" style={{ color: "#8fe3a1", borderColor: "#3f8f4e" }}>
            <i style={{ background: "#6fcf6f", boxShadow: "0 0 8px #6fcf6f" }} />
            {driving ? "READY TO DRIVE" : "TRAIN READY"}
          </div>
        ) : (
          <div className="rr-tv-pl" style={{ color: "#f0d08a", borderColor: "#b0904a" }}>
            <i style={{ background: "#e4c04d", boxShadow: "0 0 8px #e4c04d" }} />
            WAITING
          </div>
        )}
        <div className="rr-tv-in">
          <small>YOU ARE IN</small>
          <b>{data.currentCity}</b>
        </div>
        <div className="rr-tv-board">
          <small>{canTravel ? (driving ? "NEXT DRIVE" : "NEXT TRAIN") : "TRAVEL AGAIN IN"}</small>
          {canTravel ? (
            <div className="rr-tv-flip rd">
              {"READY".split("").map((ch, i) => (
                <i key={i}>{ch}</i>
              ))}
            </div>
          ) : (
            <div className="rr-tv-flip">
              {clk.split("").map((ch, i) => (ch === ":" ? <b key={i}>:</b> : <i key={i}>{ch}</i>))}
            </div>
          )}
        </div>
        <div className="rr-tv-bd">
          <div className="rr-tv-bar">
            <i style={{ width: `${canTravel ? 100 : pct}%`, background: canTravel ? "linear-gradient(90deg, #3f8f3f, #6fcf6f)" : "linear-gradient(90deg, #8a7038, #e4c04d)" }} />
          </div>
          {hot ? (
            <div className="rr-tv-heat">
              <span>Border heat</span>
              <div className="b"><i style={{ width: `${Math.min(100, heat)}%`, background: heatColour }} /></div>
              <span>{heat}% · {heatLeftMin} min</span>
            </div>
          ) : (
            <div className="rr-tv-route">
              {stations.map((s) => (
                <div key={s} className={s === data.currentCity ? "on" : ""}>
                  <i />
                  {s}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rr-tv-mode">
        <button type="button" className={!driving ? "on" : ""} onClick={() => { setTab("rail"); setConfirm(""); }}>🚂 Railway</button>
        <button type="button" className={driving ? "on" : ""} onClick={() => { setTab("drive"); setConfirm(""); }}>🚗 Drive</button>
      </div>

      {driving &&
        (car ? (
          <>
            <div className="rr-tv-car">
              <div className="im">
                {car.key && <img src={`/images/cars/${car.key}.webp`} alt="" onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />}
              </div>
              <div className="n">
                <b>{car.name}</b>
                <span>{car.plate} · {car.inTransit ? "on a freight train" : `in ${car.city}`}</span>
              </div>
              <div className="st">
                <div><b>{car.boot}</b>BOOT</div>
                <div><b style={{ color: car.damage >= 35 ? "#e0584f" : car.damage > 0 ? "#e0a24f" : "#6fcf6f" }}>{car.damage}%</b>DAMAGE</div>
              </div>
            </div>
            {!car.here && (
              <div className="rr-tv-warn">
                {car.inTransit ? "Your car is still on the freight train. It can't be driven until it arrives." : `Your car is in ${car.city}. Go there (or ship it here) to drive it.`}
              </div>
            )}
          </>
        ) : (
          <div className="rr-tv-nocar">
            You have no car equipped.
            <br />
            Open the Cars page, choose a car and press Equip.
          </div>
        ))}

      <div className="rr-tv-grid">
        {dests.map((c) => {
          const asking = confirm === c;
          const r = CITY_LIST.find((x) => x.name === c)?.region ?? "";
          const t = car?.trips?.[c];
          const blocked = !canTravel || busy || (driving && !(car && car.here));
          return (
            <div key={c} className={`rr-tv-t${asking ? " ask" : ""}`}>
              <div className="p" style={{ ["--img" as string]: cityPic(c) }}>
                {!driving && <div className="tg">SINGLE</div>}
              </div>
              <div className="perf" />
              <div className="nm">{c}</div>
              <div className="rg">{driving && t ? <em>{t.miles} mi · {trip(t.minutes)}</em> : r}</div>
              <button
                type="button"
                disabled={blocked}
                className={`rr-tv-go${blocked ? " w" : asking ? " cf" : ""}`}
                onClick={() => (asking ? travel(c, driving) : setConfirm(c))}
              >
                {!canTravel ? clk : asking ? "Confirm" : driving ? `Drive${car ? ` (£${car.fuel})` : ""}` : "Travel"}
              </button>
            </div>
          );
        })}
      </div>

      {(remaining > 0 || heat > 0) && !isAdmin && (
        <div className="rr-tv-rs">
          {remaining > 0 && (
            <button type="button" disabled={busy} onClick={() => resetTimer("travel")}>
              {confirmReset === "travel" ? "Tap again to spend" : "Reset timer"}
              <GoldIcon size={12} />
              {resetCost}
            </button>
          )}
          {heat > 0 && (
            <button type="button" disabled={busy} onClick={() => resetTimer("travelheat")}>
              {confirmReset === "travelheat" ? "Tap again to spend" : "Reset timer and heat"}
              <GoldIcon size={12} />
              {heatCost}
            </button>
          )}
        </div>
      )}

      {arrival && (
        <>
          <div className="rr-tv-dim" onClick={() => setArrival(null)} />
          <div className="rr-tv-pop" role="dialog">
            <div className="p" style={{ ["--img" as string]: cityPic(arrival.city) }} />
            <div className="k">YOU HAVE ARRIVED</div>
            <h4>{arrival.city}</h4>
            <p>{arrival.welcome}. {arrival.history || CITY_STORIES[arrival.city]?.history}</p>
            {arrival.note && <p className="nt">{arrival.note}</p>}
            <div className="by">You travelled by {arrival.vehicle}. You can travel again in {arrival.minutes} minutes.</div>
            <button type="button" className="rr-tv-go" onClick={() => setArrival(null)}>Continue</button>
          </div>
        </>
      )}

      {toast && (
        <div className="rr-tv-toast" role="status" style={{ opacity: toastOn ? 1 : 0, background: toast.good ? "#24472b" : "#682a26", border: `1px solid ${toast.good ? "#3f8f4e" : "#b13f38"}` }}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
