"use client";

import { useCallback, useEffect, useState } from "react";
import { useGame } from "@/components/GameContext";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Hospital: a health ring, what it costs, one big Heal button.
// HospitalSection.tsx is the website version. /api/hospital is unchanged.

type Data = { health: number; money: number; costPerPoint: number; cost: number };

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const CSS = `
  .rr-hp { position: relative; display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; font-family: Georgia, "Times New Roman", serif; color: #f1e8d3; transition: opacity 0.15s ease-out; }
  .rr-hp-hd { position: relative; display: flex; align-items: center; justify-content: center; padding: 7px 12px 8px; margin-bottom: 8px; border: 1px solid #b0904a; border-radius: 14px; background: linear-gradient(180deg, #34291a, #14110a); box-shadow: 0 0 12px rgba(176, 144, 74, 0.25); flex: 0 0 auto; min-height: 34px; box-sizing: border-box; }
  .rr-hp-hd::after { content: ""; position: absolute; left: 16px; right: 16px; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, #d9b95f 20%, #f3e0a0 50%, #d9b95f 80%, transparent); }
  .rr-hp-hd .t { font-size: 16px; letter-spacing: 5px; color: #f3e6bd; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
  .rr-hp-hd .b { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); background: none; border: 0; padding: 4px 2px; font-family: inherit; font-size: 14px; color: #e4c482; cursor: pointer; }
  .rr-hp-hero { position: relative; flex: 0 0 auto; border: 2px solid #b0904a; border-radius: 22px; overflow: hidden; box-shadow: 0 0 22px rgba(176, 144, 74, 0.3); background: #0a0d0a; }
  .rr-hp-pic { height: 112px; background: #111612 center / cover no-repeat; position: relative; }
  .rr-hp-pic::after { content: ""; position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 40%, transparent 30%, rgba(0, 0, 0, 0.55)), linear-gradient(180deg, rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.25) 55%, #0a0d0a); }
  .rr-hp-pl { position: absolute; left: 10px; top: 10px; z-index: 4; font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 10px; letter-spacing: 0.9px; padding: 4px 10px; border-radius: 99px; background: rgba(0, 0, 0, 0.7); border: 1px solid; display: flex; align-items: center; gap: 5px; }
  .rr-hp-pl i { width: 7px; height: 7px; border-radius: 50%; }
  .rr-hp-ttl { position: absolute; left: 16px; top: 80px; z-index: 3; font-size: 22px; letter-spacing: 2.5px; color: #f8e7a6; text-shadow: 0 2px 6px #000; }
  .rr-hp-bd { padding: 8px 14px 12px; }
  .rr-hp-ring { position: relative; width: 140px; height: 140px; margin: 0 auto; }
  .rr-hp-ring .t { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .rr-hp-ring small { font-family: Arial, Helvetica, sans-serif; font-weight: 700; font-size: 9px; letter-spacing: 2.4px; color: #cdbb85; }
  .rr-hp-ring b { font-weight: 400; font-size: 46px; line-height: 1; color: #fff3c9; text-shadow: 0 2px 6px #000; }
  .rr-hp-ring em { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #a9a08a; font-style: normal; }
  .rr-hp-ecg { display: block; margin: 2px auto 0; }
  .rr-hp-sub { margin-top: 4px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #cdbb85; }
  .rr-hp-sub b { font-weight: 400; color: #fff3c9; }
  .rr-hp-stat { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-top: 9px; flex: 0 0 auto; }
  .rr-hp-stat div { border: 1px solid #4a4128; border-radius: 14px; background: linear-gradient(180deg, #1d2620, #121813); text-align: center; padding: 8px 2px 7px; }
  .rr-hp-stat b { display: block; font-weight: 400; font-size: 21px; color: #fff3c9; }
  .rr-hp-stat span { font-family: Arial, Helvetica, sans-serif; font-size: 9px; letter-spacing: 1.2px; color: #a9a08a; }
  .rr-hp-heal { flex: 0 0 auto; width: 100%; display: flex; align-items: center; justify-content: center; gap: 9px; height: 46px; border-radius: 99px; margin-top: 10px; border: 1px solid #9be39f; background: linear-gradient(180deg, #3f9a55, #1d4a2a); color: #f2fff2; font-family: Georgia, serif; font-size: 14.5px; letter-spacing: 1.5px; text-transform: uppercase; box-shadow: 0 3px 10px rgba(0, 0, 0, 0.55), 0 0 16px rgba(111, 207, 111, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.3); cursor: pointer; }
  .rr-hp-heal:disabled { opacity: 0.55; cursor: default; }
  .rr-hp-heal.off { border-color: #4a4128; background: #1a1812; color: #8a826a; box-shadow: none; font-family: Arial, Helvetica, sans-serif; font-size: 13px; letter-spacing: 0.5px; text-transform: none; }
  .rr-hp-note { flex: 0 0 auto; margin-top: 9px; border: 1px solid #3f7a55; border-radius: 14px; background: linear-gradient(180deg, rgba(111, 207, 111, 0.12), rgba(111, 207, 111, 0.03)); padding: 8px 12px; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.4; color: #dfe9cf; text-align: center; }
  .rr-hp-note b { color: #fff3c9; }
  .rr-hp.cp .rr-hp-pic { height: 78px; }
  .rr-hp.cp .rr-hp-ttl { top: 48px; font-size: 20px; }
  .rr-hp.cp .rr-hp-ring { width: 104px; height: 104px; }
  .rr-hp.cp .rr-hp-ring svg { width: 104px; height: 104px; }
  .rr-hp.cp .rr-hp-ring b { font-size: 34px; }
  .rr-hp.cp .rr-hp-ecg, .rr-hp.cp .rr-hp-note { display: none; }
  .rr-hp.cp .rr-hp-stat div { padding: 5px 2px 4px; }
  .rr-hp.cp .rr-hp-heal { height: 40px; margin-top: 8px; }
  .rr-hp-toast { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); z-index: 22; max-width: 86%; padding: 8px 16px; border-radius: 14px; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.35; color: #fff; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.65); pointer-events: none; transition: opacity 0.7s ease; }
`;
export default function HospitalApp({ onCash }: { onCash?: (money: number) => void }) {
  const { go } = useGame();
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; good: boolean } | null>(null);
  const [toastOn, setToastOn] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/hospital", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(d.error ?? "The hospital could not be reached."));
        return;
      }
      setError("");
      setData(d);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, []);

  // You heal slowly by yourself, so look again every half a minute.
  useEffect(() => {
    load();
    const t = window.setInterval(load, 30000);
    return () => window.clearInterval(t);
  }, [load]);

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

  async function heal() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/hospital", { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ text: String(d.error ?? "That could not be completed."), good: false });
      } else {
        setData(d);
        setToast({ text: String(d.message ?? "You are healed."), good: true });
        if (typeof d.money === "number") onCash?.(d.money);
      }
    } catch {
      setToast({ text: "Unable to connect. Please try again.", good: false });
    }
    setBusy(false);
  }

  const compact = (h ?? 700) < 580;
  const health = data ? Math.max(0, Math.min(100, data.health)) : 0;
  const missing = 100 - health;
  const full = health >= 100;
  const tone = health >= 70 ? "#6fcf6f" : health >= 40 ? "#e8b84a" : "#e25a48";
  const tag = full ? { text: "HEALTHY", color: "#8fe3a1", border: "#3f8f4e" } : health >= 40 ? { text: "HURT", color: "#f0d08a", border: "#b0904a" } : { text: "BADLY INJURED", color: "#f0a69a", border: "#c4503f" };
  const minsLeft = missing * 3;
  const eta = minsLeft >= 60 ? `${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m` : `${minsLeft}m`;
  const circ = 2 * Math.PI * 62;
  const afford = data ? data.money >= data.cost : false;

  return (
    <div ref={ref} className={`rr-hp${compact ? " cp" : ""}`} style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="rr-hp-hd">
        <button type="button" className="b" onClick={() => go("Home")}>‹ Home</button>
        <span className="t">Hospital</span>
      </div>

      {!data ? (
        <div className="rr-hp-note">{error || "Loading…"}</div>
      ) : (
        <>
          <div className="rr-hp-hero">
            <div className="rr-hp-pic" style={{ backgroundImage: "url(/images/banners/hospital.webp)" }} />
            <div className="rr-hp-pl" style={{ color: tag.color, borderColor: tag.border }}>
              <i style={{ background: tone, boxShadow: `0 0 8px ${tone}` }} />
              {tag.text}
            </div>
            <div className="rr-hp-ttl">Hospital</div>
            <div className="rr-hp-bd">
              <div className="rr-hp-ring">
                <svg width="140" height="140" viewBox="0 0 140 140">
                  <circle cx="70" cy="70" r="62" fill="rgba(8,10,8,0.8)" stroke="#2a2417" strokeWidth="10" />
                  <circle
                    cx="70"
                    cy="70"
                    r="62"
                    fill="none"
                    stroke={tone}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={circ * (1 - health / 100)}
                    transform="rotate(-90 70 70)"
                    style={{ filter: `drop-shadow(0 0 6px ${tone}99)` }}
                  />
                </svg>
                <div className="t">
                  <small>HEALTH</small>
                  <b>{health}</b>
                  <em>of 100</em>
                </div>
              </div>
              <svg className="rr-hp-ecg" width="300" height="26" viewBox="0 0 300 26" aria-hidden="true">
                <path d="M0 14h86l8-10 8 20 8-26 8 22 6-6h176" fill="none" stroke={tone} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="rr-hp-sub">
                {full ? (
                  <>You are in <b>perfect health</b>.</>
                ) : (
                  <>Heals by itself: 1 point every 3 minutes. Full in <b>{eta}</b></>
                )}
              </div>
            </div>
          </div>

          {!full && (
            <>
              <div className="rr-hp-stat">
                <div><b>{missing}</b><span>MISSING</span></div>
                <div><b>{gbp(data.costPerPoint)}</b><span>PER POINT</span></div>
                <div><b style={{ color: "#9be39f" }}>{gbp(data.cost)}</b><span>TOTAL</span></div>
              </div>
              {afford ? (
                <button type="button" className="rr-hp-heal" disabled={busy} onClick={heal}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" /></svg>
                  Heal fully for {gbp(data.cost)}
                </button>
              ) : (
                <div className="rr-hp-heal off">Can&apos;t afford {gbp(data.cost)}</div>
              )}
              <div className="rr-hp-note">
                The doctors patch you up <b>straight away</b>. Or wait and heal for free.
              </div>
            </>
          )}
        </>
      )}

      {toast && (
        <div className="rr-hp-toast" role="status" style={{ opacity: toastOn ? 1 : 0, background: toast.good ? "#24472b" : "#682a26", border: `1px solid ${toast.good ? "#3f8f4e" : "#b13f38"}` }}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
