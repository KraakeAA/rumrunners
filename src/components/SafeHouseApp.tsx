"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Safe House as an app screen: the pawnbroker's front with a GO IN button, then the hideout with the
// countdown on the wall clock. Same server logic as the website page (/api/safehouse); the rules are in lib/safehouse.ts.

type SafeData = {
  owned: boolean;
  inside: boolean;
  leftMs: number;
  dailyMs: number;
  fee: number;
  half: boolean;
  money: number;
  block: string | null;
  until: string | null;
};

const FRONT = "/images/racketpass/safehouse_front.webp";
const INSIDE = "/images/racketpass/safehouse_inside.webp";
// Where things are in the pictures, as a share of their width and height.
const DOOR = { x: 52.8, y: 78 }; // the shop's front door, on the front picture (443 × 500)
const CLOCK = { x: 50.5, y: 21.5, r: 8.9 }; // the blank clock face on the inside picture (800 × 600): centre and radius (% of width)
const WALK_MS = 1100;
const FADE_MS = 500;

const RULES = [
  "12 hours a day. The clock only runs while you're inside, and the bank refills at midnight.",
  "Inside, detectives can't find you and nobody can shoot you.",
  "Do anything in the game (a crime, travel, a trade) and you wake up and leave.",
  "No hiding once a detective has found you, or for 30 minutes after you shoot someone.",
  "If anyone in your crew was shot in the last 2 hours, the door stays shut.",
  "Going in costs £2,000 for every rank level."
];

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const hm = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

const CSS = `
.sha{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.sha button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.sha-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.sha-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.sha-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.sha-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.sha-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.sha-scene{position:relative;flex:1;min-height:0;border:1.5px solid #a08340;border-radius:18px;overflow:hidden;background:radial-gradient(90% 70% at 50% 85%,#2a2312 0%,#121611 55%,#0a0d0b 100%);box-shadow:0 0 18px rgba(176,144,74,.2)}
.sha-scene.in{background:#0b0906}
.sha-front{position:absolute;top:10px;bottom:84px;left:50%;aspect-ratio:443/500;transform:translateX(-50%);transform-origin:${DOOR.x}% ${DOOR.y}%}
.sha-front img{display:block;width:100%;height:100%;user-select:none;pointer-events:none}
.sha-front.walk{animation:shaWalk ${WALK_MS}ms cubic-bezier(.55,0,.75,.4) forwards}
@keyframes shaWalk{0%{transform:translateX(-50%) scale(1)}100%{transform:translateX(-50%) scale(4.2);filter:brightness(.6)}}
.sha-door{position:absolute;width:20%;height:34%;transform:translate(-50%,-50%);border-radius:40% 40% 6% 6%;background:radial-gradient(ellipse at 50% 55%,rgba(255,205,110,.45),rgba(255,180,60,.12) 55%,transparent 75%);mix-blend-mode:screen;pointer-events:none;animation:shaDoor 2.2s ease-in-out infinite}
@keyframes shaDoor{0%,100%{opacity:.45}50%{opacity:1}}
.sha-name{position:absolute;left:0;right:0;bottom:0;padding:30px 12px 12px;text-align:center;background:linear-gradient(180deg,transparent,rgba(9,13,10,.92) 55%)}
.sha-name small{display:block;font-size:11px;letter-spacing:5px;color:#b0904a;text-transform:uppercase}
.sha-name b{display:block;font-weight:400;font-size:22px;color:#e4c04d;text-shadow:0 0 12px rgba(228,192,77,.35)}
.sha-room{position:absolute;top:0;bottom:0;left:50%;aspect-ratio:4/3;transform:translateX(-50%)}
.sha-room img{display:block;width:100%;height:100%;user-select:none;pointer-events:none}
.sha-lamp{position:absolute;left:30%;top:28%;width:28%;height:40%;background:radial-gradient(ellipse at 50% 40%,rgba(255,200,100,.28),transparent 65%);mix-blend-mode:screen;pointer-events:none;animation:shaFlick 4s ease-in-out infinite}
@keyframes shaFlick{0%,100%{opacity:.7}45%{opacity:1}50%{opacity:.6}}
.sha-low{position:absolute;left:0;right:0;bottom:0;padding:44px 12px 12px;text-align:center;background:linear-gradient(180deg,transparent,rgba(5,4,2,.92))}
.sha-low b{display:block;font-weight:400;font-size:19px;color:#ffdd7a;text-shadow:0 2px 4px #000}
.sha-low span{font-size:11px;color:#d4cab2}
.sha-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity ${FADE_MS}ms ease}
.sha-fade.half{transition-delay:${Math.round(WALK_MS * 0.55)}ms;transition-duration:${Math.round(WALK_MS * 0.45)}ms;opacity:1}
.sha-fade.on{opacity:1}
.sha-st{display:grid;border:1px solid #2c2a1d;border-radius:13px;background:#0e1713;flex:0 0 auto}
.sha-st div{text-align:center;padding:4px 0;border-right:1px solid #2c2a1d}
.sha-st div:last-child{border:0}
.sha-st small{display:block;font-size:11px;color:#8f8873}
.sha-st span{font-size:14px}
.sha-go{display:block;width:100%;flex:0 0 auto;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:4px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;text-align:center;text-decoration:none;box-sizing:border-box}
.sha-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.sha-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.sha-go.green{border-color:#9fe0b0;background:linear-gradient(180deg,#3aa36b,#1f6b44);color:#fff;box-shadow:0 4px 0 #0f3a25}
.sha-hint{flex:0 0 auto;font-size:11px;color:#8f8873;text-align:center;line-height:1.35}
.sha-warn{flex:0 0 auto;padding:6px 9px;border-radius:10px;background:#2a1d14;border:1px solid #7a5a3a;font-size:12px;color:#f0c79a;text-align:center;line-height:1.35}
.sha-dim{position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.62)}
.sha-sheet{position:absolute;left:0;right:0;bottom:0;max-height:82%;z-index:6;display:flex;flex-direction:column;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 16px 14px;box-shadow:0 -10px 30px rgba(0,0,0,.6)}
.sha-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 10px;flex:0 0 auto}
.sha-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.sha-body p{margin:0 0 9px;font-size:13px;line-height:1.5;color:#d4cab2}
.sha-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
@media (prefers-reduced-motion: reduce){.sha-front.walk,.sha-door,.sha-lamp{animation:none!important}}
`;

