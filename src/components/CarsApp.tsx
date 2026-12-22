"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { heatZone, needsShipping, PLATE_COST, SHIP_CITIES, SHIP_MINUTES } from "@/lib/era";
import { clock } from "@/components/EnergyBar";
import { commas } from "@/lib/commas";
import { useGame } from "@/components/GameContext";

// App only. The Cars page: a showroom for one car at a time, a list for doing jobs on several, and the garage.
// Same server calls and rules as the website Cars page (CarsPage.tsx / CarsPanel.tsx / GaragePanel.tsx); this only draws them differently.

type Car = {
  id: string;
  key: string;
  name: string;
  tier: number;
  plate: string;
  plateChanged: boolean;
  exposedUntil: string | null;
  shipArrivesAt: string | null;
  canWork: boolean;
  originCity: string;
  city: string;
  heat: number;
  damage: number;
  repairCost: number;
  shipCost: number;
  speed: number;
  boot: number;
  equipped: boolean;
  loaded: number;
  garaged: boolean;
  favourite: boolean;
  listed: "market" | "auction" | null;
  listing: { price: number; currency: string } | null;
  hasShipped: boolean;
  sell: number;
};

type Job = "plate" | "repair" | "ship" | "drop" | "sell" | "store";

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const digitsOnly = (v: string) => v.replace(/\D/g, "");
const CITY_CODES: Record<string, string> = { London: "LON", Birmingham: "BIR", Manchester: "MAN", Liverpool: "LIV", Glasgow: "GLA" };
const short = (city: string) => CITY_CODES[city] ?? city.slice(0, 3).toUpperCase();
const HEAT_WORD = { green: "low", amber: "medium", red: "high" } as const;
const GREEN = "#6fcf6f";
const AMBER = "#e0a24f";
const RED = "#e0584f";
const BLUE = "#9fc4e4";

const ICONS: Record<string, string> = {
  plate: "M4 7h16a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V9a2 2 0 012-2zm1 3v4h14v-4z",
  wrench: "M15 3a5 5 0 00-4.700 6.700L3 17l4 4 7.300-7.300A5 5 0 1019 6l-3 3-2-2 3-3a5 5 0 00-2-1z",
  train: "M7 3h10a3 3 0 013 3v9a3 3 0 01-3 3l2 3h-2l-1.500-2h-7L7 21H5l2-3a3 3 0 01-3-3V6a3 3 0 013-3zm0 3v4h10V6zm1.500 7a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm7 0a1.500 1.500 0 100 3 1.500 1.500 0 000-3z",
  home: "M12 3l10 8h-3v9h-5v-6h-4v6H5v-9H2z",
  tag: "M3 3h8l10 10-8 8L3 11zm4 3a1.500 1.500 0 100 3 1.500 1.500 0 000-3z",
  bin: "M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7z",
  star: "M12 2l3 6.500 7 .8-5.200 4.800 1.400 7L12 17.600 5.800 21l1.400-7L2 9.300l7-.8z"
};
function Ic({ n, size = 18 }: { n: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flex: "0 0 auto" }}>
      <path d={ICONS[n]} />
    </svg>
  );
}

function HeatBars({ heat }: { heat: number }) {
  const zone = heatZone(heat);
  const lit = zone === "red" ? 3 : zone === "amber" ? 2 : 1;
  const colour = zone === "red" ? RED : zone === "amber" ? AMBER : GREEN;
  return (
    <span title={`Heat: ${HEAT_WORD[zone]}`} aria-label={`Heat: ${HEAT_WORD[zone]}`} style={{ display: "inline-flex", alignItems: "center", gap: 2, height: 14, flexShrink: 0 }}>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ width: 5, height: 13, borderRadius: 1, background: i < lit ? colour : "#2d3731" }} />
      ))}
    </span>
  );
}

// The car's picture on the street. If the file is missing the name shows instead.
function CarPic({ k, name, cls }: { k: string; name: string; cls: string }) {
  const [bad, setBad] = useState("");
  if (bad === k) return <div className={`${cls} none`}>{name}</div>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={cls} src={`/images/cars/${k}.webp`} alt={name} onError={() => setBad(k)} />
  );
}

