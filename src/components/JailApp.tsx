"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useGame } from "@/components/GameContext";
import { GoldIcon } from "@/components/CurrencyIcons";
import { GOLD_SHOP } from "@/lib/goldshop";
import { SCRIPT_JAIL_REASON } from "@/lib/scripters";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Jail: a picture card (free, or your sentence), three tabs, and the inmates as cards.
// Jail.tsx is the website version. /api/game/jail and /api/gold are unchanged.

type Inmate = {
  username: string;
  rank: string;
  reason: string;
  security: number;
  remaining: number;
  crewName?: string | null;
  crewColor?: string | null;
};
type SewerInmate = {
  username: string;
  rank: string;
  offence: number;
  remaining: number;
  crewName?: string | null;
  crewColor?: string | null;
};
type Me = { username?: string; remaining: number; reason: string | null; security: number; selfBustUsed: boolean };
type BustStats = {
  wins: number;
  fails: number;
  streak: number;
  best: number;
  worst: number;
  milestones: { number: number; freed: string; date: string }[];
};
type Tab = "cells" | "scripters" | "stats";

const BLUE = "#9fc4e4";
const hms = (secs: number) =>
  [Math.floor(secs / 3600), Math.floor((secs % 3600) / 60), secs % 60].map((n) => String(n).padStart(2, "0")).join(":");

