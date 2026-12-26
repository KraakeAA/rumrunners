"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";

// The Safe House page. Outside: the pawnbroker's front on the street, with today's time bank. Tap "Go in" and
// the view walks up to the front door and goes dark; you come out in the hideout upstairs, where the countdown
// runs on the wall clock. Leaving fades back out to the street. The rules are in lib/safehouse.ts.
// Pictures: public/images/racketpass/ (safehouse_front.webp, safehouse_inside.webp, safehouse.webp).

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

const GOLD = "#e4c04d";
const FRONT = "/images/racketpass/safehouse_front.webp";
const INSIDE = "/images/racketpass/safehouse_inside.webp";
// Where things are in the pictures, as a share of their width and height.
const DOOR = { x: 52.8, y: 78 }; // the shop's front door, on the front picture (443 × 500)
const WINDOW = { left: 32.5, top: 17.6, width: 11.3, height: 13.4 }; // the top-floor window of the hideout
const CLOCK = { x: 50.5, y: 21.5, r: 8.9 }; // the blank clock face on the inside picture (800 × 600): centre and radius (% of width)
const WALK_MS = 1100; // walking up to the door
const FADE_MS = 500; // the black between outside and in

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

const box: CSSProperties = {
  marginTop: 12,
  border: "1px solid #4a3f26",
  borderRadius: 12,
  background: "linear-gradient(180deg, #18201b, #0f1512)",
  overflow: "hidden"
};

const goldButton = (on: boolean): CSSProperties => ({
  padding: "11px 30px",
  borderRadius: 999,
  border: `2px solid ${on ? "#ffe39a" : "#6b5d3a"}`,
  background: on ? "linear-gradient(180deg, #f5d57a, #c99a32 60%, #a8822f)" : "#2a2a24",
  color: on ? "#2a1d05" : "#8f8873",
  fontFamily: "inherit",
  fontSize: 15,
  fontWeight: 800,
  cursor: on ? "pointer" : "default",
  boxShadow: on ? "0 4px 14px rgba(228,192,77,0.4)" : "none"
});

