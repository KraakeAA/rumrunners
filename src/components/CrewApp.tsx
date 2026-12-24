"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useGame } from "@/components/GameContext";
import { useAppFit } from "@/lib/useAppFit";
import { CashIcon } from "@/components/CurrencyIcons";
import { CREW_COLOURS, MAX_ANSWER_LENGTH, LAYER_HOUR_MS, LAYER_WARMUP_MS } from "@/lib/crew";
import { timerClock } from "@/lib/timers";
import type { Mine, Data, Member, ApplyInfo } from "@/components/CrewSection";
import { CrewBankApp, CrewPerksApp, CrewApplicationsApp, CrewSettingsApp, CrewLedgerApp } from "@/components/CrewTabsApp";

// App only. The Crew screens: your crew (banner, layers, members, a sheet of actions for each member) and, if you are not in a
// crew, the list of crews to join, the form to start one and the application form. CrewSection.tsx owns the data and every
// request to /api/crew; this only draws it. Bank, Perks, Applications and Settings are in CrewTabsApp.tsx; Forum and Ledger still draw their old cards, passed in as `children`.

export type CrewTab = "overview" | "members" | "bank" | "forum" | "perks" | "applications" | "settings" | "ledger";
type Act = (body: Record<string, unknown>, after?: () => void) => Promise<void>;

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const short = (n: number) => {
  if (n >= 1_000_000) return `${(Math.round(n / 100_000) / 10).toString()}m`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString("en-GB");
};
const initial = (name: string) => (name.trim().charAt(0) || "?").toUpperCase();
const rgba = (hex: string, a: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(160,131,64,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const RUNG: Record<"leader" | "council" | "enforcer" | "member", number> = { member: 0, enforcer: 1, council: 2, leader: 3 };

const ICONS: Record<string, ReactNode> = {
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 7M19 20c0-2.5-1-4-3-5" />
    </>
  ),
  vault: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  star: <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
    </>
  ),
  crown: <path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  card: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="11" r="2" />
      <path d="M14 10h4M14 14h4" />
    </>
  ),
  door: <path d="M9 21H5V3h4M16 17l5-5-5-5M21 12H9" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </>
  ),
  up: <path d="M12 19V5M5 12l7-7 7 7" />,
  down: <path d="M12 5v14M5 12l7 7 7-7" />,
  userminus: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11h6" />
    </>
  ),
  skull: (
    <>
      <path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 4.5 3 5.5V20h10v-3.5c1.5-1 3-2.5 3-5.5a8 8 0 0 0-8-8z" />
      <circle cx="9" cy="11" r="1.4" />
      <circle cx="15" cy="11" r="1.4" />
    </>
  ),
  check: <path d="M5 12l5 5 9-10" />,
  plus: <path d="M12 5v14M5 12h14" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  )
};

function Ico({ n, size = 16 }: { n: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[n]}
    </svg>
  );
}

