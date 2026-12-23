"use client";

import { useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { GameContext } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";
import { useAppFit } from "@/lib/useAppFit";

// The 7-day login calendar. Two ways to show it:
//  - popup: pops up by itself when a player comes into the game and today's reward hasn't been collected
//    (closing it without collecting keeps it away until tomorrow). Rendered once, in GameShell.
//  - page: the Daily Rewards page (Resources menu), always there.
// Pictures (public/images/daily/): calendar, strongbox (day 7) and stamp (COLLECTED), as .webp or .png.
// Any picture that is missing falls back to a drawn or emoji version, so it never shows a broken image.

type Reward = { kind: string; key: string | null; amount: number; label: string };
type DailyData = {
  next: number;
  collected: boolean;
  broken: boolean;
  run: number;
  best: number;
  total: number;
  resetInMs: number;
  days: { day: number; rewards: Reward[] }[];
};

const GOLD = "#e4c04d";
const DISMISS_KEY = "rr:daily-dismiss";
const ukDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());

function hms(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${String(m).padStart(2, "0")}m ${String(s % 60).padStart(2, "0")}s`;
}

// A picture with a fallback when the file isn't there. A .webp that's missing is tried again as .png, so a
// picture straight out of an image maker works too.
function Pic({ src, fallback, style, className, onOk }: { src: string; fallback: ReactNode; style?: CSSProperties; className?: string; onOk?: () => void }) {
  const tries = src.endsWith(".webp") ? [src, src.replace(/\.webp$/, ".png")] : [src];
  const [n, setN] = useState(0);
  if (n >= tries.length) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img key={tries[n]} src={tries[n]} alt="" draggable={false} onLoad={onOk} onError={() => setN((x) => x + 1)} className={className} style={style} />;
}

// The brass calendar at the top, with today's day of the run written on its blank page.
function CalendarHead({ day }: { day: number }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="dl-cal" style={{ position: "relative", width: 118, height: 118, margin: "0 auto" }}>
      <Pic
        src="/images/daily/calendar.webp"
        onOk={() => setOk(true)}
        style={{ width: 118, height: 118, objectFit: "contain", display: "block" }}
        fallback={<span style={{ display: "block", textAlign: "center", fontSize: 66, lineHeight: "110px" }}>📅</span>}
      />
      {ok && (
        <div key={day} className="dl-page" aria-label={`Day ${day} of 7`}>
          <span className="dl-page-day">DAY</span>
          <span className="dl-page-n">{day}</span>
          <span className="dl-page-of">of 7</span>
        </div>
      )}
    </div>
  );
}

function RewardArt({ r, size }: { r: Reward; size: number }) {
  const emoji = r.kind === "cash" ? "💷" : r.kind === "bullets" ? "🔫" : r.kind === "gold" ? "🪙" : r.key === "coffee" ? "☕" : r.key === "lootbox" ? "📦" : "🎁";
  const src =
    r.kind === "cash"
      ? "/icons/cash-256.webp"
      : r.kind === "bullets"
        ? "/icons/bullets-256.webp"
        : r.kind === "gold"
          ? "/icons/gold-256.webp"
          : `/images/items/supplies/${r.key}.webp`;
  return (
    <Pic
      src={src}
      style={{ width: size, height: size, objectFit: "contain", filter: "drop-shadow(0 3px 4px rgba(0,0,0,0.7))" }}
      fallback={<span style={{ fontSize: size * 0.7, lineHeight: `${size}px`, filter: "drop-shadow(0 3px 4px rgba(0,0,0,0.7))" }}>{emoji}</span>}
    />
  );
}

// The red rubber stamp over a collected day.
function Stamp({ slam }: { slam?: boolean }) {
  return (
    <div className={`dl-stamp${slam ? " dl-slam" : ""}`} aria-hidden="true">
      <Pic
        src="/images/daily/stamp.webp"
        style={{ width: "88%", height: "88%", objectFit: "contain" }}
        fallback={<span className="dl-stamp-text">COLLECTED</span>}
      />
    </div>
  );
}

function DayCard({ d, state, slam, onTap }: { d: { day: number; rewards: Reward[] }; state: "done" | "today" | "next" | "later"; slam: boolean; onTap?: () => void }) {
  const big = d.day === 7;
  const main = d.rewards[0];
  return (
    <button
      type="button"
      onClick={state === "today" ? onTap : undefined}
      aria-label={`Day ${d.day}: ${d.rewards.map((r) => r.label).join(", ")}${state === "done" ? ", collected" : state === "today" ? ", collect now" : ""}`}
      className={`dl-card dl-${state}${big ? " dl-big" : ""}`}
    >
      <div className="dl-dayno">{state === "today" ? "TODAY" : `DAY ${d.day}`}</div>
      {big ? (
        <div className="dl-big-inner">
          <Pic
            src="/images/daily/strongbox.webp"
            className="dl-box"
            style={{ width: 92, height: 92, objectFit: "contain" }}
            fallback={<span style={{ fontSize: 58, lineHeight: "92px" }}>🧰</span>}
          />
          <div style={{ textAlign: "left", minWidth: 0 }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 16, color: GOLD, letterSpacing: 0.5 }}>The Strongbox</div>
            {d.rewards.map((r, i) => (
              <div key={i} style={{ fontSize: 12, fontWeight: 800, color: "#f7efdb", lineHeight: 1.35 }}>
                {r.label}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="dl-art">{main && <RewardArt r={main} size={42} />}</div>
          <div className="dl-label">{main?.label}</div>
        </>
      )}
      {state === "done" && <Stamp slam={slam} />}
      {state === "later" && <div className="dl-lock">🔒</div>}
    </button>
  );
}
// App page only: fills the phone above the tab bar. It is its own component so the fit starts when it appears.
function AppFitWrap({ children }: { children: ReactNode }) {
  const { ref, h } = useAppFit();
  return (
    <div ref={ref} className="dl-appwrap" style={{ height: h ?? undefined }}>
      {children}
    </div>
  );
}

export default function DailyRewards({ mode }: { mode: "popup" | "page" }) {
  const game = useContext(GameContext);
  const isApp = useIsApp();
  const appPage = mode === "page" && isApp;
  const pathname = usePathname() ?? "/";
  const [data, setData] = useState<DailyData | null>(null);
  const [open, setOpen] = useState(mode === "page");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [won, setWon] = useState<{ day: number; rewards: Reward[] } | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const closeTimer = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/daily", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Daily rewards could not be loaded.");
      setData(d);
      setLoadedAt(Date.now());
      return d as DailyData;
    } catch (e) {
      if (mode === "page") setError(e instanceof Error ? e.message : "Daily rewards could not be loaded.");
      return null;
    }
  }, [mode]);

  // Popup: look once when the game opens. Not on the Daily Rewards page itself, and not again today if closed.
  useEffect(() => {
    if (mode === "page") {
      load();
      return;
    }
    if (pathname.startsWith("/dailyrewards")) return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === ukDay();
    } catch {}
    if (dismissed) return;
    const t = window.setTimeout(async () => {
      const d = await load();
      if (d && !d.collected) setOpen(true);
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The countdown to the next reward.
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [open]);

  // While the popup is up, other popups (the Racket Pass advert) wait their turn.
  useEffect(() => {
    if (mode !== "popup") return;
    if (open) document.body.dataset.rrDaily = "open";
    else delete document.body.dataset.rrDaily;
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      delete document.body.dataset.rrDaily;
    };
  }, [open, mode]);

  useEffect(() => () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  }, []);

  function close() {
    if (mode !== "popup") return;
    try {
      localStorage.setItem(DISMISS_KEY, ukDay());
    } catch {}
    setOpen(false);
  }

  async function collect() {
    if (!data || data.collected || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/daily", { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "That didn't work.");
        await load();
        return;
      }
      setWon({ day: d.day, rewards: d.rewards });
      try {
        if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
      } catch {}
      // The top bar catches up with the new cash, gold and bullets straight away.
      game?.mailChanged?.();
      await load();
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open || !data) {
    if (mode === "page" && !data) {
      const msg = <div style={{ maxWidth: 520, margin: "0 auto", padding: 16, textAlign: "center", color: error ? "#f09a8c" : "#b7ad93" }}>{error || "Opening the calendar…"}</div>;
      return appPage ? <AppFitWrap>{msg}</AppFitWrap> : msg;
    }
    return null;
  }

  const left = Math.max(0, data.resetInMs - (now - loadedAt));
  const stateOf = (day: number): "done" | "today" | "next" | "later" => {
    if (day < data.next || (day === data.next && data.collected)) return "done";
    if (day === data.next) return "today";
    return day === data.next + 1 ? "next" : "later";
  };

  const sheet = (
    <div className={`dl-sheet${mode === "page" ? " dl-inpage" : ""}${appPage ? " dl-app" : ""}`} onClick={(e) => e.stopPropagation()}>
      <style>{CSS}</style>
      {mode === "popup" && (
        <button type="button" className="dl-x" aria-label="Close" onClick={close}>
          ✕
        </button>
      )}
      <div className="dl-head">
        <CalendarHead day={data.next} />
        <div className="dl-title">DAILY REWARDS</div>
        <div className="dl-sub">Come back every day. Day 7 opens the Strongbox.</div>
        <div className="dl-chips">
          <span className="dl-chip">
            🔥 {data.run} day{data.run === 1 ? "" : "s"} in a row
          </span>
          <span className="dl-chip">🏆 Best {data.best}</span>
        </div>
        {data.broken && !data.collected && <div className="dl-broken">You missed a day, so the calendar has started again at day 1.</div>}
      </div>

      <div className="dl-grid">
        {data.days.map((d) => (
          <DayCard key={d.day} d={d} state={stateOf(d.day)} slam={Boolean(won && won.day === d.day)} onTap={collect} />
        ))}
      </div>

      {won && (
        <div className="dl-won" role="status">
          <div className="dl-burst" aria-hidden="true">
            {Array.from({ length: 14 }).map((_, i) => (
              <span key={i} style={{ ["--a" as string]: `${(360 / 14) * i}deg`, animationDelay: `${(i % 4) * 40}ms` }} />
            ))}
          </div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 19, color: GOLD }}>{won.day === 7 ? "STRONGBOX CRACKED!" : "COLLECTED!"}</div>
          <div style={{ marginTop: 2, fontSize: 13, fontWeight: 800, color: "#f7efdb" }}>{won.rewards.map((r) => `+${r.label}`).join("  ·  ")}</div>
        </div>
      )}
      {error && <div className="dl-error">{error}</div>}

      {data.collected ? (
        <>
          <div className="dl-next">
            Next reward in <b>{hms(left)}</b>
          </div>
          {mode === "popup" && (
            <button type="button" className="dl-btn" onClick={close}>
              {won ? "Nice one!" : "Carry on"}
            </button>
          )}
        </>
      ) : (
        <button type="button" className="dl-btn dl-go" disabled={busy} onClick={collect}>
          {busy ? "Collecting…" : `Collect day ${data.next}`}
        </button>
      )}
      <div className="dl-foot">Miss a day and the calendar starts again from day 1. Resets at midnight UK time.</div>
    </div>
  );

  if (appPage) return <AppFitWrap>{sheet}</AppFitWrap>;
  if (mode === "page") return <div style={{ maxWidth: 520, margin: "0 auto" }}>{sheet}</div>;
  return (
    <div className="dl-back" role="dialog" aria-modal="true" aria-label="Daily rewards" onClick={close}>
      {sheet}
    </div>
  );
}
const CSS = `
.dl-back{position:fixed;inset:0;z-index:8600;background:rgba(3,5,4,0.86);display:flex;align-items:flex-end;justify-content:center;animation:dlFade 250ms ease both}
@keyframes dlFade{from{opacity:0}to{opacity:1}}
.dl-sheet{position:relative;width:100%;max-width:460px;max-height:94dvh;overflow-y:auto;border-radius:22px 22px 0 0;border:2px solid #c99a32;border-bottom:0;background:radial-gradient(120% 50% at 50% 0%,#4a3a12 0%,#1a150b 45%,#0c100e 100%);box-shadow:0 -10px 40px rgba(0,0,0,0.7),0 0 30px rgba(228,192,77,0.25);padding:14px 14px calc(14px + env(safe-area-inset-bottom));color:#f1e8d3;animation:dlUp 420ms cubic-bezier(.2,1.2,.4,1) both}
.dl-sheet::before{content:"";display:block;width:44px;height:5px;border-radius:3px;background:rgba(247,239,219,0.35);margin:-4px auto 6px}
.dl-inpage{border-radius:18px;border-bottom:2px solid #c99a32;max-height:none;animation:none;padding-bottom:16px}
.dl-inpage::before{display:none}
@keyframes dlUp{from{transform:translateY(100%)}to{transform:none}}
@media (min-width:700px){.dl-back{align-items:center}.dl-sheet{border-radius:22px;border-bottom:2px solid #c99a32}}
.dl-x{position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:50%;border:1px solid #6b5d3a;background:rgba(0,0,0,0.5);color:#d9c48f;font-size:13px;cursor:pointer;z-index:2}
.dl-head{text-align:center}
.dl-cal{filter:drop-shadow(0 0 16px rgba(255,205,90,0.45)) drop-shadow(0 4px 6px rgba(0,0,0,0.8));animation:dlFloat 3.6s ease-in-out infinite}
.dl-page{position:absolute;left:50.5%;top:45%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;line-height:1;color:#3a2608;font-family:Georgia,serif;pointer-events:none;animation:dlFlip 600ms cubic-bezier(.2,1.4,.4,1) both}
.dl-page-day{font-size:8px;font-weight:900;letter-spacing:2px;color:#8a2a1e}
.dl-page-n{font-size:34px;font-weight:700;margin-top:1px;text-shadow:0 1px 0 rgba(255,255,255,0.45)}
.dl-page-of{font-size:7.5px;font-weight:700;letter-spacing:1px;color:#6b5230;margin-top:1px}
@keyframes dlFlip{from{opacity:0;transform:translate(-50%,-80%) rotateX(80deg)}to{opacity:1;transform:translate(-50%,-50%)}}
@keyframes dlFloat{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-5px) rotate(2deg)}}
.dl-title{margin-top:2px;font-family:Georgia,serif;font-size:28px;font-weight:700;letter-spacing:1px;background:linear-gradient(100deg,#a8822f 0%,#ffe9a0 22%,#e4c04d 40%,#fff6d0 50%,#e4c04d 60%,#a8822f 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #000);animation:dlSheen 4s linear infinite}
@keyframes dlSheen{0%{background-position:120% 0}100%{background-position:-120% 0}}
.dl-sub{font-size:12px;color:#cfc6ad}
.dl-chips{display:flex;justify-content:center;gap:8px;margin-top:8px}
.dl-chip{font-size:11px;font-weight:800;padding:3px 10px;border-radius:999px;background:rgba(0,0,0,0.45);border:1px solid #6b5d3a;color:#ffdd7a}
.dl-broken{margin-top:8px;font-size:11px;color:#f0c79a}
.dl-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}
.dl-card{position:relative;overflow:hidden;min-height:108px;padding:6px 4px 8px;border-radius:14px;border:2px solid #3f4a42;background:linear-gradient(180deg,#223029,#111915);color:#f7efdb;font-family:inherit;display:flex;flex-direction:column;align-items:center;justify-content:space-between;cursor:default}
.dl-big{grid-column:1/-1;min-height:112px;border-color:#a8822f;background:radial-gradient(circle at 20% 50%,#4d3b10 0%,#1d1609 70%)}
.dl-big-inner{display:flex;align-items:center;gap:12px;width:100%;padding:0 10px}
.dl-box{filter:drop-shadow(0 0 14px rgba(255,205,90,0.5)) drop-shadow(0 4px 6px rgba(0,0,0,0.8))}
.dl-dayno{align-self:stretch;text-align:center;font-size:9px;font-weight:900;letter-spacing:1.6px;color:#9fb8a8}
.dl-art{flex:1;display:flex;align-items:center;justify-content:center}
.dl-label{font-size:11px;font-weight:800;text-align:center;line-height:1.15}
.dl-today{border-color:#ffe39a;background:radial-gradient(circle at 50% 35%,#5a4614 0%,#221a09 75%);box-shadow:0 0 18px rgba(255,214,100,0.65);cursor:pointer;animation:dlBounce 1.6s ease-in-out infinite}
.dl-today .dl-dayno{color:#2a1d05;background:linear-gradient(180deg,#ffe9a0,#e4c04d);border-radius:6px;padding:1px 0}
.dl-big.dl-today{animation:dlBounce 1.6s ease-in-out infinite,dlGlow 2s ease-in-out infinite}
@keyframes dlBounce{0%,100%{transform:translateY(0)}20%{transform:translateY(-4px)}40%{transform:translateY(0)}}
@keyframes dlGlow{0%,100%{box-shadow:0 0 14px rgba(255,214,100,0.45)}50%{box-shadow:0 0 30px rgba(255,214,100,0.95)}}
.dl-done{opacity:0.78}
.dl-done .dl-art,.dl-done .dl-label,.dl-done .dl-big-inner{filter:grayscale(0.6) brightness(0.7)}
.dl-later{opacity:0.55}
.dl-lock{position:absolute;top:5px;right:6px;font-size:11px}
.dl-stamp{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transform:rotate(-14deg);pointer-events:none}
.dl-stamp-text{font-family:Georgia,serif;font-weight:900;font-size:10.5px;letter-spacing:1px;color:#d0342c;border:2.5px solid #d0342c;border-radius:5px;padding:2px 4px;background:rgba(20,0,0,0.25);text-shadow:0 0 1px #000;opacity:0.92}
.dl-big .dl-stamp-text{font-size:20px}
.dl-slam{animation:dlSlam 420ms cubic-bezier(.3,1.6,.5,1) both}
@keyframes dlSlam{0%{transform:rotate(-14deg) scale(2.6);opacity:0}60%{transform:rotate(-14deg) scale(0.92);opacity:1}100%{transform:rotate(-14deg) scale(1);opacity:1}}
.dl-won{position:relative;margin-top:12px;padding:10px;border-radius:14px;text-align:center;background:radial-gradient(circle,#4a3a12,#17120a);border:1px solid #c99a32;animation:dlPop 480ms cubic-bezier(.2,1.6,.4,1) both;overflow:visible}
@keyframes dlPop{from{opacity:0;transform:scale(0.5)}to{opacity:1;transform:none}}
.dl-burst{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
.dl-burst span{position:absolute;width:9px;height:9px;margin:-4.5px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3c4,#e4c04d 60%,#a8822f);box-shadow:0 0 6px rgba(255,214,100,0.9);animation:dlCoin 900ms ease-out both;transform:rotate(var(--a)) translateY(0);opacity:0}
@keyframes dlCoin{0%{opacity:1;transform:rotate(var(--a)) translateY(0) scale(0.6)}100%{opacity:0;transform:rotate(var(--a)) translateY(-110px) scale(1)}}
.dl-error{margin-top:10px;padding:8px 12px;border-radius:10px;background:#3a1a16;border:1px solid #7a3a30;color:#f5b3a8;text-align:center;font-size:12px}
.dl-next{margin-top:12px;text-align:center;font-size:13px;color:#cfc6ad}
.dl-next b{color:#ffdd7a;font-variant-numeric:tabular-nums}
.dl-btn{display:block;width:100%;margin-top:12px;padding:13px 14px;border-radius:14px;border:2px solid #6b5d3a;background:#2a2a24;color:#f1e8d3;font-family:inherit;font-size:16px;font-weight:900;cursor:pointer}
.dl-go{border-color:#ffe39a;background:linear-gradient(180deg,#f5d57a,#c99a32 60%,#a8822f);color:#2a1d05;box-shadow:0 4px 18px rgba(228,192,77,0.5),inset 0 1px 0 rgba(255,255,255,0.5);animation:dlGlow 1.8s ease-in-out infinite}
.dl-go:disabled{opacity:0.7}
.dl-foot{margin-top:10px;text-align:center;font-size:10.5px;color:#8f8873}
.dl-appwrap{max-width:520px;margin:0 auto;overflow:hidden}
.dl-app{height:100%;box-sizing:border-box;display:flex;flex-direction:column;padding:8px 10px;overflow:hidden}
.dl-app .dl-cal{zoom:0.55}
.dl-app .dl-title{font-size:22px;margin-top:0}
.dl-app .dl-sub{font-size:11px}
.dl-app .dl-chips{margin-top:4px}
.dl-app .dl-chip{font-size:10.5px;padding:2px 9px}
.dl-app .dl-grid{flex:1;min-height:0;grid-template-rows:1fr 1fr 1.1fr;gap:6px;margin-top:8px}
.dl-app .dl-card,.dl-app .dl-big{min-height:0;padding:4px 4px 5px}
.dl-app .dl-box{width:68px!important;height:68px!important}
.dl-app .dl-art img{width:34px!important;height:34px!important}
.dl-app .dl-btn{flex:none;margin-top:8px;padding:11px 14px}
.dl-app .dl-next{flex:none;margin-top:8px}
.dl-app .dl-won{flex:none;margin-top:6px;padding:6px}
.dl-app .dl-foot{display:none}
@media (prefers-reduced-motion: reduce){.dl-back,.dl-sheet,.dl-cal,.dl-page,.dl-title,.dl-today,.dl-big.dl-today,.dl-slam,.dl-won,.dl-burst span,.dl-go{animation:none!important}}
`;