const CSS = `
  .rr-jl { position: relative; display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; transition: opacity 0.15s ease-out; }
  .rr-jl-hd { position: relative; display: flex; align-items: center; justify-content: center; padding: 7px 12px 8px; margin-bottom: 8px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #34291a, #14110a); box-shadow: 0 0 12px rgba(176, 144, 74, 0.25); flex: 0 0 auto; min-height: 34px; box-sizing: border-box; }
  .rr-jl-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-jl-hd .t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-jl-hd .b { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 2px; font-family: inherit; font-size: 14px; color: #e4c482; cursor: pointer; }
  .rr-jl-hd .rf { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 6px; font-size: 17px; color: #e4c482; cursor: pointer; }
  .rr-jl-hero { position: relative; flex: 0 0 auto; border: 2px solid #b0904a; border-radius: 22px; overflow: hidden; box-shadow: 0 0 22px rgba(176, 144, 74, 0.3); background: #0a0d0a; }
  .rr-jl-hero.lk { border-color: #6f93b4; box-shadow: 0 0 24px rgba(159, 196, 228, 0.25); }
  .rr-jl-pic { height: 118px; background: #111612 center / cover no-repeat; position: relative; }
  .rr-jl-hero.lk .rr-jl-pic { height: 96px; }
  .rr-jl-pic::after { content: ""; position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 40%, transparent 30%, rgba(0, 0, 0, 0.55)), linear-gradient(180deg, rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.25) 55%, #0a0d0a); }
  .rr-jl-bars { position: absolute; left: 0; right: 0; top: 0; height: 96px; z-index: 1; background: repeating-linear-gradient(90deg, transparent 0 26px, rgba(8, 10, 14, 0.72) 26px 31px); box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.7); pointer-events: none; }
  .rr-jl-pl { position: absolute; z-index: 4; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 0.9px; padding: 4px 10px; border-radius: 99px; background: rgba(0, 0, 0, 0.7); border: 1px solid; display: flex; align-items: center; gap: 5px; }
  .rr-jl-pl i { width: 7px; height: 7px; border-radius: 50%; }
  .rr-jl-ttl { position: absolute; left: 16px; top: 84px; z-index: 3; font-size: 22px; letter-spacing: 2.5px; color: #f8e7a6; text-shadow: 0 2px 6px #000; }
  .rr-jl-hero.lk .rr-jl-ttl { top: 62px; }
  .rr-jl-bd { padding: 2px 14px 12px; }
  .rr-jl-sub { font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #cdbb85; text-align: center; }
  .rr-jl-sub b { font-weight: 400; color: #fff3c9; }
  .rr-jl-cap { font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 9.5px; letter-spacing: 2px; color: ${BLUE}; text-align: center; margin-top: 2px; }
  .rr-jl-clk { font-size: 44px; color: #fff3c9; letter-spacing: 3px; text-align: center; line-height: 1.05; font-variant-numeric: tabular-nums; text-shadow: 0 0 18px rgba(159, 196, 228, 0.45), 0 2px 4px #000; }
  .rr-jl-go { width: 100%; display: flex; align-items: center; justify-content: center; gap: 7px; height: 38px; border-radius: 99px; border: 1px solid #bcd8ee; background: linear-gradient(180deg, #5c82a6, #26384a); color: #fff8e0; font-family: Georgia, serif; font-size: 13px; letter-spacing: 1.4px; text-transform: uppercase; box-shadow: 0 3px 8px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.3); cursor: pointer; }
  .rr-jl-go:disabled { opacity: 0.55; cursor: default; }
  .rr-jl-go.g { height: 34px; margin-top: 7px; border-color: #d6d6cc; background: linear-gradient(180deg, #a2a29c, #5e5e58); font-size: 12.5px; letter-spacing: 0.4px; text-transform: none; }
  .rr-jl-tabs { display: flex; gap: 6px; margin: 9px 0 7px; flex: 0 0 auto; }
  .rr-jl-tabs button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 5px; padding: 7px 0; border-radius: 99px; border: 1px solid #4a4128; background: #141a16; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #a9a08a; cursor: pointer; }
  .rr-jl-tabs button.on { border-color: #f0d27a; background: linear-gradient(180deg, #3a3016, #1b1608); color: #f0d27a; box-shadow: 0 0 10px rgba(240, 210, 122, 0.2); }
  .rr-jl-tabs em { font-style: normal; font-size: 10px; background: rgba(0, 0, 0, 0.4); border-radius: 99px; padding: 1px 6px; }
  .rr-jl-list { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; display: flex; flex-direction: column; gap: 6px; padding-bottom: 4px; }
  .rr-jl-in { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid #4a4128; border-radius: 16px; background: linear-gradient(180deg, rgba(255, 255, 255, 0.04), rgba(0, 0, 0, 0.25)), #18221c; }
  .rr-jl-in.me { border-color: #5a7fa0; background: linear-gradient(90deg, rgba(159, 196, 228, 0.16), rgba(0, 0, 0, 0.2)), #18221c; }
  .rr-jl-in .a { width: 36px; height: 36px; border-radius: 50%; border: 2px solid; background: #241f12; display: flex; align-items: center; justify-content: center; font-size: 15px; color: #f3e6bd; flex: none; }
  .rr-jl-in .n { flex: 1; min-width: 0; }
  .rr-jl-in .n a { display: block; font-size: 14.5px; color: #f3e6bd; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rr-jl-in .n span { display: block; font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #a89f86; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rr-jl-in .n a .you { display: inline-block; margin: 0 0 0 6px; vertical-align: 2px; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 8.5px; letter-spacing: 1px; color: ${BLUE}; border: 1px solid #5a7fa0; border-radius: 99px; padding: 1px 6px; }
  .rr-jl-in .r { text-align: right; flex: none; }
  .rr-jl-in .tm { display: block; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 11.5px; color: #cfe2f3; font-variant-numeric: tabular-nums; }
  .rr-jl-in .bu { margin-top: 4px; padding: 5px 12px; border-radius: 99px; border: 1px solid #f0d27a; background: linear-gradient(180deg, #a8893f, #5a4620); font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10.5px; letter-spacing: 0.6px; color: #fff8e0; cursor: pointer; text-transform: uppercase; }
  .rr-jl-in .bu:disabled { opacity: 0.55; cursor: default; }
  .rr-jl-hint { flex: 0 0 auto; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 10px; line-height: 1.4; color: #7d7560; padding: 2px 8px 4px; }
  .rr-jl-empty { text-align: center; padding: 18px 10px; font-family: Arial, Helvetica, sans-serif; font-size: 12.5px; color: #b7ad93; }
  .rr-jl-sg { flex: 0 0 auto; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .rr-jl-sg div { border: 1px solid #4a4128; border-radius: 12px; background: linear-gradient(180deg, #1d2620, #121813); text-align: center; padding: 7px 2px 6px; }
  .rr-jl-sg b { display: block; font-weight: 400; font-size: 19px; color: #fff3c9; }
  .rr-jl-sg span { font-family: Arial, Helvetica, sans-serif; font-size: 9px; letter-spacing: 1px; color: #a9a08a; }
  .rr-jl-h { flex: 0 0 auto; margin-top: 4px; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 1.5px; color: #cdbb85; text-align: center; }
  .rr-jl-ms { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 7px 12px; border: 1px solid #4a4128; border-radius: 14px; background: #18221c; font-family: Arial, Helvetica, sans-serif; font-size: 12px; }
  .rr-jl-ms .nn { width: 34px; font-family: Georgia, serif; font-size: 15px; color: #f0d27a; }
  .rr-jl-ms a { flex: 1; color: #f3e6bd; text-decoration: none; }
  .rr-jl-ms span { color: #a89f86; font-size: 11px; }
  .rr-jl.cp .rr-jl-pic { height: 76px; }
  .rr-jl.cp .rr-jl-hero.lk .rr-jl-pic { height: 64px; }
  .rr-jl.cp .rr-jl-bars { height: 64px; }
  .rr-jl.cp .rr-jl-ttl { top: 46px; font-size: 19px; }
  .rr-jl.cp .rr-jl-hero.lk .rr-jl-ttl { top: 36px; }
  .rr-jl.cp .rr-jl-clk { font-size: 34px; }
  .rr-jl.cp .rr-jl-go { height: 34px; }
  .rr-jl.cp .rr-jl-go.g { height: 30px; margin-top: 5px; }
  .rr-jl-toast { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 22; max-width: 86%; padding: 8px 16px; border-radius: 14px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.35; color: #fff; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.65); pointer-events: none; transition: opacity 0.7s ease; }
`;
export default function JailApp({ onChanged, onBrokeOut }: { onChanged: () => void; onBrokeOut?: () => void }) {
  const { go } = useGame();
  const { ref, h } = useAppFit();
  const [me, setMe] = useState<Me | null>(null);
  const [inmates, setInmates] = useState<Inmate[]>([]);
  const [sewer, setSewer] = useState<SewerInmate[]>([]);
  const [stats, setStats] = useState<BustStats | null>(null);
  const [tab, setTab] = useState<Tab>("cells");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; good: boolean } | null>(null);
  const [toastOn, setToastOn] = useState(false);
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/game/jail", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setMe(d.me);
      setStats(d.bustStats ?? null);
      setInmates(d.inmates ?? []);
      setSewer(d.sewer ?? []);
      setTick(0);
      // Tell the top-bar jail icon who is inside right now (seconds left on each sentence).
      window.dispatchEvent(new CustomEvent("rr-jail", { detail: (d.inmates ?? []).map((i: { remaining: number }) => i.remaining) }));
    } catch {
            /* keep what we have */
    }
  }, []);

  useEffect(() => {
    load();
    const poll = window.setInterval(load, 30000);
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(t);
    };
  }, [load]);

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

  useEffect(() => {
    if (!confirmOut) return;
    const t = window.setTimeout(() => setConfirmOut(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmOut]);

  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    await Promise.all([load(), new Promise((resolve) => window.setTimeout(resolve, 600))]);
    onChanged();
    setRefreshing(false);
  }

  async function act(body: object) {
    setBusy(true);
    try {
      const r = await fetch("/api/game/jail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      const text = d.message || d.error || "";
      if (text) setToast({ text, good: Boolean(d.success) });
      // The full-screen popup is kept for milestone busts (1st, 10th, 25th...). Every other bust just shows the banner.
      if (d.success && d.milestone) onBrokeOut?.();
    } catch {
      setToast({ text: "Unable to connect. Please try again.", good: false });
    } finally {
      setBusy(false);
      await load();
      onChanged();
    }
  }

  // Pay gold to walk out. A paid exit asks you to tap twice so it is never spent by accident.
  const outCost = GOLD_SHOP.find((i) => i.key === "jail")?.cost ?? 1;
  async function payOut() {
    if (outCost > 0 && !confirmOut) {
      setConfirmOut(true);
      return;
    }
    setConfirmOut(false);
    setBusy(true);
    try {
      const r = await fetch("/api/gold", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ item: "jail" }) });
      const d = await r.json().catch(() => ({}));
      const text = d.message || d.error || "";
      if (text) setToast({ text, good: r.ok });
    } catch {
      setToast({ text: "Unable to connect. Please try again.", good: false });
    } finally {
      setBusy(false);
      await load();
      onChanged();
    }
  }
    const myLeft = me ? Math.max(0, me.remaining - tick) : 0;
  const locked = myLeft > 0;
  const inSewer = me?.reason === SCRIPT_JAIL_REASON && locked;
  // Anyone still inside, with you always at the top.
  const visible = inmates
    .filter((i) => Math.max(0, i.remaining - tick) > 0)
    .sort((a, b) => Number(b.username === me?.username) - Number(a.username === me?.username));
  const sewerVisible = sewer.filter((i) => Math.max(0, i.remaining - tick) > 0);
  const compact = (h ?? 700) < 640;

  const badge = (name: string, color?: string | null) => (
    <div className="a" style={{ borderColor: color || "#4a4128" }}>{name.charAt(0).toUpperCase()}</div>
  );

  return (
    <div ref={ref} className={`rr-jl${compact ? " cp" : ""}`} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="rr-jl-hd">
        <button type="button" className="b" onClick={() => go("Home")}>‹ Home</button>
        <span className="t">Jail</span>
        <button type="button" className="rf" aria-label="Refresh" onClick={refresh} disabled={refreshing} style={{ opacity: refreshing ? 0.5 : 1 }}>⟳</button>
      </div>

      {/* The picture card: free, or your own sentence. */}
      <div className={`rr-jl-hero${locked ? " lk" : ""}`}>
        <div className="rr-jl-pic" style={{ backgroundImage: "url(/images/banners/jail.webp)" }} />
        {locked && <div className="rr-jl-bars" />}
        {locked ? (
          <div className="rr-jl-pl" style={{ left: 10, top: 10, color: BLUE, borderColor: BLUE }}>
            <i style={{ background: BLUE, boxShadow: `0 0 8px ${BLUE}` }} />
            {inSewer ? "IN THE SEWER" : "LOCKED UP"}
          </div>
        ) : (
          <>
            <div className="rr-jl-pl" style={{ left: 10, top: 10, color: "#8fe3a1", borderColor: "#3f8f4e" }}>
              <i style={{ background: "#6fcf6f", boxShadow: "0 0 8px #6fcf6f" }} />
              YOU ARE FREE
            </div>
            <div className="rr-jl-pl" style={{ right: 10, top: 10, color: "#e8dcb8", borderColor: "#6b5d3a" }}>{visible.length} INSIDE</div>
          </>
        )}
        <div className="rr-jl-ttl">{inSewer ? "The Sewer" : "Pentonville Prison"}</div>
        <div className="rr-jl-bd">
          {locked ? (
            <>
              <div className="rr-jl-cap">TIME LEFT</div>
              <div className="rr-jl-clk">{hms(myLeft)}</div>
              {me?.reason && <div className="rr-jl-sub" style={{ margin: "2px 0 8px" }}>Sentenced for: <b>{me.reason}</b></div>}
              {inSewer ? (
                <div className="rr-jl-sub" style={{ lineHeight: 1.4 }}>Nobody can break out of the Sewer, and gold will not buy a way out.</div>
              ) : (
                <>
                  <button type="button" className="rr-jl-go" disabled={busy || !!me?.selfBustUsed} onClick={() => act({ action: "self" })}>
                                        {me?.selfBustUsed ? "Already tried to break out" : "Try to break out"}
                  </button>
                  <button type="button" className="rr-jl-go g" disabled={busy} onClick={payOut}>
                    {confirmOut ? "Tap again to spend" : "Get out of jail"}
                    <GoldIcon size={13} />
                    {outCost}
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="rr-jl-sub">Pick a name to try and bust them out</div>
          )}
        </div>
      </div>

      <div className="rr-jl-tabs">
        <button type="button" className={tab === "cells" ? "on" : ""} onClick={() => setTab("cells")}>Cells <em>{visible.length}</em></button>
        <button type="button" className={tab === "scripters" ? "on" : ""} onClick={() => setTab("scripters")}>Scripters <em>{sewerVisible.length}</em></button>
        <button type="button" className={tab === "stats" ? "on" : ""} onClick={() => setTab("stats")}>My stats</button>
      </div>

      <div className="rr-jl-list">
        {tab === "cells" && (
          <>
            {visible.length === 0 && <div className="rr-jl-empty">The cells are empty.</div>}
            {visible.map((i) => {
              const mine = i.username === me?.username;
              return (
                <div key={i.username} className={`rr-jl-in${mine ? " me" : ""}`}>
                  {badge(i.username, mine ? BLUE : i.crewColor)}
                  <div className="n">
                    <Link href={`/profile/${encodeURIComponent(i.username)}`}>
                      {i.username}
                      {mine && <span className="you">YOU</span>}
                    </Link>
                    <span>{i.reason}</span>
                  </div>
                  <div className="r">
                    <span className="tm">{hms(Math.max(0, i.remaining - tick))}</span>
                    {!mine && !locked && (
                      <button type="button" className="bu" disabled={busy} onClick={() => act({ action: "bust", username: i.username })}>
                        Bust out
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {locked && visible.length > 1 && <div className="rr-jl-hint">You can&apos;t bust anyone out while you&apos;re locked up.</div>}
          </>
        )}

        {tab === "scripters" && (
          <>
            {sewerVisible.length === 0 && <div className="rr-jl-empty">The Sewer is empty.</div>}
            {sewerVisible.map((i) => (
              <div key={i.username} className="rr-jl-in">
                {badge(i.username, i.crewColor)}
                <div className="n">
                  <Link href={`/profile/${encodeURIComponent(i.username)}`}>{i.username}</Link>
                  <span style={{ color: "#c9a06a" }}>
                    {SCRIPT_JAIL_REASON}
                    {i.offence > 1 ? ` · offence ${i.offence}` : ""}
                  </span>
                </div>
                <div className="r">
                  <span className="tm">{hms(Math.max(0, i.remaining - tick))}</span>
                </div>
              </div>
            ))}
            <div className="rr-jl-hint">
              The game watches for scripts and macros. Nobody can break out of the Sewer or be busted out of it, and gold will not buy a way out. A first offence can be bailed by passing the two human checks. After that, you serve the time.
            </div>
          </>
        )}

        {tab === "stats" && (
          <>
            {!stats && <div className="rr-jl-empty">Loading…</div>}
            {stats &&
              (() => {
                const total = stats.wins + stats.fails;
                const pct = (n: number) => (total > 0 ? ((n / total) * 100).toFixed(1) : "0.0");
                const boxes: [string, string, boolean][] = [
                  ["SUCCESSFUL", `${stats.wins.toLocaleString("en-GB")}`, false],
                  ["FAILED", `${stats.fails.toLocaleString("en-GB")}`, false],
                  ["TOTAL", total.toLocaleString("en-GB"), false],
                  ["STREAK", String(stats.streak), stats.streak < 0],
                  ["BEST STREAK", String(stats.best), false],
                  ["WORST STREAK", String(stats.worst), false]
                ];
                return (
                  <>
                    <div className="rr-jl-sg">
                      {boxes.map(([label, value, bad]) => (
                        <div key={label}>
                          <b style={{ color: bad ? "#f09a8c" : undefined }}>{value}</b>
                          <span>{label}</span>
                        </div>
                      ))}
                    </div>
                    <div className="rr-jl-hint">
                      {stats.wins.toLocaleString("en-GB")} busts worked ({pct(stats.wins)}%), {stats.fails.toLocaleString("en-GB")} failed ({pct(stats.fails)}%).
                    </div>
                    <div className="rr-jl-h">MILESTONE BUSTS</div>
                    {stats.milestones.length === 0 && <div className="rr-jl-empty">No milestone busts yet. Your 1st, 10th, 25th, 50th and 100th are recorded here.</div>}
                    {stats.milestones.map((m) => (
                      <div key={m.number} className="rr-jl-ms">
                        <span className="nn">#{m.number.toLocaleString("en-GB")}</span>
                        <Link href={`/profile/${encodeURIComponent(m.freed)}`}>{m.freed}</Link>
                        <span>{m.date}</span>
                      </div>
                    ))}
                  </>
                );
              })()}
          </>
        )}
      </div>

      {toast && (
        <div className="rr-jl-toast" role="status" style={{ opacity: toastOn ? 1 : 0, background: toast.good ? "#24472b" : "#682a26", border: `1px solid ${toast.good ? "#3f8f4e" : "#b13f38"}` }}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