const CSS = `
.cr{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.cr button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.cr-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.cr-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.cr-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.cr-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.cr-seg{display:flex;gap:2px;padding:3px;border:1.5px solid #3a3320;border-radius:99px;background:#0a0f0c;flex:0 0 auto;overflow-x:auto;scrollbar-width:none}
.cr-seg::-webkit-scrollbar{display:none}
.cr-seg button{position:relative;flex:1 0 auto;min-width:54px;padding:5px 7px;border-radius:99px;border:1.5px solid transparent;background:none;color:#8f8873;font-size:10.5px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px}
.cr-seg button.on{color:#f3e6bd;background:linear-gradient(180deg,#3a2f17,#1c1609);border-color:#b0904a;box-shadow:0 0 12px rgba(176,144,74,.3)}
.cr-seg b{position:absolute;top:-2px;right:3px;background:#e4c04d;color:#2a1d05;border-radius:99px;font:700 9px Arial;padding:1px 5px}
.cr-pills{display:flex;gap:6px;flex:0 0 auto}
.cr-pills button{flex:1;padding:6px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:12.5px;cursor:pointer;position:relative}
.cr-pills button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);box-shadow:0 0 10px rgba(176,144,74,.2)}
.cr-pills b{margin-left:5px;background:#e4c04d;color:#2a1d05;border-radius:99px;font:700 9px Arial;padding:1px 5px}
.cr-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:9px;padding-bottom:4px}
.cr-body.old{display:block}
.cr-fill{flex:1;min-height:0;display:flex;flex-direction:column}
.cr-lr{display:flex;align-items:center;gap:10px;padding:8px 11px;border:1px solid #2c2a1d;border-left-width:3px;border-radius:14px;background:linear-gradient(180deg,#121c16,#0c130e);flex:0 0 auto}
.cr-lr.in{border-left-color:#4fa83a}
.cr-lr.out{border-left-color:#a04a3c}
.cr-lr .m{flex:1;min-width:0}
.cr-lr small{display:block;font:8.5px Arial;letter-spacing:1.4px;color:#c69a48;text-transform:uppercase}
.cr-lr .l{font-size:13px;color:#f1e8d3;overflow-wrap:anywhere;margin-top:1px}
.cr-lr em{display:block;font-style:normal;font-size:10.5px;color:#8f8873;margin-top:1px}
.cr-lr b{font-weight:400;font-size:15px;white-space:nowrap}
.cr-lr.in b{color:#7fe08f}
.cr-lr.out b{color:#f09a8c}
.cr-hero{position:relative;border:1.5px solid #a08340;border-radius:22px;padding:14px 14px 46px;overflow:hidden;flex:0 0 auto}
.cr-hero .r{position:relative;display:flex;gap:13px;align-items:center}
.cr-crest{border-radius:50%;display:grid;place-items:center;color:#f6ecd0;flex:0 0 auto;font-weight:700;box-sizing:border-box}
.cr-hero .cr-crest{width:68px;height:68px;font-size:30px;border:3px solid #e4c482;box-shadow:inset 0 0 0 4px #14110a,0 0 22px rgba(228,196,130,.4)}
.cr-nm{font-size:23px;color:#fbf3dc;line-height:1.08;text-shadow:0 2px 6px #000;overflow-wrap:anywhere}
.cr-by{display:inline-flex;align-items:center;gap:6px;margin-top:7px;border:1px solid #a08340;border-radius:99px;padding:3px 11px 3px 4px;font-size:11.5px;color:#e4c482;background:rgba(10,14,12,.65)}
.cr-by i{width:18px;height:18px;border-radius:50%;background:#e4c04d;color:#2a1d05;display:grid;place-items:center;font-style:normal}
.cr-mot{position:relative;margin-top:11px;font:italic 13px/1.35 Georgia,serif;color:#d9c9a0;text-shadow:0 1px 3px #000;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.cr-tiles{display:flex;gap:7px;margin:-36px 10px 0;position:relative;flex:0 0 auto}
.cr-tile{flex:1;min-width:0;border:1.5px solid #a08340;border-radius:16px;background:linear-gradient(180deg,#1c2a22,#0d1410);padding:7px 4px;text-align:center;box-shadow:0 6px 14px rgba(0,0,0,.6)}
.cr-tile .f{display:block;color:#e4c482;margin-bottom:2px;line-height:0}
.cr-tile small{display:block;font:8.5px Arial;letter-spacing:1.6px;color:#8f8873;text-transform:uppercase}
.cr-tile b{display:flex;gap:4px;justify-content:center;align-items:center;font-weight:400;font-size:16px;color:#f6ecd0;margin-top:2px;white-space:nowrap}
.cr-card{border:1.5px solid #a08340;border-radius:20px;background:linear-gradient(180deg,#16211b,#0d1410);padding:11px 13px;flex:0 0 auto}
.cr-lh{display:flex;align-items:center;gap:11px}
.cr-shield{width:40px;height:40px;border-radius:50%;border:1.5px solid;display:grid;place-items:center;flex:0 0 auto}
.cr-shield.up{color:#7fe08f;border-color:#7fe08f;background:rgba(127,224,143,.08);box-shadow:0 0 14px rgba(127,224,143,.25)}
.cr-shield.warming{color:#e4c04d;border-color:#e4c04d;background:rgba(228,192,77,.08)}
.cr-shield.off{color:#f09a8c;border-color:#7a2a24;background:rgba(224,88,76,.06)}
.cr-lh .t{font-size:15.5px;color:#f6ecd0}.cr-lh .s{font-size:11.5px;color:#9d947c;margin-top:2px}
.cr-sw{margin-left:auto;width:50px;height:28px;border-radius:99px;border:1.5px solid #4d4426;background:#1a1810;position:relative;flex:0 0 auto;cursor:pointer;padding:0}
.cr-sw:after{content:"";position:absolute;left:2px;top:2px;width:21px;height:21px;border-radius:50%;background:#6b5d3a;transition:left .15s,background .15s}
.cr-sw.on{background:linear-gradient(180deg,#d8b45a,#8a6e30);border-color:#e4c482}
.cr-sw.on:after{left:23px;background:#1a1405}
.cr-sw:disabled{opacity:.5}
.cr-prog{height:8px;border-radius:5px;background:#05080a;border:1px solid #3a3320;overflow:hidden;margin-top:10px}
.cr-prog i{display:block;height:100%;background:linear-gradient(90deg,#8a6c26,#f0d682)}
.cr-pl{display:flex;justify-content:space-between;font-size:10.5px;color:#8f8873;margin-top:4px}
.cr-more{background:none;border:0;padding:0;margin-top:8px;font-size:11.5px;color:#e4c482;cursor:pointer;display:flex;align-items:center;gap:5px}
.cr-how{margin-top:6px;font-size:11.5px;line-height:1.45;color:#b7ad93}
.cr-how p{margin:0 0 6px}
.cr-lock{padding:7px 10px;border-radius:12px;background:#4a1f1a;border:1px solid #b3403a;font-size:12.5px;color:#ffd9d2;text-align:center;flex:0 0 auto}
.cr-acts{display:flex;justify-content:space-around;flex:0 0 auto;padding-top:2px}
.cr-a{background:none;border:0;padding:0;text-align:center;font-size:11px;color:#d9c9a0;width:80px;cursor:pointer;text-decoration:none;display:block}
.cr-a i{width:50px;height:50px;border-radius:50%;border:1.5px solid #a08340;display:grid;place-items:center;margin:0 auto 5px;color:#e4c482;font-style:normal;font-size:20px;background:radial-gradient(circle at 50% 25%,#2c4034,#121a15);box-shadow:0 4px 10px rgba(0,0,0,.6),inset 0 0 0 3px #0d110f}
.cr-a.g i{background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;border-color:#e4c482;box-shadow:0 3px 0 #3d2f10,0 6px 12px rgba(0,0,0,.6)}
.cr-a:active i{filter:brightness(1.2)}
.cr-sum{display:flex;gap:6px;flex:0 0 auto}
.cr-sum div{flex:1;text-align:center;border:1px solid #3a3320;border-radius:14px;background:#0a0f0c;padding:6px 0}
.cr-sum b{display:block;font-weight:400;font-size:17px;color:#f6ecd0}
.cr-sum small{font:8.5px Arial;letter-spacing:1.4px;color:#8f8873;text-transform:uppercase}
.cr-mem{display:flex;align-items:center;gap:10px;width:100%;padding:8px 8px 8px 10px;border:1px solid #2c2a1d;border-radius:16px;background:linear-gradient(180deg,#121c16,#0c130e);text-align:left;color:inherit;cursor:pointer;flex:0 0 auto}
.cr-mem .cr-crest{width:40px;height:40px;font-size:17px;border:2px solid #6b5d3a}
.cr-mem.l{border-color:#a08340;box-shadow:0 0 12px rgba(176,144,74,.18)}
.cr-mem.l .cr-crest{border-color:#e4c482}
.cr-mem .m{flex:1;min-width:0}
.cr-mem .n{font-size:15px;color:#f6ecd0;display:flex;align-items:center;gap:6px;min-width:0}
.cr-mem .n span.nm2{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cr-mem .s{font-size:11px;color:#8f8873;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cr-mem .g{display:flex;align-items:center;gap:4px;font-size:11.5px;color:#bdb394;white-space:nowrap}
.cr-badge{font:700 8px Arial;letter-spacing:1.2px;padding:2px 7px;border-radius:99px;border:1px solid #a08340;color:#e4c04d;flex:0 0 auto;text-transform:uppercase}
.cr-badge.l{background:#e4c04d;color:#2a1d05}
.cr-badge.e{border-color:#6b8fb0;color:#9cc4e8}
.cr-k{width:30px;height:30px;border-radius:50%;border:1.5px solid #a08340;display:grid;place-items:center;color:#e4c482;font-size:14px;background:radial-gradient(circle at 50% 25%,#2c4034,#121a15);flex:0 0 auto}
.cr-mem.dead{background:rgba(120,20,16,.22);border-color:#7a2a24}
.cr-mem.dead .n{color:#e0584c}
.cr-mem.dead .cr-crest{background:#4a1a16!important;border-color:#7a2a24}
.cr-dim{position:absolute;inset:0;z-index:30;background:rgba(0,0,0,.62)}
.cr-sheet{position:absolute;left:0;right:0;bottom:0;z-index:31;max-height:88%;overflow-y:auto;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 14px 18px;box-shadow:0 -10px 30px rgba(0,0,0,.7)}
.cr-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 12px}
.cr-sh{display:flex;gap:11px;align-items:center;margin-bottom:12px}
.cr-sh .cr-crest{width:46px;height:46px;font-size:20px;border:2px solid #e4c482}
.cr-opt{display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border:1px solid #2c2a1d;border-radius:15px;background:#0c130e;margin-bottom:7px;font-size:14.5px;color:#f1e8d3;text-align:left;cursor:pointer;text-decoration:none;box-sizing:border-box}
.cr-opt i{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;border:1.5px solid #a08340;color:#e4c482;background:#121a15;flex:0 0 auto}
.cr-opt small{display:block;font-size:11px;color:#8f8873;margin-top:1px;line-height:1.3}
.cr-opt.r{border-color:#7a2a24;color:#f09a8c}
.cr-opt.r i{border-color:#7a2a24;color:#e0584c}
.cr-opt.c{background:#4a1f1a;border-color:#b3403a;color:#ffd9d2}
.cr-opt:disabled{opacity:.5}
.cr-cancel{display:block;width:100%;text-align:center;padding:11px;border-radius:99px;border:1.5px solid #3a3320;background:none;color:#d9c9a0;margin-top:3px;font-size:14px;cursor:pointer}
.cr-buy{display:block;width:100%;padding:13px 20px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 14px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,0 6px 12px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;transition:transform .06s,box-shadow .06s;margin-bottom:4px;box-sizing:border-box}
.cr-buy:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10,0 2px 6px rgba(0,0,0,.6)}
.cr-buy:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.cr-cc{display:flex;align-items:center;gap:11px;width:100%;padding:10px 12px;border:1px solid #2c2a1d;border-radius:16px;background:linear-gradient(180deg,#121c16,#0c130e);flex:0 0 auto;box-sizing:border-box}
.cr-cc .cr-crest{width:42px;height:42px;font-size:18px;border:2px solid #b0904a}
.cr-cc .m{flex:1;min-width:0}
.cr-cc .n{font-size:16px;color:#f6ecd0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cr-cc .s{font-size:11px;color:#8f8873;margin-top:2px}
.cr-cc .bar{height:5px;border-radius:3px;background:#05080a;border:1px solid #3a3320;overflow:hidden;margin-top:5px}
.cr-cc .bar i{display:block;height:100%;background:linear-gradient(90deg,#8a6c26,#f0d682)}
.cr-ap{padding:7px 15px;border-radius:99px;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;flex:0 0 auto}
.cr-ap:disabled{opacity:.4;cursor:default}
.cr-lbl{font:9.5px Arial;letter-spacing:2px;color:#a9a08a;text-transform:uppercase;padding:0 4px;flex:0 0 auto}
.cr-txt{font-size:13px;line-height:1.45;color:#bdb394}
.cr-in{width:100%;box-sizing:border-box;padding:10px 12px;border:1.5px solid #3a3320;border-radius:14px;background:#0a0f0c;color:#f7efdb;font-size:16px;font-family:inherit}
.cr-sw8{display:grid;grid-template-columns:repeat(8,1fr);gap:7px}
.cr-sw8 button{height:30px;padding:0;border-radius:10px;color:#fff;font-size:14px;line-height:1;cursor:pointer}
.cr-cost{text-align:center}
.cr-cost b{display:inline-flex;align-items:center;gap:7px;font-weight:400;font-size:24px;color:#f6e3a1}
.cr-perk{display:flex;gap:10px;align-items:flex-start;padding:7px 0}
.cr-perk i{width:30px;height:30px;border-radius:50%;border:1.5px solid #a08340;display:grid;place-items:center;color:#e4c482;background:#121a15;flex:0 0 auto}
.cr-perk b{display:block;font-weight:400;font-size:14.5px;color:#f6ecd0}
.cr-perk span{font-size:11.5px;color:#9d947c;line-height:1.35}
.cr-bal{display:flex;align-items:center;justify-content:center;gap:14px;text-align:center;padding:8px 14px;border:1.5px solid #a08340;border-radius:22px;background:radial-gradient(ellipse at 50% 0,rgba(176,144,74,.28),transparent 70%),linear-gradient(180deg,#1a2a22,#0b120e);flex:0 0 auto}
.cr-bal>img{width:64px;height:64px;flex:0 0 auto;filter:drop-shadow(0 0 14px rgba(240,200,90,.45)) drop-shadow(0 4px 6px #000)}
.cr-bal small{display:block;font:9px Arial;letter-spacing:2px;color:#8f8873}
.cr-bal b{display:flex;gap:7px;align-items:center;justify-content:center;font-weight:400;font-size:24px;color:#f6e3a1;margin-top:3px}
.cr-bal em{display:block;font-style:normal;font-size:11.5px;color:#9d947c;margin-top:4px}
.cr-amt{display:flex;align-items:center;gap:8px;border:1.5px solid #3a3320;border-radius:20px;background:#0a0f0c;padding:5px 14px;box-shadow:inset 0 2px 8px rgba(0,0,0,.6);flex:0 0 auto}
.cr-amt input{flex:1;min-width:0;background:none;border:0;outline:0;color:#f6e3a1;font:22px Georgia,serif;padding:4px 0}
.cr-chips{display:flex;gap:6px;flex:0 0 auto}
.cr-chips button{flex:1;padding:7px 0;border-radius:99px;border:1px solid #3a3320;background:#101310;color:#bdb394;font-size:12px;cursor:pointer}
.cr-two{display:flex;gap:8px;flex:0 0 auto}
.cr-ghost{display:block;width:100%;box-sizing:border-box;padding:13px 10px;border-radius:15px;border:1.5px solid #a08340;background:#101310;color:#e4c482;font:700 13px Georgia,serif;letter-spacing:3px;text-transform:uppercase;cursor:pointer}
.cr-ghost:disabled{opacity:.45;cursor:default}
.cr-row{display:flex;align-items:center;gap:12px;width:100%;padding:9px 12px;border:1px solid #2c2a1d;border-radius:16px;background:linear-gradient(180deg,#121c16,#0c130e);color:#f1e8d3;font-size:14.5px;text-align:left;cursor:pointer;flex:0 0 auto;box-sizing:border-box}
.cr-row>img{width:48px;height:48px;flex:0 0 auto;filter:drop-shadow(0 3px 4px #000)}
.cr-row .ri{width:34px;height:34px;margin:0 7px;border-radius:50%;display:grid;place-items:center;border:1.5px solid #a08340;color:#e4c482;font-size:15px;background:radial-gradient(circle at 50% 25%,#2c4034,#121a15);flex:0 0 auto}
.cr-row small{display:block;font-size:11px;color:#8f8873;margin-top:1px}
.cr-row .ch{margin-left:auto;color:#a08340;font-size:20px}
.cr-row.r{border-color:#7a2a24;color:#f09a8c}
.cr-row.r .ri{border-color:#7a2a24;color:#e0584c}
.cr-pk{display:flex;gap:11px;align-items:center;padding:8px 10px;border:1px solid #2c2a1d;border-radius:16px;background:linear-gradient(180deg,#121c16,#0c130e);flex:0 0 auto}
.cr-pk>img{width:54px;height:54px;flex:0 0 auto;filter:grayscale(.45) brightness(.8) drop-shadow(0 3px 5px #000)}
.cr-pk.on{border-color:#3f7a55;box-shadow:0 0 12px rgba(127,224,143,.14)}
.cr-pk.on>img{filter:drop-shadow(0 0 8px rgba(127,224,143,.45)) drop-shadow(0 3px 5px #000)}
.cr-pk .m{flex:1;min-width:0}
.cr-pk .n{font-size:14.5px;color:#f6ecd0}
.cr-pk .s{font-size:10.5px;color:#9d947c;margin-top:1px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cr-pk .st{font:700 8.5px Arial;letter-spacing:1.4px;color:#7fe08f;margin-top:3px}
.cr-pk .bz{flex:0 0 auto;padding:7px 11px;border-radius:12px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 11px Georgia,serif;letter-spacing:1px;text-transform:uppercase;box-shadow:0 3px 0 #3d2f10;cursor:pointer;text-align:center}
.cr-pk .bz small{display:flex;gap:3px;align-items:center;justify-content:center;font:700 10px Georgia,serif;letter-spacing:0;margin-top:1px;text-transform:none}
.cr-pk .bz:active:not(:disabled){transform:translateY(2px);box-shadow:0 1px 0 #3d2f10}
.cr-pk .bz:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:none;cursor:default}
.cr-tax{display:flex;gap:6px}
.cr-tax button{flex:1;padding:9px 0;border-radius:12px;border:1px solid #3a3320;background:#101310;color:#bdb394;font-size:14px;cursor:pointer}
.cr-tax button.on{border-color:#e4c482;color:#1a1405;background:linear-gradient(180deg,#d8b45a,#8a6e30)}
.cr-gear{display:flex;align-items:center;gap:10px;padding:6px 8px;border:1px solid #2c2a1d;border-radius:14px;background:#0c130e}
.cr-gear .ic{width:44px;height:44px;flex:0 0 auto;display:grid;place-items:center}
.cr-gear .m{flex:1;min-width:0}
.cr-gear .n{font-size:13.5px;color:#f6ecd0}
.cr-gear .s{font-size:10.5px;color:#8f8873;margin-top:1px}
.cr-mini{padding:6px 13px;border-radius:99px;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd;font-size:12px;cursor:pointer;flex:0 0 auto}
.cr-mini.c{border-color:#e4c482;color:#1a1405;background:linear-gradient(180deg,#d8b45a,#8a6e30)}
.cr-mini:disabled{opacity:.4;cursor:default}
.cr-toast{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;

function Crest({ name, color, size, style }: { name: string; color: string; size?: number; style?: CSSProperties }) {
  return (
    <span
      className="cr-crest"
      aria-hidden="true"
      style={{
        ...(size ? { width: size, height: size, fontSize: Math.round(size * 0.43) } : {}),
        background: `radial-gradient(circle at 50% 28%, ${color}, #14110a 150%)`,
        ...style
      }}
    >
      {initial(name)}
    </span>
  );
}

