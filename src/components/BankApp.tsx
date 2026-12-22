"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { commas } from "@/lib/commas";

// App only. The Local Bank screen: balances, interest, one form for deposit / withdraw / transfer, and a statement.
// Same data and same actions as the website bank (components/BankSection.tsx); this only draws them differently.

type Row = { id: string; at: string; who: string; player: boolean; amount: number; reference: string };
type History = {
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
  .rr-bk-go { height: 42px; border-radius: 99px; border: 1px solid #f0d27a; background: linear-gradient(180deg, #a8893f, #5a4620); color: #fff8e0; font-family: Georgia, serif; font-size: 16px; letter-spacing: 1.5px; text-transform: uppercase; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.25); cursor: pointer; }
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

  let lastDay = "";

  return (
    <div ref={rootRef} className="rr-bk" style={{ height: fitH ?? undefined, opacity: fitH ? 1 : 0, transition: "opacity 0.15s ease-out" }}>
      <style>{CSS}</style>
      <div className="rr-bk-hd">
        <button type="button" onClick={onBack}>‹ Home</button>
        <span className="t">Local Bank</span>
      </div>

      <div className="rr-bk-scroll">
        {/* ---------- BALANCE ---------- */}
        <div className="rr-bk-vault">
          <i className="wm" aria-hidden="true">🏛</i>
          <div className="rr-bk-lab" style={{ textAlign: "center" }}>Total worth</div>
          <div className="rr-bk-n">{gbp(money + bank)}</div>
          <div className="rr-bk-two">
            <div className="rr-bk-t2">
              <div className="rr-bk-lab">💷 On hand</div>
              <div className="v">{gbp(money)}</div>
            </div>
            <div className="rr-bk-t2">
              <div className="rr-bk-lab">🏦 In bank</div>
              <div className="v">{gbp(bank)}</div>
            </div>
          </div>
        </div>

        {/* ---------- INTEREST ---------- */}
        <div className="rr-bk-card">
          <div className="rr-bk-int">
            <div style={{ minWidth: 0 }}>
              <div className="rr-bk-lab">Interest · {interest}% a day</div>
              <div style={{ fontSize: 17, color: nextAt !== null ? "#8fe3a1" : "#f7efdb", marginTop: 2 }}>
                                {nextAt !== null ? `+${gbp(hist?.nextInterest ?? 0)}` : "Not earning yet"}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="rr-bk-lab">{nextAt !== null ? "Paid in" : "Transfer fee"}</div>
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
              <div className="rr-bk-lab">Amount · {mode === "withdraw" ? "from your bank" : "from your cash"}</div>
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
                {mode === "deposit" ? "Deposit" : mode === "withdraw" ? "Withdraw" : "Send money"}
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
    </div>
  );
}