// The countdown drawn on the blank clock face: a gold arc for the time left, a sweeping second hand, and the digits.
function ClockFace({ left, total }: { left: number; total: number }) {
  const frac = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const r = 40;
  const len = 2 * Math.PI * r;
  const sec = Math.floor(left / 1000) % 60;
  const angle = (60 - sec) * 6; // counting down, so the hand runs backwards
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
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke="#9a6a14"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${len * frac} ${len}`}
        transform="rotate(-90 50 50)"
        style={{ transition: "stroke-dasharray 900ms linear", filter: "drop-shadow(0 0 2px rgba(255,200,90,0.6))" }}
      />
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

export default function SafeHouse() {
  const [data, setData] = useState<SafeData | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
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
      setError("");
      return d as SafeData;
    } catch (e) {
      setError(e instanceof Error ? e.message : "The safe house could not be reached.");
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

  // Inside, the clock counts down; when it runs out, look again (you've been put out).
  const left = data ? (data.inside ? Math.max(0, data.leftMs - (now - loadedAt)) : data.leftMs) : 0;
  useEffect(() => {
    if (data?.inside && left <= 0 && !phase) load();
  }, [data?.inside, left, load, phase]);

  const wait = (ms: number) => new Promise<void>((res) => timers.current.push(window.setTimeout(res, ms)));

  async function act(action: "enter" | "leave") {
    setBusy(true);
    setError("");
    setNote("");
    // Going in: walk up to the door while the server lets you in. Leaving: straight to black.
    setPhase(action === "enter" ? "walk" : "dark");
    const started = Date.now();
    try {
      const r = await fetch("/api/safehouse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || "That didn't work.");
        setPhase("");
        await load();
        return;
      }
      if (action === "enter") {
                await wait(Math.max(0, WALK_MS - (Date.now() - started)));
        setPhase("dark");
      }
      await Promise.all([load(), wait(FADE_MS)]);
      setNote(d.message || "");
      setPhase("in");
      await wait(FADE_MS);
      setPhase("");
    } catch {
      setError("Unable to connect. Please try again.");
      setPhase("");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return <div style={{ maxWidth: 560, margin: "0 auto", padding: 16, textAlign: "center", color: error ? "#f09a8c" : "#b7ad93" }}>{error || "Knocking on the door…"}</div>;
  }

  const showInside = data.inside;
  const canEnter = !data.inside && !data.block && data.leftMs >= 60_000 && data.money >= data.fee;

  // ---------- Not unlocked yet ----------
  if (!data.owned) {
    return (
      <div style={{ maxWidth: 560, margin: "0 auto", color: "#f1e8d3" }}>
        <style>{CSS}</style>
        <div className="sh-street" style={{ ...box, marginTop: 0, padding: "14px 16px 20px", textAlign: "center", border: "1px solid #7a6330" }}>
          <div style={{ position: "relative", width: "72%", maxWidth: 300, margin: "0 auto" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={FRONT} alt="The Safe House" style={{ display: "block", width: "100%", filter: "brightness(0.55) saturate(0.7)" }} />
            <div style={{ position: "absolute", left: `${DOOR.x}%`, top: `${DOOR.y - 6}%`, transform: "translate(-50%, -50%)", fontSize: 34, filter: "drop-shadow(0 2px 6px #000)" }}>🔒</div>
          </div>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 24, color: GOLD, marginTop: 8, textShadow: "0 0 12px rgba(228,192,77,0.4)" }}>The Safe House</div>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: "#d4cab2", lineHeight: 1.5 }}>
            A locked room above a pawnbroker&apos;s where nobody can find you. Hide there while you sleep: detectives lose your trail and nobody can shoot you.
          </p>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "#cfb27a" }}>It&apos;s the first Gold reward on the Racket Pass, and you keep it through every reset.</p>
          <Link href="/racketpass" style={{ ...goldButton(true), display: "inline-block", marginTop: 14, padding: "9px 22px", textDecoration: "none" }}>
            Open the Racket Pass
          </Link>
        </div>
      </div>
    );
  }
    return (
    <div style={{ maxWidth: 560, margin: "0 auto", color: "#f1e8d3", fontSize: 13 }}>
      <style>{CSS}</style>

      {/* ---------- THE SCENE ---------- */}
      <div
        style={{
          ...box,
          marginTop: 0,
          position: "relative",
          border: `1px solid ${showInside ? "#5a4a26" : "#7a6330"}`,
          background: showInside ? "#0b0906" : undefined
        }}
        className={showInside ? undefined : "sh-street"}
      >
        <div style={{ position: "relative", overflow: "hidden" }}>
          {showInside ? (
            // Inside the hideout: the room fills the frame and the countdown runs on the wall clock.
            <div style={{ position: "relative" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={INSIDE} alt="Inside the safe house" draggable={false} style={{ display: "block", width: "100%" }} />
              <div className="sh-lamp" aria-hidden="true" />
              <ClockFace left={left} total={data.dailyMs} />
              <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "26px 12px 10px", background: "linear-gradient(180deg, transparent, rgba(5,4,2,0.88))", textAlign: "center" }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 19, color: "#ffdd7a", textShadow: "0 2px 4px #000" }}>You&apos;re lying low</div>
                <div style={{ fontSize: 11, color: "#d4cab2" }}>Detectives can&apos;t find you and nobody can shoot you.</div>
              </div>
            </div>
          ) : (
            // Outside on the street.
            <div style={{ padding: "12px 0 4px" }}>
              <div
                className={phase === "walk" ? "sh-walk" : undefined}
                style={{ position: "relative", width: "70%", maxWidth: 320, margin: "0 auto", transformOrigin: `${DOOR.x}% ${DOOR.y}%` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={FRONT} alt="The Safe House" draggable={false} style={{ display: "block", width: "100%" }} />
                {/* The door glows when you can go in. */}
                {canEnter && <div className="sh-door" aria-hidden="true" style={{ left: `${DOOR.x}%`, top: `${DOOR.y}%` }} />}
                {/* A faint light behind the hideout's curtains. */}
                <div
                  className="sh-window"
                  aria-hidden="true"
                  style={{ left: `${WINDOW.left}%`, top: `${WINDOW.top}%`, width: `${WINDOW.width}%`, height: `${WINDOW.height}%` }}
                />
              </div>
              <div style={{ textAlign: "center", padding: "8px 12px 6px" }}>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 22, color: GOLD, textShadow: "0 0 12px rgba(228,192,77,0.35)" }}>The Safe House</div>
                <div style={{ display: "inline-flex", alignItems: "baseline", gap: 8, marginTop: 4, padding: "4px 14px", borderRadius: 999, background: "rgba(0,0,0,0.45)", border: "1px solid #4a3f26" }}>
                  <span style={{ fontSize: 10, letterSpacing: 1.8, color: "#9a937d" }}>TODAY&apos;S BANK</span>
                  <span style={{ fontSize: 18, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "#f7efdb" }}>{clock(left)}</span>
                  <span style={{ fontSize: 11, color: "#9a937d" }}>of 12:00:00</span>
                </div>
              </div>
            </div>
          )}

          {/* The black between outside and in. */}
          <div className={`sh-fade${phase === "dark" ? " on" : phase === "walk" ? " half" : ""}`} aria-hidden="true" />
        </div>

        <div style={{ padding: "10px 12px 16px", textAlign: "center" }}>
          {note && <div style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 10, background: "#16301f", border: "1px solid #2f6b44", color: "#bfeccb" }}>{note}</div>}
          {error && <div role="alert" style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 10, background: "#3a1a16", border: "1px solid #7a3a30", color: "#f5b3a8" }}>{error}</div>}
          {!data.inside && data.block && <div style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 10, background: "#2a1d14", border: "1px solid #7a5a3a", color: "#f0c79a" }}>🚫 {data.block}</div>}

          {showInside ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => act("leave")}
              style={{ ...goldButton(true), border: "2px solid #9fe0b0", background: "linear-gradient(180deg, #3aa36b, #1f6b44)", color: "#fff", boxShadow: "0 4px 14px rgba(58,163,107,0.35)" }}
            >
              Step back outside
            </button>
          ) : (
            <button type="button" disabled={busy || !canEnter} onClick={() => act("enter")} className={canEnter && !busy ? "sh-go" : undefined} style={goldButton(canEnter)}>
              Go in · £{data.fee.toLocaleString("en-GB")}
            </button>
          )}
          {!data.inside && data.money < data.fee && <div style={{ marginTop: 6, fontSize: 11, color: "#f0c79a" }}>You need £{data.fee.toLocaleString("en-GB")} on you.</div>}
          {!data.inside && data.leftMs < 60_000 && <div style={{ marginTop: 6, fontSize: 11, color: "#f0c79a" }}>Today&apos;s 12 hours are used up. The bank refills at midnight.</div>}
          {data.half && <div style={{ marginTop: 6, fontSize: 11, color: "#cfb27a" }}>Half-price entry (Racket Pass tier 10).</div>}
        </div>
      </div>

      <div style={box}>
        <div style={{ padding: "8px 12px", fontFamily: "Georgia, serif", fontSize: 15, background: "linear-gradient(180deg, #2a2414, #17140b)", borderBottom: "1px solid #4a3f26" }}>House rules</div>
        <ul style={{ margin: 0, padding: "8px 12px 10px 28px", lineHeight: 1.6, color: "#d4cab2" }}>
          <li>12 hours a day. The clock only runs while you&apos;re inside, and the bank refills at midnight.</li>
          <li>Inside, detectives can&apos;t find you and nobody can shoot you.</li>
          <li>Do anything in the game (a crime, travel, a trade) and you wake up and leave.</li>
          <li>No hiding while you have a detective out hunting someone, or for 30 minutes after you shoot someone.</li>
          <li>Once you come out, the door stays shut for 30 minutes.</li>
          <li>Bosses, council and enforcers can&apos;t use it while their crew&apos;s layers are up.</li>
          <li>If anyone in your crew was shot in the last 2 hours, the door stays shut.</li>
          <li>Going in costs £2,000 for every rank level{data.half ? " (half for you)" : ""}.</li>
        </ul>
      </div>
    </div>
  );
}

const CSS = `
.sh-street{background:radial-gradient(90% 70% at 50% 85%, #2a2312 0%, #121611 55%, #0a0d0b 100%)!important}
.sh-walk{animation:shWalk ${WALK_MS}ms cubic-bezier(.55,0,.75,.4) forwards}
@keyframes shWalk{0%{transform:scale(1)}100%{transform:scale(4.2);filter:brightness(0.6)}}
.sh-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity ${FADE_MS}ms ease}
.sh-fade.half{opacity:0;transition-delay:${Math.round(WALK_MS * 0.55)}ms;transition-duration:${Math.round(WALK_MS * 0.45)}ms;opacity:1}
.sh-fade.on{opacity:1}
.sh-door{position:absolute;width:20%;height:34%;transform:translate(-50%,-50%);border-radius:40% 40% 6% 6%;background:radial-gradient(ellipse at 50% 55%,rgba(255,205,110,0.45),rgba(255,180,60,0.12) 55%,transparent 72%);mix-blend-mode:screen;pointer-events:none;animation:shDoor 2.2s ease-in-out infinite}
@keyframes shDoor{0%,100%{opacity:0.45}50%{opacity:1}}
.sh-window{position:absolute;border-radius:2px;background:radial-gradient(ellipse at 50% 60%,rgba(255,196,90,0.55),rgba(255,160,50,0.15) 70%,transparent);mix-blend-mode:screen;pointer-events:none;animation:shFlicker 5s ease-in-out infinite}
@keyframes shFlicker{0%,100%{opacity:0.35}40%{opacity:0.55}45%{opacity:0.3}60%{opacity:0.5}}
.sh-lamp{position:absolute;left:30%;top:28%;width:28%;height:40%;background:radial-gradient(ellipse at 50% 40%,rgba(255,200,100,0.28),transparent 65%);mix-blend-mode:screen;pointer-events:none;animation:shFlicker 6s ease-in-out infinite}
.sh-go{animation:shPulse 2s ease-in-out infinite}
@keyframes shPulse{0%,100%{box-shadow:0 4px 14px rgba(228,192,77,0.35)}50%{box-shadow:0 4px 24px rgba(255,214,100,0.75)}}
@media (prefers-reduced-motion: reduce){.sh-walk,.sh-door,.sh-window,.sh-lamp,.sh-go{animation:none!important}}
`;