function Toast({ error, message }: { error: string; message: string }) {
  const [toast, setToast] = useState<{ t: string; bad: boolean } | null>(null);
  useEffect(() => {
    const t = error || message;
    if (!t) return;
    setToast({ t, bad: !!error });
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [error, message]);
  if (!toast) return null;
  return (
    <div className="cr-toast" style={{ background: toast.bad ? "rgba(122,40,30,.96)" : "rgba(30,90,45,.96)", border: `1px solid ${toast.bad ? "#e25a48" : "#6fcf6f"}` }}>
      {toast.t}
    </div>
  );
}

type Opt = {
  key: string;
  label: string;
  note?: string;
  icon: string;
  danger?: boolean;
  confirm?: string; // asked for a second tap, and the words to show while waiting
  href?: string;
  run?: () => void;
};

function Sheet({ onClose, head, opts, busy, conf, setConf }: { onClose: () => void; head: ReactNode; opts: Opt[]; busy: boolean; conf: string; setConf: (k: string) => void }) {
  return (
    <>
      <div className="cr-dim" onClick={onClose} />
      <div className="cr-sheet" role="dialog">
        <div className="cr-grab" />
        <div className="cr-sh">{head}</div>
        {opts.map((o) => {
          const waiting = conf === o.key;
          const cls = `cr-opt${o.danger ? " r" : ""}${waiting ? " c" : ""}`;
          const inner = (
            <>
              <i>
                <Ico n={o.icon} size={15} />
              </i>
              <div>
                {waiting && o.confirm ? o.confirm : o.label}
                {!waiting && o.note && <small>{o.note}</small>}
                {waiting && <small>Tap again to confirm</small>}
              </div>
            </>
          );
          if (o.href)
            return (
              <Link key={o.key} href={o.href} className={cls}>
                {inner}
              </Link>
            );
          return (
            <button
              key={o.key}
              type="button"
              className={cls}
              disabled={busy}
              onClick={() => {
                if (o.confirm && !waiting) {
                  setConf(o.key);
                  return;
                }
                o.run?.();
              }}
            >
              {inner}
            </button>
          );
        })}
        <button type="button" className="cr-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ in a crew
export function CrewApp({
  crew,
  data,
  tab,
  setTab,
  busy,
  act,
  error,
  message,
  children
}: {
  crew: Mine;
  data: Data;
  tab: CrewTab;
  setTab: (t: CrewTab) => void;
  busy: boolean;
  act: Act;
  error: string;
  message: string;
  children: ReactNode;
}) {
  const { go } = useGame();
  const { ref, h } = useAppFit();
  const [now, setNow] = useState(() => Date.now());
  const [how, setHow] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [conf, setConf] = useState("");

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const manage = tab === "applications" || tab === "settings" || tab === "ledger";
  const pending = crew.applications.length;
  const closeSheet = () => {
    setMember(null);
    setLeaving(false);
    setConf("");
  };
  const done = () => closeSheet();

  const segs: { key: CrewTab; label: string; icon: string; on: boolean; badge?: number }[] = [
    { key: "overview", label: "Crew", icon: "flag", on: tab === "overview" },
    { key: "members", label: "Members", icon: "users", on: tab === "members" },
    { key: "bank", label: "Bank", icon: "vault", on: tab === "bank" },
    { key: "perks", label: "Perks", icon: "star", on: tab === "perks" },
    { key: "forum", label: "Forum", icon: "chat", on: tab === "forum" },
    ...(crew.canManage ? [{ key: "applications" as CrewTab, label: "Manage", icon: "gear", on: manage, badge: pending }] : [])
  ];

  const counts = {
    council: crew.members.filter((m) => m.role === "council").length,
    enforcer: crew.members.filter((m) => m.role === "enforcer").length,
    member: crew.members.filter((m) => m.role === "member").length
  };

  function memberOpts(m: Member): Opt[] {
    const o: Opt[] = [{ key: "profile", label: "View profile", icon: "user", href: `/profile/${encodeURIComponent(m.username)}` }];
    const boss = crew.isLeader;
    if (boss && !m.isLeader && m.role !== "council") {
            o.push({
        key: "promote",
        label: m.role === "enforcer" ? "Promote to council" : "Promote to enforcer",
        note: "Moves him up one wall",
        icon: "up",
        run: () => act({ action: "promote", username: m.username }, done)
      });
    }
    if (boss && !m.isLeader && m.role !== "member") {
      o.push({ key: "demote", label: "Demote", note: "Moves him down one wall", icon: "down", run: () => act({ action: "demote", username: m.username }, done) });
    }
    if (crew.canManage && m.askedToLeave && (boss || m.role !== "council")) {
      o.push({ key: "release", label: "Let him go", note: "He asked to leave", icon: "door", run: () => act({ action: "release", username: m.username }, done) });
    }
    if (crew.canManage && !m.isLeader && (boss || m.role !== "council")) {
      o.push({ key: "kick", label: "Remove from crew", icon: "userminus", confirm: "Remove him from the crew?", run: () => act({ action: "kick", username: m.username }, done) });
    }
    if (boss && !m.isLeader) {
      o.push({
        key: "hardkick",
        label: "Hard kick",
        note: "1% health, and all his guns and protection are gone",
        icon: "userminus",
        danger: true,
        confirm: "Strip him and throw him out? 1% health, all guns and protection gone",
        run: () => act({ action: "hardkick", username: m.username }, done)
      });
    }
    if (!m.dead && RUNG[crew.myRole ?? "member"] !== RUNG[m.role]) {
      const cost = crew.betrayCost ?? 100;
      o.push({
        key: "betray",
        label: "Betray",
        note: `${cost} bullets. It kills him, and the crew kills you`,
        icon: "skull",
        danger: true,
        confirm: `Kill him, and die? ${cost} bullets`,
        run: () => act({ action: "betray", username: m.username }, done)
      });
    }
    return o;
  }

  function leaveOpts(): Opt[] {
    return [
      {
        key: "ask",
        label: crew.askedToLeave ? "Take back my request to leave" : "Ask to be let go",
        note: crew.askedToLeave ? "The boss and council can see your request" : "If the boss or council agree, you walk out clean",
        icon: "door",
        run: () => act({ action: crew.askedToLeave ? "cancelleave" : "askleave" }, done)
      },
      {
        key: "leave",
        label: "Leave the hard way",
        note: "You lose all your guns and protection, and drop to 1% health",
        icon: "skull",
        danger: true,
        confirm: "Leave now? You lose all your guns and protection, and drop to 1% health",
        run: () => act({ action: "leave" }, done)
      }
    ];
  }

  // Layers
  const L = crew.layers;
  const paidMs = L?.paidUntil ? new Date(L.paidUntil).getTime() : 0;
  const startMs = L?.startsAt ? new Date(L.startsAt).getTime() : 0;
  let lTitle = "Layers are off";
  let lSub = "Everyone in the crew is open to a shot";
  let lFrac: number | null = null;
  let lLeft = "";
  if (L?.state === "up") {
    const left = Math.max(0, paidMs - now);
    lTitle = "Layers are up";
    lSub = L.paidUntil ? `Paid until ${new Date(L.paidUntil).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · ${gbp(L.fee)} an hour` : `${gbp(L.fee)} an hour`;
    lFrac = Math.min(1, left / LAYER_HOUR_MS);
    lLeft = timerClock(Math.ceil(left / 1000));
  } else if (L?.state === "warming") {
    const left = Math.max(0, startMs - now);
    lTitle = "Walls going up";
    lSub = "Switched on. Until then everyone is open to a shot";
    lFrac = Math.max(0, Math.min(1, 1 - left / LAYER_WARMUP_MS));
    lLeft = timerClock(Math.ceil(left / 1000));
  } else if (L) {
    lSub = `Switch on to raise the walls · ${gbp(L.fee)} an hour`;
  }

  const lockLeft = crew.lockUntil ? Math.max(0, Math.ceil((new Date(crew.lockUntil).getTime() - now) / 1000)) : 0;

  return (
    <div ref={ref} className="cr" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="cr-hd">
        <button type="button" className="b" onClick={() => go("Home")}>
          ‹ Home
        </button>
        <span className="t">Crew</span>
      </div>

      <div className="cr-seg">
        {segs.map((s) => (
          <button key={s.key} type="button" className={s.on ? "on" : ""} onClick={() => setTab(s.key)}>
            <Ico n={s.icon} size={16} />
            {s.label}
            {!!s.badge && <b>{s.badge}</b>}
          </button>
        ))}
      </div>

      {manage && (
        <div className="cr-pills">
          <button type="button" className={tab === "applications" ? "on" : ""} onClick={() => setTab("applications")}>
            Applications{pending > 0 && <b>{pending}</b>}
          </button>
          <button type="button" className={tab === "settings" ? "on" : ""} onClick={() => setTab("settings")}>
            Settings
          </button>
          {crew.isLeader && (
            <button type="button" className={tab === "ledger" ? "on" : ""} onClick={() => setTab("ledger")}>
              Ledger
            </button>
          )}
        </div>
      )}

      {lockLeft > 0 && <div className="cr-lock">Lockdown. A member was shot dead. Nobody can join, leave or be moved. Money can still come out of the bank. For another {timerClock(lockLeft)}.</div>}

      {tab === "overview" && (
        <div className="cr-body">
          <div
            className="cr-hero"
            style={{
              background: `radial-gradient(ellipse at 18% 0, ${rgba(crew.color, 0.55)}, transparent 62%), repeating-linear-gradient(135deg, rgba(255,255,255,.035) 0 2px, transparent 2px 14px), linear-gradient(180deg,#1a2a22,#0b120e)`,
              boxShadow: `0 0 18px ${rgba(crew.color, 0.22)}`
            }}
          >
            <div className="r">
              <Crest name={crew.name} color={crew.color} />
              <div style={{ minWidth: 0 }}>
                <div className="cr-nm">{crew.name}</div>
                <span className="cr-by">
                  <i>
                    <Ico n="crown" size={10} />
                  </i>
                  Led by {crew.leaderName}
                </span>
              </div>
            </div>
            <div className="cr-mot">{crew.motto ? `“${crew.motto}”` : "No crew description yet."}</div>
          </div>
          <div className="cr-tiles">
            <div className="cr-tile">
              <span className="f">
                <Ico n="users" size={14} />
              </span>
              <small>Members</small>
              <b>
                {crew.members.length}/{data.maxMembers}
              </b>
            </div>
            <div className="cr-tile">
              <span className="f">
                <Ico n="vault" size={14} />
              </span>
              <small>Crew bank</small>
              <b>
                <CashIcon width={15} />
                {crew.bank >= 1_000_000 ? `£${short(crew.bank)}` : gbp(crew.bank)}
              </b>
            </div>
            <div className="cr-tile">
              <span className="f">
                <Ico n="calendar" size={14} />
              </span>
              <small>Founded</small>
              <b>{new Date(crew.createdAt).toLocaleDateString("en-GB", { month: "short", year: "2-digit" })}</b>
            </div>
          </div>

          {L && (
            <div className="cr-card">
              <div className="cr-lh">
                <div className={`cr-shield ${L.state}`}>
                  <Ico n="shield" size={19} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="t">{lTitle}</div>
                  <div className="s">{lSub}</div>
                </div>
                {crew.isLeader && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={L.state !== "off"}
                    aria-label="Layers"
                    disabled={busy}
                    className={`cr-sw${L.state !== "off" ? " on" : ""}`}
                    onClick={() => act({ action: "layers", on: L.state === "off" })}
                  />
                )}
              </div>
              {lFrac !== null && (
                <>
                  <div className="cr-prog">
                    <i style={{ width: `${Math.round(lFrac * 100)}%` }} />
                  </div>
                  <div className="cr-pl">
                    <span>{L.state === "up" ? "Walls stand" : "Walls go up in"}</span>
                    <span>{lLeft}</span>
                                      </div>
                </>
              )}
              <button type="button" className="cr-more" onClick={() => setHow(!how)}>
                <Ico n="info" size={13} />
                {how ? "Hide how layers work" : "How layers work"}
              </button>
              {how && (
                <div className="cr-how">
                  <p>
                    Four walls: members, then enforcers (up to {L.maxEnforcers ?? 6}), then the council (up to {L.maxCouncil}), then the boss. With layers up, nobody can shoot an enforcer until every member standing is dead, the council until the enforcers are dead too, or the boss until the council is dead as well. A shot at a protected man kills the shooter. If the boss is shot dead, the crew is gone.
                  </p>
                  <p>
                    Betrayal: you can shoot the nearest manned rung above or below yours for {crew.betrayCost ?? 100} bullets, walls or no walls. If a rung is empty it is skipped, so with no enforcers or council a member can reach the boss. It always kills, but the crew kills you in the same moment. You must have been in the crew for 24 hours, and not under new-player protection.
                  </p>
                  <p>
                    {gbp(L.fee)} comes out of the crew bank every hour the walls stand. If the bank can&apos;t pay, it goes into debt, up to £6,000,000. Nobody can take money out while it owes. Past that, the whole crew falls. Dead members, new recruits and members who have just come back (24 hours) and anyone under protection or in a safe house don&apos;t count towards a wall.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="cr-acts">
            <button type="button" className="cr-a g" onClick={() => setTab("bank")}>
              <i>£</i>Donate
            </button>
            <Link href={`/crew/${crew.id}`} className="cr-a">
              <i>
                <Ico n="card" size={20} />
              </i>
              Crew profile
            </Link>
            {crew.isLeader ? (
              <button type="button" className="cr-a" onClick={() => setTab("settings")}>
                <i>
                  <Ico n="gear" size={20} />
                </i>
                Settings
              </button>
            ) : (
              <button type="button" className="cr-a" onClick={() => setLeaving(true)}>
                <i>
                  <Ico n="door" size={20} />
                </i>
                Leave
              </button>
            )}
          </div>
        </div>
      )}

      {tab === "members" && (
        <>
          <div className="cr-sum">
            <div>
              <b>1</b>
              <small>Boss</small>
            </div>
            <div>
              <b>{counts.council}</b>
              <small>Council</small>
            </div>
            <div>
              <b>{counts.enforcer}</b>
              <small>Enforcers</small>
            </div>
            <div>
              <b>{counts.member}</b>
              <small>Members</small>
            </div>
          </div>
          <div className="cr-body">
            {crew.members.map((m) => (
              <button key={m.username} type="button" className={`cr-mem${m.isLeader ? " l" : ""}${m.dead ? " dead" : ""}`} onClick={() => setMember(m)}>
                <Crest name={m.username} color={crew.color} />
                <div className="m">
                  <div className="n">
                    <span className="nm2">{m.username}</span>
                    {m.role !== "member" && <span className={`cr-badge${m.role === "leader" ? " l" : m.role === "enforcer" ? " e" : ""}`}>{m.role}</span>}
                  </div>
                  <div className="s">
                    {m.dead ? "Dead" : (m.wallIn ?? 0) > 0 ? `${m.rank} · back on the wall in ${timerClock(m.wallIn ?? 0)}` : m.askedToLeave ? `${m.rank} · asked to be let go` : m.rank}
                  </div>
                </div>
                <div className="g">
                  {m.donated > 0 ? (
                    <>
                      <CashIcon width={14} />£{short(m.donated)}
                    </>
                  ) : (
                    "—"
                  )}
                </div>
                <span className="cr-k">⋯</span>
              </button>
            ))}
          </div>
        </>
      )}

      {tab === "bank" && <CrewBankApp crew={crew} data={data} busy={busy} act={act} />}
      {tab === "perks" && <CrewPerksApp crew={crew} busy={busy} act={act} />}
      {tab === "applications" && crew.canManage && <CrewApplicationsApp crew={crew} busy={busy} act={act} />}
      {tab === "settings" && crew.canManage && <CrewSettingsApp crew={crew} data={data} busy={busy} act={act} setTab={setTab} />}
      {tab === "forum" && <div className="cr-fill">{children}</div>}
      {tab === "ledger" && crew.isLeader && <CrewLedgerApp />}

      {member && (
        <Sheet
          onClose={closeSheet}
          busy={busy}
          conf={conf}
          setConf={setConf}
          opts={memberOpts(member)}
          head={
            <>
              <Crest name={member.username} color={crew.color} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 19, color: "#f6ecd0" }}>{member.username}</div>
                <div style={{ fontSize: 12, color: "#9d947c" }}>
                  {member.role === "leader" ? "Leader" : member.role === "council" ? "Council" : member.role === "enforcer" ? "Enforcer" : "Member"} · {member.rank} · gave {gbp(member.donated)}
                </div>
              </div>
            </>
          }
        />
      )}

      {leaving && (
        <Sheet
          onClose={closeSheet}
          busy={busy}
          conf={conf}
          setConf={setConf}
          opts={leaveOpts()}
          head={
            <div>
              <div style={{ fontSize: 19, color: "#f6ecd0" }}>Leave {crew.name}</div>
              <div style={{ fontSize: 12, color: "#9d947c" }}>{crew.askedToLeave ? "You have asked to be let go." : "Choose how you want to go."}</div>
            </div>
          }
        />
      )}

      <Toast error={error} message={message} />
    </div>
  );
}

// ------------------------------------------------------------ not in a crew
export function CrewJoinApp({
  data,
  busy,
  act,
  error,
  message,
  openApplication,
  applyInfo,
  setApplyInfo,
  answers,
  setAnswers
}: {
  data: Data;
  busy: boolean;
  act: Act;
  error: string;
  message: string;
  openApplication: (crewId: string) => void;
  applyInfo: ApplyInfo | null;
  setApplyInfo: (a: ApplyInfo | null) => void;
  answers: string[];
  setAnswers: (a: string[]) => void;
}) {
  const { go } = useGame();
  const { ref, h } = useAppFit();
  const [view, setView] = useState<"join" | "start" | "why">("join");
  const [name, setName] = useState("");
  const taken = data.crews.map((c) => c.color);
  const [color, setColor] = useState(() => CREW_COLOURS.find((c) => !taken.includes(c)) ?? CREW_COLOURS[0]);
  const full = !data.staff && data.crewCount >= data.maxCrews;
  const open = applyInfo ? !applyInfo.alreadyApplied && applyInfo.members < applyInfo.maxMembers : false;

  return (
    <div ref={ref} className="cr" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="cr-hd">
        <button type="button" className="b" onClick={() => go("Home")}>
          ‹ Home
        </button>
        <span className="t">Crews</span>
      </div>

      <div className="cr-pills">
        <button type="button" className={view === "join" ? "on" : ""} onClick={() => setView("join")}>
          Join a crew
        </button>
        <button type="button" className={view === "start" ? "on" : ""} onClick={() => setView("start")}>
          Start a crew
        </button>
        <button type="button" className={view === "why" ? "on" : ""} onClick={() => setView("why")}>
          Why join
        </button>
      </div>

      {view === "join" && (
        <>
          <div className="cr-lbl">
            {data.crews.length} {data.crews.length === 1 ? "crew" : "crews"} · pick one to apply
          </div>
                    <div className="cr-body">
            {data.crews.length === 0 && <div className="cr-card cr-txt" style={{ textAlign: "center" }}>There are no crews yet. Start the first one.</div>}
            {data.crews.map((c) => {
              const crewFull = c.members >= data.maxMembers;
              return (
                <div key={c.id} className="cr-cc" style={{ borderLeft: `5px solid ${c.color}` }}>
                  <Crest name={c.name} color={c.color} />
                  <div className="m">
                    <div className="n">{c.name}</div>
                    <div className="s">
                      {c.members} of {data.maxMembers} members
                    </div>
                    <div className="bar">
                      <i style={{ width: `${Math.min(100, Math.round((c.members / data.maxMembers) * 100))}%` }} />
                    </div>
                  </div>
                  <button type="button" className="cr-ap" disabled={crewFull} onClick={() => openApplication(c.id)}>
                    {crewFull ? "Full" : "Apply"}
                  </button>
                </div>
              );
            })}
          </div>
          <button type="button" className="cr-buy" onClick={() => setView("start")}>
            Start your own crew
          </button>
        </>
      )}

      {view === "start" && (
        <div className="cr-body">
          <div className="cr-card">
            <div className="cr-txt">
              Become leader of a crew with up to {data.maxMembers} members. Only {data.maxCrews} crews can exist at once ({data.crewCount} so far). Starting one costs money, but no weekly payment is due.
            </div>
            <div className="cr-cost" style={{ marginTop: 10 }}>
              <div className="cr-lbl" style={{ padding: 0 }}>
                Start cost
              </div>
              <b>
                <CashIcon width={22} />
                {gbp(data.cost)}
              </b>
            </div>
          </div>
          <div className="cr-card" style={{ display: "grid", gap: 10 }}>
            <div>
              <div className="cr-lbl" style={{ padding: "0 0 5px" }}>
                Name
              </div>
              <input className="cr-in" value={name} maxLength={24} placeholder="Name of crew" onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <div className="cr-lbl" style={{ padding: "0 0 6px" }}>
                Colour
              </div>
              <div className="cr-sw8">
                {CREW_COLOURS.map((c) => {
                  const used = taken.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      disabled={used}
                      aria-label={used ? `Colour ${c} is taken` : `Colour ${c}`}
                      onClick={() => setColor(c)}
                      style={{
                        background: c,
                        border: color === c ? "2px solid #f7efdb" : "1px solid #3a3a34",
                        boxShadow: color === c ? "0 0 0 1px #000" : "none",
                        opacity: used ? 0.25 : 1,
                        cursor: used ? "not-allowed" : "pointer"
                      }}
                    >
                      {used ? "✕" : ""}
                    </button>
                  );
                })}
              </div>
              <div className="cr-txt" style={{ fontSize: 11.5, marginTop: 6 }}>
                Your colour is the banner shown on every member&apos;s profile.
              </div>
            </div>
            <div className="cr-cc" style={{ borderLeft: `5px solid ${color}` }}>
              <Crest name={name || "?"} color={color} />
              <div className="m">
                <div className="n">{name.trim() || "Your crew"}</div>
                <div className="s">You as leader</div>
              </div>
            </div>
          </div>
          <button type="button" className="cr-buy" disabled={busy || full || !name.trim()} onClick={() => act({ action: "start", name, color })}>
            {full ? "All crews taken" : "Start crew"}
          </button>
        </div>
      )}

      {view === "why" && (
        <div className="cr-body">
          <div className="cr-card">
            {[
              ["vault", "Crew bank", "Pool money with your members. Anyone can pay in, the leader and council take it out."],
              ["chat", "Private forum", "A board only your crew can read, for planning and talk."],
              ["flag", "Your colours", "Your crew's colour shows on every member's profile."],
              ["users", "Recruitment", `Up to ${data.maxMembers} members, chosen by the leader and council from applications.`]
            ].map(([ic, t, d]) => (
              <div key={t} className="cr-perk">
                <i>
                  <Ico n={ic} size={15} />
                </i>
                <div>
                  <b>{t}</b>
                  <span>{d}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {applyInfo && (
        <>
          <div className="cr-dim" onClick={() => setApplyInfo(null)} />
          <div className="cr-sheet" role="dialog">
            <div className="cr-grab" />
            <div className="cr-sh">
              <Crest name={applyInfo.name} color={applyInfo.color} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 19, color: "#f6ecd0" }}>{applyInfo.name}</div>
                <div style={{ fontSize: 12, color: "#9d947c" }}>
                  {applyInfo.members} of {applyInfo.maxMembers} members
                </div>
              </div>
            </div>
            {applyInfo.alreadyApplied ? (
              <div className="cr-txt">You have already applied to this crew. The leader will get back to you by letter.</div>
            ) : applyInfo.members >= applyInfo.maxMembers ? (
              <div className="cr-txt">This crew is full.</div>
            ) : applyInfo.questions.length === 0 ? (
              <div className="cr-txt">This crew has no questions. Press Apply and the leader will see your name.</div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                <div className="cr-txt">Answer the leader&apos;s questions.</div>
                {applyInfo.questions.map((q, i) => (
                  <label key={i} style={{ display: "grid", gap: 4 }}>
                    <span style={{ fontSize: 12.5, color: "#e4c04d" }}>
                      {i + 1}. {q}
                    </span>
                    <textarea
                      className="cr-in"
                      rows={2}
                      maxLength={MAX_ANSWER_LENGTH}
                      value={answers[i] ?? ""}
                      onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))}
                      style={{ resize: "none" }}
                    />
                  </label>
                ))}
              </div>
            )}
            <div style={{ marginTop: 12 }}>
              {open && (
                <button type="button" className="cr-buy" disabled={busy} onClick={() => act({ action: "apply", crewId: applyInfo.id, answers }, () => setApplyInfo(null))}>
                  Apply
                </button>
              )}
              <button type="button" className="cr-cancel" onClick={() => setApplyInfo(null)}>
                {open ? "Cancel" : "Back"}
              </button>
            </div>
          </div>
        </>
      )}

      <Toast error={error} message={message} />
    </div>
  );
}