const CSS = `
  .rr-cr { position: relative; display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; }
  .rr-cr-hd { position: relative; display: flex; align-items: center; justify-content: center; padding: 7px 12px 8px; margin-bottom: 5px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #34291a, #14110a); box-shadow: 0 0 12px rgba(176, 144, 74, 0.25); flex: 0 0 auto; min-height: 34px; box-sizing: border-box; }
  .rr-cr-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-cr-hd .t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-cr-hd .b { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 2px; font-family: inherit; font-size: 14px; color: #e4c482; cursor: pointer; }
  .rr-cr-hd .v { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #e4c482; border: 1px solid #6b5d3a; border-radius: 99px; padding: 4px 10px; background: rgba(0, 0, 0, 0.3); cursor: pointer; }
  .rr-cr-seg { display: flex; flex: 0 0 auto; border: 1px solid #a08340; border-radius: 99px; background: #101713; padding: 3px; gap: 3px; margin-bottom: 5px; }
  .rr-cr-seg button { flex: 1; min-width: 0; border: 1px solid transparent; border-radius: 99px; background: none; padding: 6px 0; font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; color: #b7ad93; cursor: pointer; }
  .rr-cr-seg button.on { background: linear-gradient(180deg, #9a7f3e, #5a4620); color: #fff8e0; border-color: #e4c482; font-weight: 700; }
  .rr-cr-seg.small button { padding: 4px 0; font-size: 11.5px; }
  .rr-cr-scroll { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; display: flex; flex-direction: column; gap: 6px; padding-bottom: 2px; position: relative; }
  .rr-cr-msg { flex: 0 0 auto; border: 1px solid #6b5d3a; border-radius: 12px; background: #2a2417; color: #ddc18d; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.35; padding: 6px 10px; }
  .rr-cr-msg.bad { border-color: #a0443c; background: #2a1715; color: #e8a89a; }
  .rr-cr-hero { position: relative; flex: 0 0 auto; border: 2px solid #b0904a; border-radius: 20px; overflow: hidden; background: linear-gradient(180deg, #1c2418, #0a0d0a); box-shadow: 0 0 18px rgba(176, 144, 74, 0.25); }
  .rr-cr-bg { position: relative; height: 168px; background: center 60% / cover no-repeat, linear-gradient(180deg, #243020, #0e130d); touch-action: pan-y; }
  .rr-cr-bg::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 0, 0, 0.1), rgba(0, 0, 0, 0.05) 45%, rgba(8, 10, 8, 0.96)); }
  .rr-cr-car { position: absolute; left: 50%; bottom: -4px; width: 285px; max-width: 86%; transform: translateX(-50%); filter: drop-shadow(0 10px 8px rgba(0, 0, 0, 0.7)); z-index: 2; animation: rrCrIn 0.25s ease-out; }
  .rr-cr-car.none { bottom: 30px; text-align: center; font-size: 20px; color: #f3e6bd; filter: none; }
  @keyframes rrCrIn { from { opacity: 0; transform: translateX(-46%) scale(0.97); } to { opacity: 1; transform: translateX(-50%); } }
  .rr-cr-arr { position: absolute; top: 66px; width: 32px; height: 32px; border-radius: 50%; border: 1px solid #b0904a; background: rgba(0, 0, 0, 0.55); color: #f7efdb; font-size: 19px; line-height: 1; display: flex; align-items: center; justify-content: center; z-index: 3; cursor: pointer; padding: 0; }
  .rr-cr-pill { position: absolute; top: 9px; left: 50%; transform: translateX(-50%); font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 1.2px; padding: 4px 10px; border-radius: 99px; z-index: 3; background: rgba(0, 0, 0, 0.65); border: 1px solid; white-space: nowrap; }
  .rr-cr-cnt { position: absolute; top: 9px; right: 12px; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #cdbb85; z-index: 3; background: rgba(0, 0, 0, 0.55); padding: 3px 9px; border-radius: 99px; border: 1px solid #4a4128; }
  .rr-cr-star { position: absolute; top: 5px; left: 9px; z-index: 3; background: none; border: 0; padding: 4px; cursor: pointer; color: #6a6552; text-shadow: 0 1px 3px #000; }
  .rr-cr-star.on { color: #e4c04d; }
  .rr-cr-info { position: relative; z-index: 3; padding: 0 12px 10px; margin-top: -6px; }
  .rr-cr-nm { display: flex; align-items: center; gap: 8px; }
  .rr-cr-nm b { flex: 1; min-width: 0; font-weight: 400; font-size: 20px; letter-spacing: 1px; color: #f8e7a6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-cr-plate { flex: 0 0 auto; background: #141414; color: #e8e4d4; border: 1px solid #c9c5b4; border-radius: 7px; font-weight: 700; font-size: 11px; letter-spacing: 0.8px; padding: 2px 8px; white-space: nowrap; }
  .rr-cr-route { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #c9bfa6; margin-top: 3px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .rr-cr-steps { display: flex; align-items: flex-start; margin-top: 8px; font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: #a9a08a; }
  .rr-cr-st { display: flex; flex-direction: column; align-items: center; gap: 3px; flex: none; width: 64px; text-align: center; }
  .rr-cr-st u { width: 20px; height: 20px; border-radius: 50%; border: 2px solid #4a4128; display: flex; align-items: center; justify-content: center; font-size: 11px; text-decoration: none; color: #10140f; box-sizing: border-box; }
  .rr-cr-st.done { color: #8fcf8f; }
  .rr-cr-st.done u { background: ${GREEN}; border-color: ${GREEN}; }
  .rr-cr-st.now { color: #f0c27a; }
  .rr-cr-st.now u { border-color: ${AMBER}; background: ${AMBER}; box-shadow: 0 0 8px rgba(224, 162, 79, 0.7); }
  .rr-cr-ln { flex: 1; height: 2px; background: #3d3626; margin-top: 9px; }
  .rr-cr-ln.on { background: ${GREEN}; }
  .rr-cr-need { margin-top: 8px; border: 1px solid #a8742a; border-radius: 14px; background: linear-gradient(180deg, rgba(224, 162, 79, 0.16), rgba(224, 162, 79, 0.05)); padding: 8px 10px; }
  .rr-cr-need.green { border-color: #3f7a55; background: linear-gradient(180deg, rgba(111, 207, 111, 0.14), rgba(111, 207, 111, 0.04)); }
  .rr-cr-need.blue { border-color: #5a7fa0; background: linear-gradient(180deg, rgba(159, 196, 228, 0.14), rgba(159, 196, 228, 0.04)); }
  .rr-cr-need.red { border-color: #a0443c; background: linear-gradient(180deg, rgba(224, 88, 79, 0.16), rgba(224, 88, 79, 0.05)); }
  .rr-cr-need .q { font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 1.4px; color: ${AMBER}; text-transform: uppercase; }
  .rr-cr-need.green .q { color: ${GREEN}; }
  .rr-cr-need.blue .q { color: ${BLUE}; }
  .rr-cr-need.red .q { color: ${RED}; }
  .rr-cr-need p { margin: 2px 0 0; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.35; color: #e8dcb8; }
  .rr-cr-go { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 38px; margin-top: 7px; border-radius: 99px; border: 1px solid #f0d27a; background: linear-gradient(180deg, #a8893f, #5a4620); color: #fff8e0; font-family: Georgia, serif; font-size: 14px; letter-spacing: 1.3px; text-transform: uppercase; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25); cursor: pointer; }
  .rr-cr-go:disabled { opacity: 0.5; cursor: default; }
  .rr-cr-tiles { display: flex; gap: 6px; margin-top: 8px; }
  .rr-cr-tl { flex: 1; min-width: 0; border: 1px solid #4a4128; border-radius: 12px; background: rgba(0, 0, 0, 0.4); padding: 4px 2px; text-align: center; font-family: inherit; color: inherit; cursor: default; }
  .rr-cr-tl b { display: block; font-weight: 400; font-size: 14px; color: #fff3c9; }
  .rr-cr-tl span { font-family: Arial, Helvetica, sans-serif; font-size: 8.5px; letter-spacing: 1px; text-transform: uppercase; color: #a9a08a; }
  .rr-cr-main { display: flex; gap: 7px; margin-top: 8px; }
  .rr-cr-bt { flex: 1; min-width: 0; height: 38px; border-radius: 99px; display: flex; align-items: center; justify-content: center; font-family: Georgia, serif; font-size: 13.5px; letter-spacing: 1.2px; text-transform: uppercase; border: 1px solid; cursor: pointer; }
  .rr-cr-bt.use { border-color: #e4c482; background: linear-gradient(180deg, #3a3426, #211d14); color: #f3e6bd; }
  .rr-cr-bt.sell { border-color: #5f8f4a; background: linear-gradient(180deg, #34502c, #1d2e19); color: #d8f0cf; }
  .rr-cr-bt.sell.arm { background: linear-gradient(180deg, #4f8a3c, #2a4f1f); }
  .rr-cr-bt:disabled { opacity: 0.5; cursor: default; }
  .rr-cr-more { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 7px; }
  .rr-cr-mo { border: 1px solid #4a4128; border-radius: 12px; background: linear-gradient(180deg, #2a2417, #16130c); padding: 6px 2px 5px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #e8dcb8; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .rr-cr-mo small { font-size: 9.5px; color: #a9a08a; }
  .rr-cr-mo.red { border-color: #a0443c; background: linear-gradient(180deg, #4a2a26, #2a1513); color: #f0b0a6; }
  .rr-cr-mo.red.arm { background: linear-gradient(180deg, #a0443c, #5a1f1b); }
  .rr-cr-mo.sell { border-color: #5f8f4a; color: #d8f0cf; }
  .rr-cr-mo:disabled { opacity: 0.5; }
  .rr-cr-tip { flex: 0 0 auto; border: 1px solid #3d4a41; border-radius: 12px; background: rgba(0, 0, 0, 0.3); padding: 7px 10px; font-family: Arial, Helvetica, sans-serif; font-size: 11px; line-height: 1.4; color: #b7ad93; }
  .rr-cr-tip b { color: #f0d27a; }
  .rr-cr-row { display: flex; align-items: center; gap: 9px; flex: 0 0 auto; border: 1px solid #6b5d3a; border-radius: 16px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.25)), #1b2822; padding: 6px 10px 6px 6px; cursor: pointer; }
  .rr-cr-row.sel { border: 2px solid #f0d27a; padding: 5px 9px 5px 5px; background: linear-gradient(180deg, #2a2417, #15130c); box-shadow: 0 0 12px rgba(240, 210, 122, 0.25); }
  .rr-cr-row.dim { opacity: 0.7; }
  .rr-cr-pic { position: relative; width: 84px; height: 52px; border-radius: 10px; overflow: hidden; flex: none; background: center / cover no-repeat, #141a14; border: 0; padding: 0; cursor: pointer; }
  .rr-cr-pic img { position: absolute; width: 112%; left: -6%; bottom: -3px; }
  .rr-cr-t { flex: 1; min-width: 0; }
  .rr-cr-t b { display: block; font-weight: 400; font-size: 14.5px; color: #f3e6bd; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-cr-t span.p { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #a9a08a; }
  .rr-cr-chip { display: inline-block; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 9px; letter-spacing: 1px; padding: 2px 7px; border-radius: 99px; border: 1px solid; margin-top: 3px; margin-right: 4px; white-space: nowrap; }
  .rr-cr-chk { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #6b5d3a; display: flex; align-items: center; justify-content: center; color: #10140f; font-size: 13px; font-weight: 700; flex: none; box-sizing: border-box; }
  .rr-cr-chk.on { background: #f0d27a; border-color: #f0d27a; }
  .rr-cr-sm { background: none; border: 0; padding: 2px; cursor: pointer; flex: none; color: #5a5a54; }
  .rr-cr-sm.on { color: #e4c04d; }
  .rr-cr-bulk { flex: 0 0 auto; border: 2px solid #a08340; border-radius: 20px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.35)), #18231d; padding: 8px; box-shadow: 0 0 20px rgba(0, 0, 0, 0.7); }
  .rr-cr-bulk .h { display: flex; align-items: center; justify-content: center; gap: 10px; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #cdbb85; margin-bottom: 6px; }
  .rr-cr-bulk .h button { background: none; border: 0; color: #d9c9a0; text-decoration: underline; font-size: 11px; font-family: inherit; cursor: pointer; padding: 0; }
  .rr-cr-bulk .g { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .rr-cr-dim { position: absolute; inset: 0; z-index: 20; background: rgba(0, 0, 0, 0.66); display: flex; align-items: flex-end; }
  .rr-cr-sheet { width: 100%; max-height: 100%; overflow-y: auto; box-sizing: border-box; border-top: 2px solid #b0904a; border-radius: 26px 26px 0 0; background: radial-gradient(ellipse at 50% 0, rgba(176, 144, 74, 0.22), #121712 50%, #080a08); padding: 10px 14px 14px; }
  .rr-cr-grab { width: 44px; height: 4px; border-radius: 2px; background: #4a4128; margin: 0 auto 8px; }
  .rr-cr-sheet h3 { margin: 0; font-weight: 400; font-size: 18px; letter-spacing: 3px; text-transform: uppercase; color: #f8e7a6; text-align: center; }
  .rr-cr-sheet .sub { font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.4; color: #cdbb85; text-align: center; margin: 4px 6px 9px; }
  .rr-cr-city { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; border: 1px solid #4a4128; border-radius: 14px; background: rgba(0, 0, 0, 0.35); padding: 9px 12px; margin-bottom: 6px; cursor: pointer; font-family: inherit; color: inherit; text-align: left; }
  .rr-cr-city.on { border: 2px solid #f0d27a; padding: 8px 11px; background: linear-gradient(180deg, #2a2417, #15130c); }
  .rr-cr-city b { flex: 1; font-weight: 400; font-size: 15px; color: #f3e6bd; }
  .rr-cr-city b small { display: block; font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: ${GREEN}; }
  .rr-cr-city span { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #cdbb85; }
  .rr-cr-hint { font-family: Arial, Helvetica, sans-serif; font-size: 11px; line-height: 1.4; color: #a9a08a; text-align: center; margin: 4px 0 8px; }
  .rr-cr-cur { display: flex; gap: 6px; margin-bottom: 6px; }
  .rr-cr-cur button { flex: 1; height: 28px; border-radius: 99px; border: 1px solid #3d4a41; background: #1a221e; color: #a89f86; font-family: Arial, Helvetica, sans-serif; font-size: 12px; cursor: pointer; }
  .rr-cr-cur button.on { border-color: #e4c482; background: #5a4620; color: #fff8e0; font-weight: 700; }
  .rr-cr-pr { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
  .rr-cr-pr span.n { flex: 1; min-width: 0; font-size: 12.5px; color: #f1e8d3; line-height: 1.2; }
  .rr-cr-pr span.n small { display: block; font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: #8f8873; }
  .rr-cr-pr input { width: 118px; box-sizing: border-box; height: 34px; border: 1px solid #a08340; border-radius: 10px; background: #0b100d; color: #fff3c9; font-family: Georgia, serif; font-size: 16px; padding: 0 10px; outline: 0; }
  .rr-cr-pr em { width: 62px; text-align: right; font-style: normal; font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: #8fcf8f; }
  .rr-cr-x { display: block; margin: 8px auto 0; background: none; border: 0; color: #d9c9a0; text-decoration: underline; font-family: Arial, Helvetica, sans-serif; font-size: 12px; cursor: pointer; }
  .rr-cr-bays { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; flex: 0 0 auto; }
  .rr-cr-bay { position: relative; height: 92px; border: 1px solid #6b5d3a; border-radius: 16px; overflow: hidden; background: linear-gradient(180deg, #1b2822, #0e130f); cursor: pointer; padding: 0; font-family: inherit; color: inherit; }
  .rr-cr-bay.on { border: 2px solid #f0d27a; box-shadow: 0 0 12px rgba(240, 210, 122, 0.3); }
  .rr-cr-bay img { position: absolute; width: 140px; left: 50%; transform: translateX(-50%); bottom: 18px; }
  .rr-cr-bay .n { position: absolute; left: 0; right: 0; bottom: 0; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; text-align: center; background: rgba(0, 0, 0, 0.75); padding: 3px; color: #e8dcb8; letter-spacing: 0.8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rr-cr-bay.empty { border: 1px dashed #4a4128; background: rgba(0, 0, 0, 0.25); display: flex; align-items: center; justify-content: center; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #6f6753; letter-spacing: 1.5px; cursor: default; }
  .rr-cr-gh { position: relative; flex: 0 0 auto; height: 100px; border-radius: 16px; border: 1px solid #b0904a; overflow: hidden; background: center / cover no-repeat, linear-gradient(180deg, #2a2417, #0e0c08); }
  .rr-cr-gh::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.78)); }
  .rr-cr-gh div { position: absolute; left: 14px; bottom: 9px; z-index: 2; font-size: 19px; letter-spacing: 3px; color: #f8e7a6; text-transform: uppercase; }
  .rr-cr-gh span { position: absolute; right: 12px; bottom: 12px; z-index: 2; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #cdbb85; }
  .rr-cr-empty { flex: 0 0 auto; border: 1px solid #3d4a41; border-radius: 14px; background: rgba(0, 0, 0, 0.3); padding: 18px 14px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.45; color: #b7ad93; }
`;
export default function CarsApp({ onCash }: { onCash?: (cash: number) => void }) {
  const { go } = useGame();
  const rootRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);
  const [cars, setCars] = useState<Car[]>([]);
  const [maxCars, setMaxCars] = useState(0);
  const [slots, setSlots] = useState(0);
  const [here, setHere] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const [tab, setTab] = useState<"cars" | "garage">("cars");
  const [view, setView] = useState<"show" | "list">("show");
  const [scope, setScope] = useState<"all" | "here">("all");
  const [showId, setShowId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [msgBad, setMsgBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"" | "move" | "market">("");
  const [shipDest, setShipDest] = useState("");
  const [arm, setArm] = useState("");
  const [cur, setCur] = useState<"cash" | "gold">("cash");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [now, setNow] = useState(() => Date.now());
  const startX = useRef<number | null>(null);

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
    const t = window.setTimeout(fit, 150);
    const ticks = [400, 900, 1800].map((ms) => window.setTimeout(fit, ms));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(body);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => {
      window.clearTimeout(t);
      ticks.forEach((x) => window.clearTimeout(x));
      ro?.disconnect();
      vv?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/garage", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      const all: Car[] = Array.isArray(d.cars) ? d.cars : [];
      setCars(all);
      setSlots(Number(d.garageSlots) || 0);
      setMaxCars(Number(d.maxCars) || 0);
      if (typeof d.currentCity === "string") setHere(d.currentCity);
      setPicked((p) => p.filter((id) => all.some((c) => c.id === id && !c.garaged)));
      if (Array.isArray(d.notices) && d.notices.length > 0) setNotices(d.notices);
    } catch {
      /* keep what we have */
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 30_000);
    return () => window.clearInterval(t);
  }, [load]);

  const out = cars.filter((c) => !c.garaged);
  const inside = cars.filter((c) => c.garaged);
  const shown = scope === "here" && here ? out.filter((c) => c.city === here) : out;
  const showCar = shown.find((c) => c.id === showId) ?? shown[0];
  const showIndex = showCar ? shown.indexOf(showCar) : 0;
  const gCar = inside.find((c) => c.id === showId) ?? inside[0];
  const gIndex = gCar ? inside.indexOf(gCar) : 0;
  const chosen = out.filter((c) => picked.includes(c.id));

  const say = (text: string, bad = false) => {
    setMsg(text);
    setMsgBad(bad);
  };
  const step = (list: Car[], at: number, d: number) => {
    if (list.length < 2) return;
    setArm("");
    setShowId(list[(at + d + list.length) % list.length].id);
  };

  const transitOf = (c: Car) => (c.shipArrivesAt ? Math.max(0, Math.ceil((new Date(c.shipArrivesAt).getTime() - now) / 1000)) : 0);
  const exposedOf = (c: Car) => (c.exposedUntil ? Math.max(0, Math.ceil((new Date(c.exposedUntil).getTime() - now) / 1000)) : 0);
  const costOf = (job: Job, c: Car) => (job === "plate" ? PLATE_COST : job === "repair" ? c.repairCost : job === "ship" ? c.shipCost : job === "sell" ? c.sell : 0);
  const listedText = (c: Car) =>
    c.listed === "market"
      ? c.listing
        ? `LISTED ${c.listing.currency === "gold" ? `${c.listing.price.toLocaleString("en-GB")} gold` : gbp(c.listing.price)}`
        : "LISTED"
      : "AT AUCTION";

  function canDo(job: Job, c: Car) {
    if (c.listed) return false;
    const moving = transitOf(c) > 0;
    if (job === "drop") return !c.favourite;
    if (job === "sell") return !moving && !c.favourite && !needsShipping(c);
    if (job === "store") return !moving && !c.equipped && c.loaded === 0 && c.hasShipped && !needsShipping(c);
    if (job === "repair") return c.damage > 0 && c.canWork && !moving;
    if (job === "ship") return !moving && c.city !== shipDest;
    return c.canWork && !moving && (!c.plateChanged || heatZone(c.heat) !== "green");
  }

  // Plain words for why a car can't have a job done right now (empty when it can).
  function whyNot(job: Job, c: Car): string {
    const moving = transitOf(c) > 0;
    const tag = `${c.name} [${c.plate}]`;
    if (c.listed) return `${tag} is ${c.listed === "market" ? "listed on the market" : "up at the auction"}. Take it off first.`;
    if (job === "ship") {
      if (moving) return `${tag} is already on the train.`;
      if (!shipDest) return "Choose a city first.";
      if (c.city === shipDest) return `${tag} is already in ${shipDest}.`;
      return "";
    }
    if (job === "sell") {
      if (moving) return `${tag} is on the train. Wait for it to arrive.`;
      if (c.favourite) return `${tag} is starred. Take the star off first.`;
      if (needsShipping(c)) return `${tag} needs moving to another city first. You can only sell a car once it has been moved.`;
      return "";
    }
    if (job === "store") {
      if (slots <= 0) return "You don't have a garage yet. Buy garage space in the Store.";
      if (inside.length >= slots) return "You have no more space in your garage.";
      if (moving) return `${tag} is on the train. Wait for it to arrive.`;
      if (needsShipping(c) || !c.hasShipped) return `${tag} is still in ${c.originCity}. Move it to another city first.`;
      if (c.equipped) return `${tag} is in use. Stop using it first.`;
      if (c.loaded > 0) return `${tag} has booze in the boot. Sell the crates first.`;
      return "";
    }
    if (job === "plate" || job === "repair") {
      if (moving) return `${tag} is on the train to ${c.city}. Wait for it to arrive.`;
      if (needsShipping(c)) return `${tag} is still in ${c.originCity}. Move it to another city first.`;
      if (here && c.city !== here) return `${tag} is in ${c.city} and you are in ${here}. Travel to ${c.city} to ${job === "plate" ? "change its plate" : "repair it"}.`;
      if (job === "repair" && c.damage <= 0) return `${tag} is not damaged.`;
      if (job === "plate" && c.plateChanged && heatZone(c.heat) === "green") return `${tag} already has a false plate and is green.`;
      return "";
    }
    return "";
  }

  // Does the same job for every car given, one after another.
  async function run(job: Job, ids: string[]) {
    if (busy) return;
    const want = ids.length > 0 ? ids : picked;
    if (want.length === 0) {
      say("Tap a car first.");
      return;
    }
    let targets = out.filter((c) => want.includes(c.id) && canDo(job, c));
    let note = "";
    const skipped = out.filter((c) => want.includes(c.id)).length - targets.length;
    if (job === "store" && targets.length > 0) {
      const space = slots - inside.length;
      if (space <= 0) {
        say(slots <= 0 ? "You don't have a garage yet. Buy garage space in the Store." : "You have no more space in your garage.", true);
        return;
      }
      if (targets.length > space) {
        targets = targets.slice(0, space);
        note = "Your garage is now full, so the rest stayed out.";
      }
    }
    if (targets.length === 0) {
      const first = out.find((c) => want.includes(c.id));
      if (first) say(whyNot(job, first) || "That can't be done right now.", true);
      return;
    }
    if (job === "ship" && !shipDest) {
      say("Choose a city first.", true);
      return;
    }
    setBusy(true);
    say("");
    if (job === "sell" || job === "drop" || job === "store") {
      const gone = new Set(targets.map((t) => t.id));
      setCars((prev) => prev.filter((x) => !gone.has(x.id) || job === "store"));
      setPicked([]);
    }
    let done = 0;
    let spent = 0;
    let failure = "";
    let lastMoney: number | null = null;
    try {
      for (const c of targets) {
        const response = await fetch("/api/garage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: job, carId: c.id, destination: job === "ship" ? shipDest : undefined })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          failure = data.error || "That could not be completed.";
          break;
        }
        done++;
        spent += costOf(job, c);
        if (typeof data.money === "number") lastMoney = data.money;
        if (data.caught) {
          failure = data.message || "";
          break;
        }
      }
    } catch {
      failure = "Unable to connect. Please try again.";
    }
    const verb =
      job === "plate"
        ? "fitted with a new plate"
        : job === "repair"
          ? "repaired"
          : job === "ship"
            ? `sent to ${shipDest} (arrives in ${SHIP_MINUTES} minutes)`
            : "";
    const word = `${done} ${done === 1 ? "car" : "cars"}`;
    const parts: string[] = [];
    if (done > 0) {
      parts.push(
        job === "drop"
          ? `${word} scrapped.`
          : job === "sell"
            ? `${word} sold for ${gbp(spent)}.`
            : job === "store"
              ? `${word} put in the garage.`
              : `${word} ${verb} for ${gbp(spent)}.`
      );
    }
    if (note && done > 0) parts.push(note);
    if (skipped > 0 && done > 0) parts.push(`${skipped} ${skipped === 1 ? "car was" : "cars were"} left alone: it can't be done right now.`);
    if (failure) parts.push(failure);
    say(parts.join(" "), !!failure);
    if (lastMoney !== null) onCash?.(lastMoney);
    setPicked([]);
    setArm("");
    setSheet("");
    await load();
    setBusy(false);
  }

  async function post(body: Record<string, unknown>) {
    const response = await fetch("/api/garage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, data };
  }

  async function toggleStar(c: Car) {
    setCars((prev) => prev.map((x) => (x.id === c.id ? { ...x, favourite: !x.favourite } : x)));
    try {
      const { ok, data } = await post({ action: "favourite", carId: c.id });
      if (!ok) say(data.error || "That could not be completed.", true);
    } catch {
      say("Unable to connect. Please try again.", true);
    }
    await load();
  }
    async function equip(c: Car) {
    if (busy) return;
    if (c.listed) {
      say(`${c.name} [${c.plate}] is ${c.listed === "market" ? "listed on the market" : "up at the auction"}. Take it off first.`, true);
      return;
    }
    if (transitOf(c) > 0) {
      say(`${c.name} [${c.plate}] is on the train to ${c.city}. Wait for it to arrive.`, true);
      return;
    }
    setBusy(true);
    say("");
    try {
      const { ok, data } = await post(c.equipped ? { action: "unequip", carId: c.id } : { action: "equip", carId: c.id });
      say(data.error || data.message || "", !ok);
      if (ok) setPicked([]);
    } catch {
      say("Unable to connect. Please try again.", true);
    }
    await load();
    setBusy(false);
  }

  async function takeOut(c: Car) {
    if (busy) return;
    if (maxCars - out.length <= 0) {
      say(`You have no more space on your car list (${maxCars} cars). Sell, scrap or garage a car to make room first.`, true);
      return;
    }
    setBusy(true);
    say("");
    try {
      const { ok, data } = await post({ action: "retrieve", carId: c.id });
      say(ok ? `${c.name} taken out.` : data.error || "That could not be completed.", !ok);
    } catch {
      say("Unable to connect. Please try again.", true);
    }
    await load();
    setBusy(false);
  }

  // Puts each car given up on the market at the price typed for it.
  async function list(targets: Car[]) {
    if (busy || targets.length === 0) return;
    if (targets.some((c) => !(Number(prices[c.id]) >= 1))) {
      say("Enter a price for every car you are listing.", true);
      return;
    }
    setBusy(true);
    say("");
    let done = 0;
    let failure = "";
    let lastMoney: number | null = null;
    try {
      for (const c of targets) {
        const response = await fetch("/api/marketplace/cars", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "list", carId: c.id, price: Number(prices[c.id]), currency: cur })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          failure = data.error || "That could not be completed.";
          break;
        }
        done++;
        if (typeof data.money === "number") lastMoney = data.money;
      }
    } catch {
      failure = "Unable to connect. Please try again.";
    }
    const parts: string[] = [];
    if (done > 0) parts.push(`${done} ${done === 1 ? "car" : "cars"} put up on the market.${cur === "cash" ? " 10% of the sale is taken as tax." : " Gold sales carry no tax."}`);
    if (failure) parts.push(failure);
    say(parts.join(" "), !!failure);
    if (typeof lastMoney === "number") onCash?.(lastMoney);
    if (done > 0) {
      setPicked([]);
      setSheet("");
    }
    await load();
    setBusy(false);
  }

  // Checks a car can be listed, then opens the price sheet.
  function openMarket(targets: Car[]) {
    if (targets.length === 0) {
      say("Tap a car first.");
      return;
    }
    const already = targets.find((c) => c.listed);
    if (already) {
      say(`${already.name} [${already.plate}] is already ${already.listed === "market" ? "listed" : "up at the auction"}.`, true);
      return;
    }
    const hot = targets.find((c) => heatZone(c.heat) !== "green");
    if (hot) {
      say(
        needsShipping(hot)
          ? `${hot.name} [${hot.plate}] must have low heat to be sold to players. Move it to another city first, then change its plate.`
          : `${hot.name} [${hot.plate}] must have low heat to be sold to players. It needs a new plate.`,
        true
      );
      return;
    }
    say("");
    setSheet("market");
  }

  function openMove(targets: Car[]) {
    if (targets.length === 0) {
      say("Tap a car first.");
      return;
    }
    const first = targets.find((c) => c.listed || transitOf(c) > 0);
    if (first) {
      say(whyNot("ship", first) || `${first.name} [${first.plate}] can't be moved right now.`, true);
      return;
    }
    say("");
    setShipDest("");
    setSheet("move");
  }

  // Two taps for the jobs that can't be undone: the first asks, the second does it.
  function twice(key: string, job: Job, targets: Car[]) {
    if (targets.length === 0) {
      say("Tap a car first.");
      return;
    }
    const bad = targets.filter((c) => !canDo(job, c));
    if (bad.length === targets.length) {
      say(whyNot(job, bad[0]) || "That can't be done right now.", true);
      return;
    }
    if (arm === key) {
      setArm("");
      run(job, targets.map((c) => c.id));
    } else {
      setArm(key);
      say(job === "sell" ? "Tap Sell again to confirm." : "Tap Scrap again to confirm. A scrapped car is gone for good.");
    }
  }

  const statusOf = (c: Car): { text: string; colour: string } => {
    const secs = transitOf(c);
    if (c.listed) return { text: listedText(c), colour: BLUE };
    if (secs > 0) return { text: `ON THE TRAIN ${clock(secs)}`, colour: BLUE };
    if (needsShipping(c)) return { text: "NEEDS MOVING", colour: RED };
    if (here && c.city !== here) return { text: `IN ${c.city.toUpperCase()}`, colour: "#c9bfa6" };
    if (!c.plateChanged || heatZone(c.heat) !== "green") return { text: "NEEDS A NEW PLATE", colour: AMBER };
    if (c.damage > 0) return { text: "NEEDS REPAIR", colour: AMBER };
    return { text: "READY TO WORK", colour: GREEN };
  };

  // What to do next with a car, in plain words, and the one button that does it.
  type Next = { tone: "" | "green" | "blue" | "red"; title: string; text: string; button?: { label: string; onClick: () => void } };
  const nextOf = (c: Car): Next => {
    const secs = transitOf(c);
    const zone = heatZone(c.heat);
    if (c.listed) return { tone: "blue", title: "For sale", text: `${listedText(c)}. It's up for sale, so you can't use or change it.` };
    if (secs > 0) return { tone: "blue", title: "On the train", text: `It's on its way to ${c.city} and arrives in ${clock(secs)}. You can't use it until then.` };
    if (needsShipping(c)) {
      const left = exposedOf(c);
      return {
        tone: "red",
        title: "Next step",
        text:
          left > 0
            ? `Stolen plates! The police find it in ${clock(left)} unless you move it out of ${c.city}.`
            : `It's still in ${c.originCity}, where it was stolen. Send it to another city by train first.`,
        button: { label: `Move city · ${gbp(c.shipCost)}`, onClick: () => openMove([c]) }
      };
    }
    if (here && c.city !== here) return { tone: "", title: "Next step", text: `It's in ${c.city} and you're in ${here}. Travel to ${c.city} to change its plate or repair it.` };
    if (!c.plateChanged || zone !== "green") {
      return {
        tone: "",
        title: "Next step",
        text: zone === "green" ? "Fit a false plate so the police can't trace it." : `The police are looking for this car (heat: ${HEAT_WORD[zone]}). A new plate cools it down.`,
        button: { label: `Change plate · ${gbp(PLATE_COST)}`, onClick: () => run("plate", [c.id]) }
      };
    }
    if (c.damage > 0) {
      return {
        tone: "",
        title: "Next step",
        text: `It's ${c.damage}% damaged, so it's slower. Repair it to get its full speed back.`,
        button: { label: `Repair · ${gbp(c.repairCost)}`, onClick: () => run("repair", [c.id]) }
      };
    }
    return { tone: "green", title: "All good", text: "Ready to work. Press Use this car to take it out on jobs." };
  };

  const stepsOf = (c: Car) => {
    const shipped = !needsShipping(c);
    const plated = shipped && c.plateChanged && heatZone(c.heat) === "green";
    const repaired = plated && c.damage === 0;
    const flags = [shipped, plated, repaired, repaired];
    const names = ["Moved", "New plate", "Repair", "Ready"];
    const first = flags.findIndex((f) => !f);
    return names.map((n, i) => ({ n, done: flags[i], now: i === first }));
  };

  const costTotal = (job: Job) => chosen.filter((c) => canDo(job, c)).reduce((s, c) => s + costOf(job, c), 0);
  const countOf = (job: Job) => chosen.filter((c) => canDo(job, c)).length;
  const sheetTargets = view === "list" ? chosen : showCar ? [showCar] : [];

  const onTouchEnd = (x: number, list: Car[], at: number) => {
    if (startX.current === null) return;
    const dx = x - startX.current;
    startX.current = null;
    if (list.length < 2 || Math.abs(dx) < 40) return;
    step(list, at, dx < 0 ? 1 : -1);
  };

  const heroBg = { backgroundImage: "url(/images/cars/street.webp)" };
    // Called like a function (not as a tag) so the picture does not restart every second.
  const hero = ({ c, list, at, garaged }: { c: Car; list: Car[]; at: number; garaged: boolean }) => {
    const st = garaged ? { text: "IN THE GARAGE", colour: BLUE } : statusOf(c);
    const zone = heatZone(c.heat);
    return (
      <div className="rr-cr-hero">
        <div
          className="rr-cr-bg"
          style={heroBg}
          onTouchStart={(e) => {
            startX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => onTouchEnd(e.changedTouches[0].clientX, list, at)}
        >
          {!garaged && (
            <button type="button" className={`rr-cr-star${c.favourite ? " on" : ""}`} aria-label={c.favourite ? "Take the star off" : "Star this car"} onClick={() => toggleStar(c)}>
              <Ic n="star" size={22} />
            </button>
          )}
          <div className="rr-cr-pill" style={{ color: st.colour, borderColor: st.colour }}>{st.text}</div>
          <div className="rr-cr-cnt">{at + 1} / {list.length}</div>
          {list.length > 1 && (
            <>
              <button type="button" className="rr-cr-arr" style={{ left: 8 }} aria-label="Previous car" onClick={() => step(list, at, -1)}>‹</button>
              <button type="button" className="rr-cr-arr" style={{ right: 8 }} aria-label="Next car" onClick={() => step(list, at, 1)}>›</button>
            </>
          )}
          <CarPic key={c.id} k={c.key} name={c.name} cls="rr-cr-car" />
        </div>
        <div className="rr-cr-info">
          <div className="rr-cr-nm">
            <b>{c.name}</b>
            <span className="rr-cr-plate">{c.plate}</span>
            {!garaged && <HeatBars heat={c.heat} />}
          </div>
          <div className="rr-cr-route">
            {garaged ? (
              <span>Kept safe in {c.city}</span>
            ) : (
              <>
                <span>Stolen in {c.originCity} · Now in {c.city}</span>
                {here && c.city === here && <span style={{ color: "#8fcf8f" }}>you are here ✓</span>}
                {c.equipped && <span style={{ color: "#e4c04d", fontWeight: 700 }}>IN USE</span>}
                {c.loaded > 0 && <span style={{ color: AMBER, fontWeight: 700 }}>BOOZE {c.loaded}</span>}
                <span style={{ color: zone === "green" ? "#8fcf8f" : zone === "amber" ? AMBER : RED }}>Heat: {HEAT_WORD[zone]}</span>
              </>
            )}
          </div>
          {!garaged && (() => {
            const steps = stepsOf(c);
            const nx = nextOf(c);
            return (
              <>
                <div className="rr-cr-steps">
                  {steps.map((s, i) => (
                    <div key={s.n} style={{ display: "contents" }}>
                      {i > 0 && <div className={`rr-cr-ln${steps[i - 1].done ? " on" : ""}`} />}
                      <div className={`rr-cr-st${s.done ? " done" : s.now ? " now" : ""}`}>
                        <u>{s.done ? "✓" : i + 1}</u>
                        {s.n}
                      </div>
                    </div>
                  ))}
                </div>
                <div className={`rr-cr-need ${nx.tone}`}>
                  <div className="q">{nx.title}</div>
                  <p>{nx.text}</p>
                  {nx.button && (
                    <button type="button" className="rr-cr-go" disabled={busy} onClick={nx.button.onClick}>
                      {nx.button.label}
                    </button>
                  )}
                </div>
              </>
            );
          })()}
          <div className="rr-cr-tiles">
            <div className="rr-cr-tl"><b>{c.speed}</b><span>Top mph</span></div>
            <div className="rr-cr-tl"><b>{c.equipped || c.loaded > 0 ? `${c.loaded}/${c.boot}` : c.boot}</b><span>Boot crates</span></div>
            <div className="rr-cr-tl"><b style={{ color: c.damage >= 35 ? RED : c.damage > 0 ? AMBER : "#8fe3a1" }}>{c.damage}%</b><span>Damage</span></div>
            <div className="rr-cr-tl"><b style={{ color: "#8fe3a1" }}>{c.sell >= 1_000_000 ? `£${+(c.sell / 1_000_000).toFixed(1)}m` : c.sell >= 10_000 ? `£${Math.round(c.sell / 1000)}k` : gbp(c.sell)}</b><span>Worth</span></div>
          </div>
        </div>
      </div>
    );
  };

  const tabs = (
    <div className="rr-cr-seg">
      <button type="button" className={tab === "cars" ? "on" : ""} onClick={() => { setTab("cars"); setArm(""); }}>
        Cars {out.length}{maxCars > 0 ? `/${maxCars}` : ""}
      </button>
      <button type="button" className={tab === "garage" ? "on" : ""} onClick={() => { setTab("garage"); setArm(""); setPicked([]); }}>
        Garage {inside.length}/{slots}
      </button>
    </div>
  );

  const sellKey = `sell:${sheetTargets.map((c) => c.id).join(",")}`;
  const dropKey = `drop:${sheetTargets.map((c) => c.id).join(",")}`;

  return (
    <div ref={rootRef} className="rr-cr" style={{ height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" }}>
      <style>{CSS}</style>
      <div className="rr-cr-hd">
        <button type="button" className="b" onClick={() => go("Home")}>‹ Home</button>
        <span className="t">Cars</span>
        {tab === "cars" && out.length > 0 && (
          <button type="button" className="v" onClick={() => { setView(view === "show" ? "list" : "show"); setArm(""); setPicked([]); say(""); }}>
            {view === "show" ? "List view" : "Showroom"}
          </button>
        )}
      </div>
      {tabs}

      <div className="rr-cr-scroll">
        {notices.length > 0 && (
          <div className="rr-cr-msg bad" onClick={() => setNotices([])}>
            {notices.map((t, i) => (
              <div key={i}>{t}</div>
            ))}
            <div style={{ marginTop: 3, textDecoration: "underline" }}>Tap to dismiss</div>
          </div>
        )}
        {msg && (
          <div className={`rr-cr-msg${msgBad ? " bad" : ""}`} onClick={() => say("")}>
            {msg}
          </div>
        )}

        {!loaded ? (
          <div className="rr-cr-empty">Loading…</div>
        ) : tab === "cars" ? (
          out.length === 0 ? (
            <div className="rr-cr-empty">No cars out on the street. Steal one through Auto Theft.</div>
          ) : view === "show" ? (
            showCar ? (
              <>
                {hero({ c: showCar, list: shown, at: showIndex, garaged: false })}
                <div className="rr-cr-main" style={{ marginTop: 0 }}>
                  <button type="button" className="rr-cr-bt use" disabled={busy} onClick={() => equip(showCar)}>
                    {showCar.equipped ? "Stop using" : "Use this car"}
                  </button>
                  <button
                    type="button"
                    className={`rr-cr-bt sell${arm === sellKey ? " arm" : ""}`}
                    disabled={busy}
                    onClick={() => twice(sellKey, "sell", [showCar])}
                  >
                    {arm === sellKey ? "Sure?" : `Sell ${gbp(showCar.sell)}`}
                  </button>
                </div>
                <div className="rr-cr-more" style={{ marginTop: 0 }}>
                  <button type="button" className="rr-cr-mo" onClick={() => openMove([showCar])}><Ic n="train" />Move city</button>
                  <button type="button" className="rr-cr-mo" onClick={() => run("store", [showCar.id])}><Ic n="home" />Garage</button>
                  <button type="button" className="rr-cr-mo" onClick={() => openMarket([showCar])}><Ic n="tag" />Sell to players</button>
                  <button type="button" className={`rr-cr-mo red${arm === dropKey ? " arm" : ""}`} onClick={() => twice(dropKey, "drop", [showCar])}>
                    <Ic n="bin" />{arm === dropKey ? "Sure?" : "Scrap"}
                  </button>
                </div>
                {showCar.damage > 0 && canDo("repair", showCar) && nextOf(showCar).button?.label.startsWith("Repair") === false && (
                  <button type="button" className="rr-cr-go" style={{ marginTop: 0 }} disabled={busy} onClick={() => run("repair", [showCar.id])}>
                    <Ic n="wrench" size={16} /> Repair · {gbp(showCar.repairCost)}
                  </button>
                )}
              </>
            ) : (
              <div className="rr-cr-empty">No cars in {here}. Switch to List view and tap All cities to see the rest.</div>
            )
          ) : (
            <>
              <div className="rr-cr-seg small" style={{ marginBottom: 0 }}>
                <button type="button" className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>All cities</button>
                <button type="button" className={scope === "here" ? "on" : ""} onClick={() => setScope("here")}>Here{here ? ` in ${here}` : ""}</button>
              </div>
                            <div className="rr-cr-tip"><b>Tap cars to select them</b>, then use the buttons that appear to do the same job on all of them at once. Tap a picture to see that car in the showroom.</div>
              {shown.length === 0 ? (
                <div className="rr-cr-empty">No cars in {here}. Tap All cities to see the rest.</div>
              ) : (
                shown.map((c) => {
                  const on = picked.includes(c.id);
                  const st = statusOf(c);
                  return (
                    <div
                      key={c.id}
                      className={`rr-cr-row${on ? " sel" : ""}${c.listed ? " dim" : ""}`}
                      onClick={() => {
                        if (c.listed) {
                          say(`${c.name} [${c.plate}] is ${c.listed === "market" ? "listed on the market" : "up at the auction"}.`);
                          return;
                        }
                        setArm("");
                        setPicked(on ? picked.filter((id) => id !== c.id) : [...picked, c.id]);
                      }}
                    >
                      <button
                        type="button"
                        className="rr-cr-pic"
                        aria-label={`Show ${c.name}`}
                        style={heroBg}
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowId(c.id);
                          setView("show");
                          setPicked([]);
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/images/cars/${c.key}.webp`} alt="" onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />
                      </button>
                      <div className="rr-cr-t">
                        <b>{c.name}</b>
                        <span className="p">{c.plate} · {short(c.city)}{c.damage > 0 ? ` · ${c.damage}% damaged` : ""}</span>
                        <div>
                          <span className="rr-cr-chip" style={{ color: st.colour, borderColor: st.colour }}>{st.text}</span>
                          {c.equipped && <span className="rr-cr-chip" style={{ color: "#e4c04d", borderColor: "#e4c04d" }}>IN USE</span>}
                        </div>
                      </div>
                      <HeatBars heat={c.heat} />
                      <button
                        type="button"
                        className={`rr-cr-sm${c.favourite ? " on" : ""}`}
                        aria-label={c.favourite ? "Take the star off" : "Star this car"}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleStar(c);
                        }}
                      >
                        <Ic n="star" size={18} />
                      </button>
                      <div className={`rr-cr-chk${on ? " on" : ""}`}>{on ? "✓" : ""}</div>
                    </div>
                  );
                })
              )}
              {chosen.length > 0 && (
                <div className="rr-cr-bulk" style={{ position: "sticky", bottom: 0 }}>
                  <div className="h">
                    <b style={{ color: "#f0d27a", fontWeight: 400 }}>{chosen.length} selected</b>
                    <button type="button" onClick={() => setPicked(picked.length === shown.filter((c) => !c.listed).length ? [] : shown.filter((c) => !c.listed).map((c) => c.id))}>
                      {picked.length === shown.filter((c) => !c.listed).length ? "Clear" : "Select all"}
                    </button>
                  </div>
                  <div className="g">
                    <button type="button" className="rr-cr-mo" disabled={busy} onClick={() => run("plate", [])}><Ic n="plate" />Plate<small>{countOf("plate") > 0 ? gbp(costTotal("plate")) : "none"}</small></button>
                    <button type="button" className="rr-cr-mo" disabled={busy} onClick={() => run("repair", [])}><Ic n="wrench" />Repair<small>{countOf("repair") > 0 ? gbp(costTotal("repair")) : "none"}</small></button>
                    <button type="button" className="rr-cr-mo" onClick={() => openMove(chosen)}><Ic n="train" />Move city<small>choose</small></button>
                    <button type="button" className="rr-cr-mo" disabled={busy} onClick={() => run("store", [])}><Ic n="home" />Garage<small>{slots - inside.length} free</small></button>
                    <button type="button" className="rr-cr-mo" onClick={() => openMarket(chosen)}><Ic n="tag" />Sell to players<small>set price</small></button>
                    <button type="button" className={`rr-cr-mo sell${arm === `sell:${picked.join(",")}` ? " arm" : ""}`} disabled={busy} onClick={() => twice(`sell:${picked.join(",")}`, "sell", chosen)}>
                      {arm === `sell:${picked.join(",")}` ? "Sure?" : <b style={{ fontWeight: 400, fontSize: 14 }}>{countOf("sell") > 0 ? gbp(costTotal("sell")) : "—"}</b>}
                      Sell now
                    </button>
                    <button type="button" className="rr-cr-mo" disabled={busy} onClick={() => (chosen.length === 1 ? equip(chosen[0]) : say("Tap one car to use it.", true))}>
                      {chosen.length === 1 && chosen[0].equipped ? "Stop using" : "Use car"}<small>pick one</small>
                    </button>
                    <button type="button" className={`rr-cr-mo red${arm === `drop:${picked.join(",")}` ? " arm" : ""}`} disabled={busy} onClick={() => twice(`drop:${picked.join(",")}`, "drop", chosen)}>
                      <Ic n="bin" />{arm === `drop:${picked.join(",")}` ? "Sure?" : "Scrap"}
                    </button>
                  </div>
                </div>
              )}
            </>
          )
        ) : (
          <>
            <div className="rr-cr-gh" style={{ backgroundImage: "url(/images/banners/garage.webp), url(/images/cars/garage.webp)" }}>
              <div>The Garage</div>
              <span>Safe from the police · {inside.length} of {slots} bays</span>
            </div>
            {slots <= 0 ? (
              <div className="rr-cr-empty">You don&apos;t have a garage yet. Buy garage space in the Store.</div>
            ) : (
              <div className="rr-cr-bays">
                {Array.from({ length: Math.min(slots, 6) }).map((_, i) => {
                  const c = inside[i];
                  return c ? (
                    <button key={c.id} type="button" className={`rr-cr-bay${gCar?.id === c.id ? " on" : ""}`} onClick={() => setShowId(c.id)}>
                      <CarPic k={c.key} name={c.name} cls="car" />
                      <div className="n">{c.name.toUpperCase()} · {c.plate}</div>
                    </button>
                  ) : (
                    <div key={`e${i}`} className="rr-cr-bay empty">EMPTY BAY</div>
                  );
                })}
              </div>
            )}
            {slots > 6 && <div className="rr-cr-hint">{slots - 6} more bays not shown. {inside.length > 6 ? "Use the arrows below to see every car." : ""}</div>}
            {gCar ? (
              <>
                {hero({ c: gCar, list: inside, at: gIndex, garaged: true })}
                <button type="button" className="rr-cr-go" style={{ marginTop: 0 }} disabled={busy} onClick={() => takeOut(gCar)}>
                  Take out
                </button>
                <div className="rr-cr-hint" style={{ margin: 0 }}>Cars in the garage are always safe, but you can&apos;t use them until you take them out.</div>
              </>
            ) : slots > 0 ? (
              <div className="rr-cr-empty">Your garage is empty. Open a car in the Showroom and press Garage to keep it safe.</div>
            ) : null}
          </>
        )}

      </div>

        {sheet === "move" && (
          <div className="rr-cr-dim" onClick={() => setSheet("")}>
            <div className="rr-cr-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="rr-cr-grab" />
              <h3>Move to another city</h3>
              <div className="sub">
                {sheetTargets.length === 1 ? sheetTargets[0].name : `${sheetTargets.length} cars`} go by train. {sheetTargets.length === 1 ? "It arrives" : "They arrive"} in{" "}
                <b style={{ color: "#f0d27a" }}>{SHIP_MINUTES} minutes</b> and can&apos;t be used until then.
              </div>
              {SHIP_CITIES.map((x) => {
                const cost = sheetTargets.filter((c) => c.city !== x).reduce((s, c) => s + c.shipCost, 0);
                const stolen = sheetTargets.length === 1 && sheetTargets[0].originCity === x;
                return (
                  <button key={x} type="button" className={`rr-cr-city${shipDest === x ? " on" : ""}`} onClick={() => setShipDest(x)}>
                    <b>
                      {x}
                      {stolen && <small>Where it was stolen</small>}
                      {sheetTargets.length === 1 && sheetTargets[0].city === x && <small style={{ color: "#a9a08a" }}>It&apos;s here now</small>}
                    </b>
                    <span>{gbp(cost)}</span>
                  </button>
                );
              })}
              <div className="rr-cr-hint">To change a plate or repair a car you must be in the same city as the car.</div>
              <button type="button" className="rr-cr-go" style={{ marginTop: 0 }} disabled={busy || !shipDest} onClick={() => run("ship", sheetTargets.map((c) => c.id))}>
                {shipDest ? `Send to ${shipDest} · ${gbp(sheetTargets.filter((c) => c.city !== shipDest).reduce((s, c) => s + c.shipCost, 0))}` : "Choose a city"}
              </button>
              <button type="button" className="rr-cr-x" onClick={() => setSheet("")}>Cancel</button>
            </div>
          </div>
        )}

        {sheet === "market" && (
          <div className="rr-cr-dim" onClick={() => setSheet("")}>
            <div className="rr-cr-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="rr-cr-grab" />
              <h3>Sell to players</h3>
              <div className="sub">
                Set a price for each car. A 1% listing fee (at least £50) is paid now. Cash pays you 90% when it sells (10% sale tax). Gold has no tax.
              </div>
              <div className="rr-cr-cur">
                <button type="button" className={cur === "cash" ? "on" : ""} onClick={() => setCur("cash")}>£ Cash</button>
                <button type="button" className={cur === "gold" ? "on" : ""} onClick={() => setCur("gold")}>Gold</button>
              </div>
              {sheetTargets.map((c) => {
                const p = Number(prices[c.id]) || 0;
                return (
                  <div key={c.id} className="rr-cr-pr">
                    <span className="n">
                      {c.name}
                      <small>{c.plate}</small>
                    </span>
                    <input
                      aria-label={`Price for ${c.name}`}
                      inputMode="numeric"
                      placeholder={cur === "gold" ? "Gold" : `£ (worth ${c.sell.toLocaleString("en-GB")})`}
                      value={commas(prices[c.id] ?? "")}
                      onChange={(e) => setPrices({ ...prices, [c.id]: digitsOnly(e.target.value) })}
                    />
                    <em>{p > 0 ? (cur === "gold" ? `${p.toLocaleString("en-GB")} gold` : gbp(p - Math.floor(p * 0.1))) : ""}</em>
                  </div>
                );
              })}
              <button type="button" className="rr-cr-go" disabled={busy} onClick={() => list(sheetTargets)}>
                List on the market
              </button>
              <button type="button" className="rr-cr-x" onClick={() => setSheet("")}>Cancel</button>
            </div>
          </div>
        )}
    </div>
  );
}
