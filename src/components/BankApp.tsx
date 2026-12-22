"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { commas } from "@/lib/commas";
import { MEMBER_TIERS } from "@/lib/bank-member";

// App only. The Local Bank screen: balances, interest, one form for deposit / withdraw / transfer, and a statement.
// Same data and same actions as the website bank (components/BankSection.tsx); this only draws them differently.

type Row = { id: string; at: string; who: string; player: boolean; amount: number; reference: string };
type History = {
  name?: string;
  member?: { tier: number; level: number; covers: number; activeAt: string | null; warnUntil: string | null };
  money: number;
  bank: number;
  interestPercent: number;
  nextInterestAt: string | null;
  nextInterest: number;
  feePercent: number;
  sent: Row[];
  received: Row[];
  totalSent: number;
  totalReceived: number;
};

type Mode = "deposit" | "withdraw" | "transfer" | "statement";
type Filter = "all" | "out" | "in";

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const DAY_MS = 24 * 60 * 60 * 1000;
const TZ = "Europe/London";
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
function dayLabel(iso: string): string {
  const k = dayKey(iso);
  const now = Date.now();
  if (k === dayKey(new Date(now).toISOString())) return "Today";
  if (k === dayKey(new Date(now - DAY_MS).toISOString())) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
}

function left(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}h ${m}m ${s}s`;
}

// £51.8m, £100m, £1.2bn
function short(n: number) {
  if (n >= 1_000_000_000) return `£${+(n / 1_000_000_000).toFixed(1)}bn`;
  if (n >= 1_000_000) return `£${+(n / 1_000_000).toFixed(1)}m`;
  return `£${n.toLocaleString("en-GB")}`;
}

const ICONS: Record<string, string> = {
  crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z",
  gift: "M3 8h18v4H3zM4 13h16v8H4zM11 8h2v13h-2zM12 8C9 8 6.500 6.500 7.500 4.800 8.800 3.200 11.500 4.500 12 8zm0 0c3 0 5.500-1.500 4.500-3.200C15.200 3.200 12.500 4.500 12 8z",
  coins: "M12 3c4.400 0 8 1.100 8 2.500S16.400 8 12 8 4 6.900 4 5.500 7.600 3 12 3zM4 9c0 1.400 3.600 2.500 8 2.500S20 10.400 20 9v3c0 1.400-3.600 2.500-8 2.500S4 13.400 4 12V9zm0 5c0 1.400 3.600 2.500 8 2.500s8-1.100 8-2.500v3c0 1.400-3.600 2.500-8 2.500S4 18.400 4 17v-3z",
  shield: "M12 2l8 3v6c0 5-3.500 9-8 11C7.500 20 4 16 4 11V5l8-3z",
  gem: "M6 3h12l4 6-10 12L2 9l4-6zm1.500 6l4.500 9 4.500-9h-9z",
  vault: "M3 4h18v14H3zM5 6v10h14V6zm7 2a3 3 0 100 6 3 3 0 000-6zM6 18h2v2H6zm10 0h2v2h-2z"
};
function Ic({ n, size = 14 }: { n: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true" style={{ flex: "0 0 auto" }}>
      <path d={ICONS[n]} />
    </svg>
  );
}
const TIER_LOOK = [
  { cls: "c1", icon: "coins" },
  { cls: "c2", icon: "shield" },
  { cls: "", icon: "crown" },
  { cls: "c3", icon: "gem" },
  { cls: "c5", icon: "gem" }
];

const CSS = `
  .rr-bk { display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; }
  .rr-bk-hd { position: relative; display: flex; align-items: center; justify-content: center; padding: 7px 12px 9px; margin-bottom: 6px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #34291a, #14110a); box-shadow: 0 0 12px rgba(176, 144, 74, 0.25); flex: 0 0 auto; min-height: 34px; box-sizing: border-box; }
  .rr-bk-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-bk-hd .t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; white-space: nowrap; }
  .rr-bk-hd button { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 2px; font-family: inherit; font-size: 14px; color: #e4c482; cursor: pointer; }
  .rr-bk-scroll { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; display: flex; flex-direction: column; gap: 6px; padding-bottom: 2px; }
  .rr-bk-vault { position: relative; flex: 0 0 auto; border: 2px solid #b0904a; border-radius: 18px; padding: 8px 12px 9px; background: radial-gradient(ellipse at 15% 0, #2f8a5a 0, #14442b 55%, #0b2216 100%); box-shadow: 0 0 16px rgba(176, 144, 74, 0.25); overflow: hidden; }
  .rr-bk-vault::before { content: ""; position: absolute; inset: 4px; border: 1px solid rgba(228, 196, 130, 0.3); border-radius: 14px; pointer-events: none; }
  .rr-bk-vault .wm { position: absolute; right: -14px; top: -16px; font-size: 100px; line-height: 1; color: rgba(228, 196, 130, 0.07); pointer-events: none; }
  .rr-bk-gold { position: relative; flex: 0 0 auto; border: 2px solid #d9b95f; border-radius: 18px; padding: 11px 12px 10px; background: radial-gradient(ellipse at 85% 0, #6a5a2a 0, #2c2410 45%, #120f08 100%); box-shadow: 0 0 18px rgba(217, 185, 95, 0.3); overflow: hidden; }
  .rr-bk-gold::before { content: ""; position: absolute; inset: 4px; border: 1px solid rgba(240, 210, 122, 0.3); border-radius: 14px; pointer-events: none; }
  .rr-bk-gold::after { content: ""; position: absolute; top: -40px; left: -60px; width: 120px; height: 240px; background: linear-gradient(90deg, transparent, rgba(255, 240, 190, 0.12), transparent); transform: rotate(22deg); pointer-events: none; }
  .rr-bk-gold.t1 { border-color: #d9a77a; background: radial-gradient(ellipse at 85% 0, #7a4a26 0, #2e1d10 45%, #120b06 100%); box-shadow: 0 0 18px rgba(217, 167, 122, 0.3); }
  .rr-bk-gold.t1::before { border-color: rgba(217, 167, 122, 0.3); }
  .rr-bk-gold.t1 .rr-bk-tn { color: #f0c9a4; }
  .rr-bk-gold.t2 { border-color: #dfe2e5; background: radial-gradient(ellipse at 85% 0, #6b737b 0, #2a2e33 45%, #0f1113 100%); box-shadow: 0 0 18px rgba(223, 226, 229, 0.28); }
  .rr-bk-gold.t2::before { border-color: rgba(223, 226, 229, 0.3); }
  .rr-bk-gold.t2 .rr-bk-tn { color: #eef0f2; }
  .rr-bk-gold.t4 { border-color: #b9c9de; background: radial-gradient(ellipse at 85% 0, #56698a 0, #1f2a3b 45%, #0a0e15 100%); box-shadow: 0 0 20px rgba(185, 201, 222, 0.35); }
  .rr-bk-gold.t4::before { border-color: rgba(185, 201, 222, 0.35); }
  .rr-bk-gold.t4 .rr-bk-tn { color: #dde8f6; }
  .rr-bk-gold.t5 { border-color: #d6f0ff; background: radial-gradient(ellipse at 85% 0, #5db4e0 0, #14486a 40%, #06182a 100%); box-shadow: 0 0 24px rgba(150, 220, 255, 0.5); }
  .rr-bk-gold.t5::before { border-color: rgba(214, 240, 255, 0.45); }
  .rr-bk-gold.t5::after { width: 140px; background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.22), transparent); }
  .rr-bk-gold.t5 .rr-bk-tn { color: #eaf8ff; text-shadow: 0 0 10px rgba(150, 220, 255, 0.6); }
  .rr-bk-gold.t5 .rr-bk-pk, .rr-bk-gold.t4 .rr-bk-pk, .rr-bk-gold.t2 .rr-bk-pk { color: #eaf4fb; border-color: rgba(214, 240, 255, 0.55); }
  .rr-bk-tr { position: relative; display: flex; align-items: center; gap: 9px; }
  .rr-bk-crest { width: 44px; height: 44px; border-radius: 50%; border: 2px solid #f0d27a; background: radial-gradient(circle at 35% 25%, #f8e7a6, #a8893f 60%, #5a4620); display: flex; align-items: center; justify-content: center; color: #2a2210; box-shadow: 0 0 10px rgba(240, 210, 122, 0.5); flex: 0 0 auto; }
  .rr-bk-crest.c1 { background: radial-gradient(circle at 35% 25%, #d9a77a, #8a5a30 60%, #4a2e18); border-color: #d9a77a; }
  .rr-bk-crest.c2 { background: radial-gradient(circle at 35% 25%, #f2f2f2, #9aa0a6 60%, #555a60); border-color: #e6e6e6; }
  .rr-bk-crest.c3 { background: radial-gradient(circle at 35% 25%, #eef3fa, #8c9db8 60%, #3e4b60); border-color: #cfd9e8; }
  .rr-bk-crest.c5 { background: radial-gradient(circle at 35% 25%, #ffffff, #8fdcff 50%, #2b7fb0); border-color: #e6f7ff; box-shadow: 0 0 14px rgba(150, 220, 255, 0.8); }
  .rr-bk-crest.c4 { background: radial-gradient(circle at 35% 25%, #e8f6ff, #8fc6e6 55%, #3a6f94); border-color: #cfeaff; }
  .rr-bk-tn { font-size: 17px; letter-spacing: 3px; text-transform: uppercase; color: #f8e7a6; }
  .rr-bk-ts { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #cdbb85; margin-top: 1px; }
  .rr-bk-pk { margin-left: auto; font-family: Arial, Helvetica, sans-serif; font-size: 11px; font-weight: 700; color: #f8e7a6; border: 1px solid #a08340; background: rgba(0, 0, 0, 0.35); border-radius: 99px; padding: 5px 10px; display: flex; gap: 6px; align-items: center; cursor: pointer; }
  .rr-bk-worth { position: relative; text-align: center; font-size: 30px; color: #ffe08a; text-shadow: 0 2px 3px #000; line-height: 1.05; margin-top: 7px; overflow-wrap: anywhere; }
  .rr-bk-pg { position: relative; margin-top: 8px; }
  .rr-bk-pg .l { display: flex; justify-content: space-between; gap: 8px; font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #cdbb85; margin-bottom: 3px; }
  .rr-bk-pgb { height: 7px; border-radius: 5px; background: #0b0905; border: 1px solid #6b5d3a; overflow: hidden; }
  .rr-bk-pgb i { display: block; height: 100%; background: linear-gradient(90deg, #8a7038, #f0d27a); }
  .rr-bk-gold.t1 .rr-bk-worth { color: #f4cfa8; }
  .rr-bk-gold.t2 .rr-bk-worth { color: #f2f4f6; }
  .rr-bk-gold.t4 .rr-bk-worth { color: #e4eefb; }
  .rr-bk-gold.t5 .rr-bk-worth { color: #f0fbff; text-shadow: 0 0 14px rgba(150, 220, 255, 0.7), 0 2px 3px #000; }
  .rr-bk-gold.t1 .rr-bk-pgb { border-color: #8a5a30; }
  .rr-bk-gold.t1 .rr-bk-pgb i { background: linear-gradient(90deg, #8a5a30, #e0b088); }
  .rr-bk-gold.t2 .rr-bk-pgb { border-color: #7d848b; }
  .rr-bk-gold.t2 .rr-bk-pgb i { background: linear-gradient(90deg, #7d848b, #f0f2f4); }
  .rr-bk-gold.t4 .rr-bk-pgb { border-color: #5d708c; }
  .rr-bk-gold.t4 .rr-bk-pgb i { background: linear-gradient(90deg, #5d708c, #dbe7f6); }
  .rr-bk-gold.t5 .rr-bk-pgb { border-color: #4a8db4; }
  .rr-bk-gold.t5 .rr-bk-pgb i { background: linear-gradient(90deg, #2b7fb0, #e6f7ff); }
  .rr-bk-lv { border: 1px solid #4a4128; border-radius: 14px; padding: 8px 11px; background: #15201a; display: flex; gap: 10px; align-items: flex-start; flex: 0 0 auto; }
  .rr-bk-lv.me { border: 2px solid #f0d27a; background: linear-gradient(180deg, #2a2417, #15130c); box-shadow: 0 0 12px rgba(240, 210, 122, 0.25); }
  .rr-bk-lv .rr-bk-crest { width: 34px; height: 34px; }
  .rr-bk-lv h4 { margin: 0; font-size: 14px; font-weight: 400; letter-spacing: 2px; text-transform: uppercase; color: #f3e6bd; }
  .rr-bk-lv small { display: block; font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; line-height: 1.35; color: #b7ad93; margin-top: 1px; }
  .rr-bk-lv .req { margin-left: auto; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 11px; color: #e4c482; text-align: right; white-space: nowrap; }
  .rr-bk-lab { font-family: Arial, Helvetica, sans-serif; font-size: 9.5px; letter-spacing: 1.6px; text-transform: uppercase; color: #a9a08a; }
  .rr-bk-vault .rr-bk-lab { color: #b9d6c0; }
  .rr-bk-n { text-align: center; font-size: 28px; color: #ffe08a; text-shadow: 0 2px 3px #000; line-height: 1.05; margin-top: 2px; overflow-wrap: anywhere; }
  .rr-bk-two { display: flex; gap: 7px; margin-top: 6px; }
  .rr-bk-t2 { flex: 1; min-width: 0; background: rgba(0, 0, 0, 0.38); border: 1px solid #4a7a5a; border-radius: 12px; padding: 5px 9px; }
  .rr-bk-t2 .v { font-size: 15px; color: #fff3c9; margin-top: 2px; overflow-wrap: anywhere; }
  .rr-bk-card { flex: 0 0 auto; border: 1px solid #6b5d3a; border-radius: 14px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.25)), #1b2822; padding: 7px 12px; }
  .rr-bk-int { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .rr-bk-pb { height: 7px; border-radius: 5px; background: #0b100d; border: 1px solid #4a4128; overflow: hidden; margin-top: 6px; }
  .rr-bk-pb i { display: block; height: 100%; background: linear-gradient(90deg, #8a7038, #f0d27a); transition: width 1s linear; }
  .rr-bk-seg { display: flex; flex: 0 0 auto; border: 1px solid #a08340; border-radius: 99px; background: #101713; padding: 3px; gap: 3px; }
  .rr-bk-seg button { flex: 1; min-width: 0; border: 1px solid transparent; border-radius: 99px; background: none; padding: 6px 0; font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; color: #b7ad93; cursor: pointer; }
  .rr-bk-seg button.on { background: linear-gradient(180deg, #9a7f3e, #5a4620); color: #fff8e0; border-color: #e4c482; font-weight: 700; }
  .rr-bk-panel { flex: 0 0 auto; border: 2px solid #a08340; border-radius: 16px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.3)), #18231d; padding: 9px; display: flex; flex-direction: column; gap: 6px; }
  .rr-bk-inp { display: flex; align-items: center; height: 42px; border: 1px solid #a08340; border-radius: 11px; background: #0b100d; padding: 0 12px; box-shadow: inset 0 2px 6px #000; }
  .rr-bk-inp small { font-size: 15px; color: #a08340; margin-right: 6px; }
  .rr-bk-inp input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font-family: Georgia, serif; font-size: 21px; color: #fff3c9; }
  .rr-bk-fld { display: flex; align-items: center; height: 36px; border: 1px solid #6b5d3a; border-radius: 10px; background: #0b100d; padding: 0 12px; }
  .rr-bk-fld input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font-family: Georgia, serif; font-size: 16px; color: #f1e8d3; }
  .rr-bk-qs { display: flex; gap: 6px; }
  .rr-bk-qs button { flex: 1; min-width: 0; padding: 6px 0; border: 1px solid #3d4a41; border-radius: 9px; background: #1a221e; color: #d9c9a0; font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; cursor: pointer; }
  .rr-bk-pv { display: flex; justify-content: space-between; gap: 8px; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #a9a08a; padding: 0 2px; }
  .rr-bk-pv b { color: #e8dcb8; font-weight: 400; }
  .rr-bk-fee { display: flex; justify-content: space-between; gap: 8px; background: #2a2417; border: 1px solid #6b5d3a; border-radius: 10px; padding: 5px 10px; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #ddc18d; }
  .rr-bk-go { display: flex; align-items: center; justify-content: center; gap: 8px; height: 42px; border-radius: 99px; border: 1px solid #f0d27a; background: linear-gradient(180deg, #a8893f, #5a4620); color: #fff8e0; font-family: Georgia, serif; font-size: 16px; letter-spacing: 1.5px; text-transform: uppercase; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25); cursor: pointer; }
  .rr-bk-go:disabled { opacity: 0.5; cursor: default; }
  .rr-bk-msg { font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; text-align: center; line-height: 1.35; }
  .rr-bk-hint { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #8c846e; text-align: center; line-height: 1.4; flex: 0 0 auto; }
  .rr-bk-fl { display: flex; gap: 6px; align-items: center; flex: 0 0 auto; }
  .rr-bk-fl button { padding: 5px 13px; border: 1px solid #3d4a41; border-radius: 99px; background: #1a221e; color: #a89f86; font-family: Arial, Helvetica, sans-serif; font-size: 12px; cursor: pointer; }
  .rr-bk-fl button.on { color: #fff8e0; border-color: #e4c482; background: #5a4620; }
  .rr-bk-fl .more { margin-left: auto; border: 0; background: none; color: #d9c9a0; text-decoration: underline; padding: 5px 2px; }
  .rr-bk-list { flex: 1 1 0; min-height: 110px; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; border: 1px solid #6b5d3a; border-radius: 14px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(0, 0, 0, 0.25)), #1b2822; padding: 0 12px 4px; }
  .rr-bk-day { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; letter-spacing: 1.6px; text-transform: uppercase; color: #b0904a; padding: 8px 0 2px; }
  .rr-bk-row { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid #2a352e; }
  .rr-bk-day + .rr-bk-row { border-top: 0; }
  .rr-bk-ic { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; flex: 0 0 auto; font-size: 15px; font-weight: 700; font-family: Arial, Helvetica, sans-serif; }
  .rr-bk-ic.in { background: #1d3a28; color: #8fd9a0; border: 1px solid #3f7a55; }
  .rr-bk-ic.out { background: #3a201d; color: #d98f86; border: 1px solid #7a3d36; }
  .rr-bk-w { flex: 1; min-width: 0; font-size: 14.5px; overflow-wrap: anywhere; }
  .rr-bk-w small { display: block; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #a9a08a; margin-top: 1px; }
  .rr-bk-a { flex: 0 0 auto; font-size: 15px; }
`;

export default function BankApp({
  money,
  bank,
  onMoney,
  onBank,
  onBack
}: {
  money: number;
  bank: number;
  onMoney: (n: number) => void;
  onBank: (n: number) => void;
  onBack: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);
  const [hist, setHist] = useState<History | null>(null);
  const [showAll, setShowAll] = useState(false);
    const [mode, setMode] = useState<Mode>("deposit");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [amountText, setAmountText] = useState("");
  const [to, setTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [reference, setReference] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [perksOpen, setPerksOpen] = useState(false);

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
      setFitH(Math.max(260, Math.floor(barTop - top - 4)));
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

  // /localbank?send=Name opens Transfer with that player filled in.
  useEffect(() => {
    const who = new URLSearchParams(window.location.search).get("send");
    if (who) {
      setMode("transfer");
      setTo(who.slice(0, 40));
    }
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const load = useCallback(async (all: boolean) => {
    try {
      const res = await fetch(`/api/bank/transfer${all ? "?all=1" : ""}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setHist(d);
        if (typeof d.bank === "number") onBank(d.bank);
      }
    } catch {
      // keep what we have
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load(showAll);
  }, [load, showAll]);

  function pick(m: Mode) {
    setMode(m);
    setError("");
    setMessage("");
  }

  async function deposit(action: "deposit" | "withdraw") {
    const amount = Number(amountText);
    if (!Number.isSafeInteger(amount) || amount < 1) {
      setError("Enter a whole number amount.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/game/bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, amount })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "Bank transaction failed."));
      } else {
        onMoney(d.money);
        onBank(d.bank);
        load(showAll);
        setAmountText("");
        setMessage(action === "deposit" ? `Deposited ${gbp(amount)}.` : `Withdrew ${gbp(amount)}.`);
      }
    } catch {
      setError("Unable to reach the bank.");
    }
    setBusy(false);
  }

  async function send() {
    const amount = Number(sendAmount);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/bank/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: to.trim(), amount, reference })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "That could not be completed."));
      } else {
        onMoney(d.money);
        onBank(d.bank);
        setMessage(String(d.message ?? "Sent."));
        setTo("");
        setSendAmount("");
        setReference("");
        if (showAll) load(true);
        else setHist(d);
        load(showAll);
      }
    } catch {
      setError("Unable to reach the bank.");
    }
    setBusy(false);
  }

  const fee = hist?.feePercent ?? 10;
  const interest = hist?.interestPercent ?? 3;
  const isTransfer = mode === "transfer";
  const amt = isTransfer ? sendAmount : amountText;
  const setAmt = isTransfer ? setSendAmount : setAmountText;
  const amtNum = Number(amt) || 0;
  // Quick buttons work from what that action can use: cash for deposits and transfers, the bank for withdrawals.
  const usable = mode === "withdraw" ? bank : money;
  const canGo = !busy && amt !== "" && (!isTransfer || to.trim() !== "");
  const receives = Number.isSafeInteger(amtNum) && amtNum > 0 ? amtNum - Math.floor((amtNum * fee) / 100) : 0;
  const bankAfter = mode === "deposit" ? bank + amtNum : mode === "withdraw" ? Math.max(0, bank - amtNum) : bank;
  const add = (n: number) => setAmt(String(Math.min(usable, amtNum + n)));

  // The next interest payment, as a bar that fills over the 24 hours.
  const nextAt = hist?.nextInterestAt ? new Date(hist.nextInterestAt).getTime() : null;
  const remaining = nextAt !== null ? Math.max(0, nextAt - now) : DAY_MS;
  const progress = nextAt !== null ? Math.min(100, Math.max(0, (1 - remaining / DAY_MS) * 100)) : 0;

  // Sent and received together, newest first.
  const ledger = [
    ...(hist?.sent ?? []).map((r) => ({ ...r, dir: "out" as const })),
    ...(hist?.received ?? []).map((r) => ({ ...r, dir: "in" as const }))
  ]
    .filter((r) => filter === "all" || r.dir === filter)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, showAll ? undefined : 10);

  const tabs: { id: Mode; label: string }[] = [
    { id: "deposit", label: "Deposit" },
    { id: "withdraw", label: "Withdraw" },
    { id: "transfer", label: "Transfer" },
    { id: "statement", label: "Statement" }
  ];

  // Bank membership: the tier you are a member of, when its perks come on, and the countdowns.
  const tier = hist?.member?.tier ?? 0;
  const covers = Math.max(hist?.member?.covers ?? 0, 0);
  const warnAt = hist?.member?.warnUntil ? new Date(hist.member.warnUntil).getTime() : null;
  const onAt = hist?.member?.activeAt ? new Date(hist.member.activeAt).getTime() : null;
  const reach = Math.max(tier, covers);
  const nextTier = reach < MEMBER_TIERS.length ? MEMBER_TIERS[reach] : null;
  const look = tier > 0 ? TIER_LOOK[tier - 1] : { cls: "c1", icon: "coins" };
  const who = hist?.name ? `${hist.name} · ` : "";
  let cardSub = `${who}Keep ${short(MEMBER_TIERS[0].min)} in the bank for Bronze`;
  const tint = tier > 0 ? ["#d9b08c", "#cfd4d9", "#cdbb85", "#c3d2e6", "#bfe6fa"][tier - 1] : "#cdbb85";
  let subColor = tint;
  if (tier > 0 && warnAt !== null) {
  cardSub = `${who}Perks off · put it back in ${left(Math.max(0, warnAt - now))} to keep ${MEMBER_TIERS[tier - 1].name}`;
    subColor = "#f09a8c";
  } else if (tier > 0 && onAt !== null && onAt > now) {
    cardSub = `${who}${MEMBER_TIERS[tier - 1].name} perks on in ${left(onAt - now)}`;
  } else if (tier > 0) {
    cardSub = `${who}Perks active`;
  }
  const barPct = nextTier ? Math.min(100, Math.max(0, (bank / nextTier.min) * 100)) : 100;

  let lastDay = "";

  return (
    <div ref={rootRef} className="rr-bk" style={{ height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" }}>
      <style>{CSS}</style>
      <div className="rr-bk-hd">
        <button type="button" onClick={perksOpen ? () => setPerksOpen(false) : onBack}>{perksOpen ? "‹ Bank" : "‹ Home"}</button>
        <span className="t">{perksOpen ? "Bank Perks" : "Local Bank"}</span>
      </div>

      {perksOpen ? (
        <div className="rr-bk-scroll">
          <div className="rr-bk-hint" style={{ fontSize: 12, color: "#a9a08a" }}>Perks that help you in the game. Keep the money in the bank.</div>
          {MEMBER_TIERS.map((t, i) => {
                      const lk = TIER_LOOK[i];
            const me = tier === i + 1;
            return (
              <div key={t.name} className={`rr-bk-lv${me ? " me" : ""}`}>
                <div className={`rr-bk-crest ${lk.cls}`}><Ic n={lk.icon} size={15} /></div>
                <div style={{ minWidth: 0 }}>
                  <h4>
                    {t.name}
                    {me && <span style={{ font: "700 10px Arial", color: "#8fe3a1", letterSpacing: 1 }}> · YOU</span>}
                  </h4>
                  <small>{t.perks}</small>
                </div>
                <div className="req">{short(t.min)}</div>
              </div>
            );
          })}
          <div className="rr-bk-hint" style={{ fontSize: 11.5, padding: "4px 6px" }}>
           Tiers use the money in the bank, not cash. You become a member the moment you deposit, and the perks switch on 24 hours later. If the money drops below your tier, the perks stop straight away. You have 24 hours to put it back and they come straight back, or you fall to the tier your bank covers.
          </div>
        </div>
      ) : (
      <div className="rr-bk-scroll">
        {/* ---------- MEMBERSHIP CARD ---------- */}
        <div className={`rr-bk-gold${tier > 0 && tier !== 3 ? ` t${tier}` : ""}`}>
          <div className="rr-bk-tr">
            <div className={`rr-bk-crest ${look.cls}`}><Ic n={look.icon} size={19} /></div>
            <div style={{ minWidth: 0 }}>
              <div className="rr-bk-tn">{tier > 0 ? `${MEMBER_TIERS[tier - 1].name} Member` : "Standard"}</div>
              <div className="rr-bk-ts" style={{ color: subColor }}>{cardSub}</div>
            </div>
            <button type="button" className="rr-bk-pk" onClick={() => setPerksOpen(true)}><Ic n="gift" size={12} />Perks</button>
          </div>
          <div className="rr-bk-worth"><div className="rr-bk-lab" style={{ textAlign: "center", color: tint, marginBottom: 2 }}>In the bank</div>{gbp(bank)}</div>
          <div className="rr-bk-pg">
            <div className="l">
              <span>{nextTier ? `${short(Math.max(0, nextTier.min - bank))} more to ${nextTier.name}` : "Top tier"}</span>
              <span>{nextTier ? `${short(bank)} / ${short(nextTier.min)}` : short(bank)}</span>
            </div>
            <div className="rr-bk-pgb"><i style={{ width: `${barPct}%` }} /></div>
          </div>
        </div>

        {/* ---------- INTEREST ---------- */}
        <div className="rr-bk-card">
          <div className="rr-bk-int">
            <div style={{ minWidth: 0 }}>
              <div className="rr-bk-lab">Bank interest · {interest}% a day</div>
              <div style={{ fontSize: 17, color: nextAt !== null ? "#8fe3a1" : "#f7efdb", marginTop: 2 }}>
                {nextAt !== null ? `+${gbp(hist?.nextInterest ?? 0)}` : "Not earning yet"}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="rr-bk-lab">{nextAt !== null ? "Next payment" : "Transfer fee"}</div>
              <div style={{ fontSize: 16, color: "#f0d27a", marginTop: 1 }}>{nextAt !== null ? left(remaining) : `${fee}%`}</div>
            </div>
          </div>
          <div className="rr-bk-pb"><i style={{ width: `${progress}%` }} /></div>
        </div>

        <div className="rr-bk-seg">
          {tabs.map((t) => (
            <button key={t.id} type="button" className={mode === t.id ? "on" : ""} onClick={() => pick(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ---------- DEPOSIT, WITHDRAW AND TRANSFER ---------- */}
        {mode !== "statement" && (
          <>
            <div className="rr-bk-panel">
              {isTransfer && (
                <>
                  <div className="rr-bk-lab">Send to</div>
                  <div className="rr-bk-fld">
                    <input
                      aria-label="Send to"
                      placeholder="Player name"
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </div>
                </>
              )}
              <div className="rr-bk-lab">Amount · {mode === "withdraw" ? "from your bank" : `from your cash (${gbp(money)})`}</div>
              <div className="rr-bk-inp">
                <small>£</small>
                <input
                  aria-label={isTransfer ? "Transfer amount" : "Amount"}
                  inputMode="numeric"
                  placeholder="0"
                  value={commas(amt)}
                  onChange={(e) => setAmt(e.target.value.replace(/[^0-9]/g, ""))}
                />
              </div>
              <div className="rr-bk-qs">
                <button type="button" onClick={() => add(100_000)}>+100k</button>
                <button type="button" onClick={() => add(1_000_000)}>+1m</button>
                <button type="button" onClick={() => add(10_000_000)}>+10m</button>
                <button type="button" onClick={() => setAmt(usable > 1 ? String(Math.floor(usable / 2)) : "")}>Half</button>
                <button type="button" onClick={() => setAmt(usable > 0 ? String(usable) : "")}>All</button>
              </div>
              {isTransfer ? (
                <>
                  <div className="rr-bk-fee">
                    <span>Fee {fee}%</span>
                    <span>
                      They receive <b style={{ color: "#8fe3a1", fontWeight: 400 }}>{gbp(receives)}</b>
                    </span>
                  </div>
                  <div className="rr-bk-fld">
                    <input
                      aria-label="Reference"
                      placeholder="Reference (optional)"
                      maxLength={60}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <div className="rr-bk-pv">
                  <span>In bank after</span>
                  <b>{gbp(bankAfter)}</b>
                </div>
              )}
              {error && <div className="rr-bk-msg" role="alert" style={{ color: "#f09a8c" }}>{error}</div>}
              {message && <div className="rr-bk-msg" style={{ color: "#8fe3a1" }}>{message}</div>}
              <button
                type="button"
                className="rr-bk-go"
                disabled={!canGo}
                onClick={() => (isTransfer ? send() : deposit(mode as "deposit" | "withdraw"))}
              >
                {mode === "deposit" ? <><Ic n="vault" size={16} /> Deposit</> : mode === "withdraw" ? "Withdraw" : "Send money"}
              </button>
            </div>
            <div className="rr-bk-hint">
              {nextAt !== null
                ? "Any deposit, withdrawal or transfer restarts the 24 hours."
                : `Put money in the bank and it earns ${interest}% every 24 hours.`}
            </div>
          </>
        )}

        {/* ---------- STATEMENT ---------- */}
        {mode === "statement" && (
          <>
            <div className="rr-bk-card" style={{ display: "flex" }}>
              <div style={{ flex: 1 }}>
                <div className="rr-bk-lab">Total sent</div>
                <div style={{ fontSize: 17, color: "#d98f86" }}>{gbp(hist?.totalSent ?? 0)}</div>
              </div>
              <div style={{ flex: 1, textAlign: "right" }}>
                <div className="rr-bk-lab">Total received</div>
                <div style={{ fontSize: 17, color: "#8fd9a0" }}>{gbp(hist?.totalReceived ?? 0)}</div>
              </div>
            </div>
            <div className="rr-bk-fl">
              <button type="button" className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>All</button>
              <button type="button" className={filter === "out" ? "on" : ""} onClick={() => setFilter("out")}>Sent</button>
              <button type="button" className={filter === "in" ? "on" : ""} onClick={() => setFilter("in")}>Received</button>
              <button type="button" className="more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Latest 10" : "View all"}
              </button>
            </div>
            <div className="rr-bk-list">
              {ledger.length === 0 ? (
                <div style={{ padding: 14, textAlign: "center", color: "#c9bfa6", fontSize: 13 }}>Nothing yet.</div>
              ) : (
                ledger.map((r) => {
                  const d = dayLabel(r.at);
                  const head = d !== lastDay;
                  lastDay = d;
                  return (
                    <div key={`${r.dir}-${r.id}`} style={{ display: "contents" }}>
                      {head && <div className="rr-bk-day">{d}</div>}
                      <div className="rr-bk-row">
                        <span className={`rr-bk-ic ${r.dir}`} aria-hidden="true">{r.dir === "out" ? "↑" : "↓"}</span>
                        <div className="rr-bk-w">
                          {r.player ? <span style={{ color: "#9a917b" }}>{r.dir === "out" ? "To " : "From "}</span> : null}
                          {r.who}
                          <small>
                            {clockOf(r.at)}
                            {r.reference ? ` · “${r.reference}”` : ""}
                          </small>
                        </div>
                        <span className="rr-bk-a" style={{ color: r.dir === "out" ? "#d98f86" : "#8fd9a0" }}>
                          {r.dir === "out" ? "−" : "+"}
                          {gbp(r.amount)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
      )}
    </div>
  );
}