// The countdown drawn on the blank clock face: a gold arc for the time left, a sweeping second hand, and the digits.
function ClockFace({ left, total }: { left: number; total: number }) {
  const frac = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const r = 40;
  const len = 2 * Math.PI * r;
  const sec = Math.floor(left / 1000) % 60;
  const angle = (60 - sec) * 6;
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      style={{
        position: "absolute",
        left: `${CLOCK.x - CLOCK.r}%`,
        top: `calc(${CLOCK.y}% - ${CLOCK.r * (800 / 600)}%)`,
        width: `${CLOCK.r * 2}%`,
        aspectRatio: "1 / 1",
        overflow: "visible"
      }}
    >
      {[...Array(12)].map((_, i) => (
        <rect key={i} x="49.2" y="9" width="1.6" height={i % 3 === 0 ? 7 : 4} fill="#5a3f12" transform={`rotate(${i * 30} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(90,63,18,0.22)" strokeWidth="6" />
      <circle cx="50" cy="50" r={r} fill="none" stroke="#9a6a14" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${len * frac} ${len}`} transform="rotate(-90 50 50)" style={{ transition: "stroke-dasharray 900ms linear", filter: "drop-shadow(0 0 2px rgba(255,200,90,0.6))" }} />
      <line x1="50" y1="50" x2="50" y2="20" stroke="#7a1f1f" strokeWidth="1.4" strokeLinecap="round" transform={`rotate(${angle} 50 50)`} style={{ transition: "transform 200ms" }} />
      <circle cx="50" cy="50" r="2.6" fill="#3a2608" />
      <text x="50" y="70" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fontWeight="700" fill="#2a1a05" style={{ fontVariantNumeric: "tabular-nums" }}>
        {clock(left)}
      </text>
      <text x="50" y="79" textAnchor="middle" fontFamily="Georgia, serif" fontSize="5.5" letterSpacing="1" fill="#5a3f12">
        LEFT INSIDE
      </text>
    </svg>
  );
}

export default function SafeHouseApp({ onBack, onChanged }: { onBack?: () => void; onChanged?: () => void }) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<SafeData | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(false);
  // "walk": zooming to the front door. "dark": the black between scenes. "in": fading into the room.
  const [phase, setPhase] = useState<"" | "walk" | "dark" | "in">("");
  const timers = useRef<number[]>([]);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/safehouse", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "The safe house could not be reached.");
      setData(d);
      setLoadedAt(Date.now());
      return d as SafeData;
    } catch (e) {
      setToast({ t: e instanceof Error ? e.message : "The safe house could not be reached.", good: false });
      return null;
    }
  }, []);

  useEffect(() => {
    load();
    // Both scene pictures are fetched up front, so the walk inside never waits on a download.
    [FRONT, INSIDE].forEach((src) => {
      const im = new Image();
      im.src = src;
    });
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    const pending = timers.current;
    return () => {
      window.clearInterval(t);
      pending.forEach((x) => window.clearTimeout(x));
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);
    // Inside, the clock counts down; when it runs out, look again (you've been put out).
  const left = data ? (data.inside ? Math.max(0, data.leftMs - (now - loadedAt)) : data.leftMs) : 0;
  useEffect(() => {
    if (data?.inside && left <= 0 && !phase) load();
  }, [data?.inside, left, load, phase]);

  const wait = (ms: number) => new Promise<void>((res) => timers.current.push(window.setTimeout(res, ms)));

  async function act(action: "enter" | "leave") {
    setBusy(true);
    setToast(null);
    setPhase(action === "enter" ? "walk" : "dark");
    const started = Date.now();
    try {
      const r = await fetch("/api/safehouse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setToast({ t: d.error || "That didn't work.", good: false });
        setPhase("");
        await load();
        return;
      }
      if (action === "enter") {
        await wait(Math.max(0, WALK_MS - (Date.now() - started)));
        setPhase("dark");
      }
      await Promise.all([load(), wait(FADE_MS)]);
      if (d.message) setToast({ t: String(d.message), good: true });
      setPhase("in");
      onChanged?.();
      await wait(FADE_MS);
      setPhase("");
    } catch {
      setToast({ t: "Unable to connect. Please try again.", good: false });
      setPhase("");
    } finally {
      setBusy(false);
    }
  }

  const head = (
    <div className="sha-hd">
      {onBack && <button type="button" className="b" onClick={onBack}>‹ Home</button>}
      <span className="t">Safe House</span>
      <button type="button" className="c" aria-label="House rules" onClick={() => setInfo(true)}>i</button>
    </div>
  );

  if (!data) {
    return (
      <div ref={ref} className="sha" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {head}
        <div style={{ padding: 26, textAlign: "center", fontSize: 13, color: "#9a917b" }}>Knocking on the door…</div>
      </div>
    );
  }

  const canEnter = !data.inside && !data.block && data.leftMs >= 60_000 && data.money >= data.fee;
  const fee = `£${data.fee.toLocaleString("en-GB")}`;

  // ---------- Not unlocked yet ----------
  if (!data.owned) {
    return (
      <div ref={ref} className="sha" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {head}
        <div className="sha-scene">
          <div className="sha-front">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={FRONT} alt="The Safe House" style={{ filter: "brightness(0.55) saturate(0.7)" }} />
            <div style={{ position: "absolute", left: `${DOOR.x}%`, top: `${DOOR.y - 6}%`, transform: "translate(-50%, -50%)", fontSize: 34, filter: "drop-shadow(0 2px 6px #000)" }}>🔒</div>
          </div>
          <div className="sha-name">
            <small>Locked</small>
            <b>The Safe House</b>
          </div>
        </div>
        <div className="sha-hint" style={{ fontSize: 12, color: "#d4cab2", lineHeight: 1.45 }}>
          A locked room above a pawnbroker&apos;s where nobody can find you. It&apos;s the first Gold reward on the Racket Pass, and you keep it through every reset.
        </div>
        <Link href="/racketpass" className="sha-go">Open the Racket Pass</Link>
        {info && sheet(setInfo, data.half)}
      </div>
    );
  }

  return (
    <div ref={ref} className="sha" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      {head}

      <div className={`sha-scene${data.inside ? " in" : ""}`}>
        {data.inside ? (
          <>
            <div className="sha-room">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={INSIDE} alt="Inside the safe house" draggable={false} />
              <div className="sha-lamp" aria-hidden="true" />
              <ClockFace left={left} total={data.dailyMs} />
            </div>
            <div className="sha-low">
              <b>You&apos;re lying low</b>
              <span>Detectives can&apos;t find you and nobody can shoot you.</span>
            </div>
          </>
        ) : (
          <>
            <div className={`sha-front${phase === "walk" ? " walk" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={FRONT} alt="The Safe House" draggable={false} />
              {canEnter && <div className="sha-door" aria-hidden="true" style={{ left: `${DOOR.x}%`, top: `${DOOR.y}%` }} />}
            </div>
            <div className="sha-name">
              <small>Above the pawnbroker&apos;s</small>
              <b>The Safe House</b>
            </div>
          </>
        )}
        <div className={`sha-fade${phase === "dark" ? " on" : phase === "walk" ? " half" : ""}`} aria-hidden="true" />
      </div>

      {data.inside ? (
        <>
          <div className="sha-st" style={{ gridTemplateColumns: "1fr" }}>
            <div><small>Left inside</small><span style={{ color: "#7fe08f" }}>{clock(left)}</span></div>
          </div>
          <button type="button" className="sha-go green" disabled={busy} onClick={() => act("leave")}>Step back outside</button>
          <div className="sha-hint">Do anything in the game and you&apos;ll wake up and leave.</div>
        </>
      ) : (
        <>
          <div className="sha-st" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div><small>Entry fee{data.half ? " (half price)" : ""}</small><span style={{ color: "#ffe08a" }}>{fee}</span></div>
            <div><small>Time left today</small><span>{hm(left)}</span></div>
          </div>
          {data.block && <div className="sha-warn">🚫 {data.block}</div>}
          <button type="button" className="sha-go" disabled={busy || !canEnter} onClick={() => act("enter")}>Go in</button>
          <div className="sha-hint">
            {data.money < data.fee
              ? `You need ${fee} on you.`
              : data.leftMs < 60_000
                ? "Today's 12 hours are used up. The bank refills at midnight."
                : "Detectives lose your trail and nobody can shoot you."}
          </div>
        </>
      )}

      {info && sheet(setInfo, data.half)}

      {toast && (
        <div className="sha-toast" style={{ background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.t}
        </div>
      )}
    </div>
  );
}

// The house rules, in a bottom sheet.
function sheet(setInfo: (v: boolean) => void, half: boolean) {
  return (
    <>
      <div className="sha-dim" onClick={() => setInfo(false)} />
      <div className="sha-sheet" role="dialog" aria-label="House rules">
        <div className="sha-grab" />
        <div style={{ fontSize: 18, color: "#f3e6bd", marginBottom: 8, letterSpacing: 2 }}>House rules</div>
        <div className="sha-body">
          {RULES.map((t, i) => (
            <p key={i}>{i === RULES.length - 1 && half ? `${t} Half price for you (Racket Pass tier 10).` : t}</p>
          ))}
        </div>
        <button type="button" className="sha-go" style={{ marginTop: 8 }} onClick={() => setInfo(false)}>Close</button>
      </div>
    </>
  );
}
