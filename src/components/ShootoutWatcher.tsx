"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ShootoutFx } from "@/lib/shootout-fx";

type Pref = { mode: "run" | "fire"; pct: number };
type Shoot = { role: "defender" | "shooter"; shooterName: string; defenderName: string; city: string; endsAt: number; msLeft: number; totalMs?: number };
type State = { pref: Pref; dead: boolean; demo: { city: string } | null; shootout: Shoot | null };
type Stage = "off" | "play" | "dead" | "reveal";

const CHOICES = [50, 75, 90, 100];
const TOTAL_MS = 120_000;
const DEMO_TOTAL_MS = 45_000;

// The whole screen is taken over. The picture and sound are in lib/shootout-fx.ts.
function Cinema({ s, left, total, children }: { s: Shoot; left: number; total: number; children: ReactNode }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const fx = useRef<ShootoutFx | null>(null);
  const [sound, setSound] = useState(true);
  const [needTap, setNeedTap] = useState(true);

  useEffect(() => {
    const canvas = cv.current;
    if (!canvas) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const f = new ShootoutFx(canvas, { reduced });
    fx.current = f;
    f.start();
    f.unlock().then((ok) => setNeedTap(!ok));
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      f.stop();
      fx.current = null;
      document.body.style.overflow = old;
    };
  }, []);

  useEffect(() => {
    fx.current?.setProgress(1 - Math.max(0, Math.min(1, left / total)));
  }, [left, total]);

  // Safari won't play sound until the first tap.
  const unlock = useCallback(() => {
    fx.current?.unlock().then((ok) => setNeedTap(!ok));
  }, []);

  const secs = Math.ceil(left / 1000);
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <div
      onPointerDown={unlock}
      onTouchStart={unlock}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        overflow: "hidden",
        touchAction: "none",
        userSelect: "none",
        background: "rgba(10,5,4,0.5)",
        backdropFilter: "blur(5px) saturate(0.45) brightness(0.55)",
        WebkitBackdropFilter: "blur(5px) saturate(0.45) brightness(0.55)"
      }}
    >
      <canvas ref={cv} style={{ position: "absolute", left: 0, top: 0, transformOrigin: "50% 50%", willChange: "transform" }} />
      {/* the edges close in: dark, then red */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55) 85%, rgba(0,0,0,0.9) 100%), radial-gradient(ellipse at center, rgba(120,0,6,0) 55%, rgba(120,0,6,${(0.1 + (1 - left / total) * 0.35).toFixed(2)}) 100%)`
        }}
      />
      <div style={{ position: "absolute", top: "max(14px, env(safe-area-inset-top))", left: 0, right: 0, textAlign: "center", pointerEvents: "none" }}>
        <div style={{ fontSize: 11, letterSpacing: 7, color: "#b3322f" }}>SHOOTOUT</div>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 30, color: "#e9e1cd", textShadow: "0 1px 6px #000" }}>{clock}</div>
        <div style={{ fontSize: 10, color: "#9a917a", letterSpacing: 2 }}>{s.city.toUpperCase()}</div>
      </div>
      <button
        onClick={() => {
          const next = !sound;
          setSound(next);
          fx.current?.setSound(next);
          unlock();
        }}
        style={{ position: "absolute", top: "max(14px, env(safe-area-inset-top))", right: 10, fontSize: 10, padding: "3px 7px", background: "rgba(0,0,0,.5)", color: "#9a917a", border: "1px solid #3d4a41", borderRadius: 4 }}
      >
        {sound ? "Sound on" : "Sound off"}
      </button>
      {needTap && sound && (
        <div style={{ position: "absolute", top: "30%", left: 0, right: 0, textAlign: "center", color: "#c9bfa6", fontSize: 11, letterSpacing: 1, pointerEvents: "none" }}>
          TAP THE SCREEN FOR SOUND
        </div>
      )}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, display: "flex", justifyContent: "center", padding: "0 10px max(14px, env(safe-area-inset-bottom))" }}>
        {children}
      </div>
    </div>
  );
}

// Polls for a shootout. While you are in one, the whole screen is taken over: you can't touch anything but your choice.
// Everyone also gets one fake shootout, once, as a test (see demoFor in lib/shootout.ts): gunfire, "you're dead", then the reveal.
export default function ShootoutWatcher() {
  const router = useRouter();
  const [st, setSt] = useState<State | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage>("off");
  const [demoCity, setDemoCity] = useState("");
  const had = useRef(false);
  const demoSeen = useRef(false);

  const apply = useCallback(
    (d: State) => {
      setSt(d);
      if (d.shootout) {
        had.current = true;
        setLeft(d.shootout.msLeft);
      } else if (had.current) {
        // It has just ended: refresh so health, bullets and the inbox are right.
        had.current = false;
        router.refresh();
      } else if (d.demo && !demoSeen.current) {
        // The test run starts once; after that the page keeps its own clock.
        demoSeen.current = true;
        setDemoCity(d.demo.city);
        setLeft(DEMO_TOTAL_MS);
        setStage("play");
      }
    },
    [router]
  );

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/shootout", { cache: "no-store" });
      if (r.ok) apply((await r.json()) as State);
    } catch {
      /* try again next time */
    }
  }, [apply]);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  const running = !!st?.shootout || stage === "play";
  useEffect(() => {
    if (!running) return;
    // Only time spent looking at the screen counts, so a backgrounded phone doesn't run the scene out.
    let last = Date.now();
    const t = setInterval(() => {
      const n = Date.now();
      const d = n - last;
      last = n;
      if (document.visibilityState === "visible") setLeft((x) => Math.max(0, x - Math.min(d, 1000)));
    }, 250);
    return () => clearInterval(t);
  }, [running]);

  // The test run: when the clock runs out you are "dead" for a few seconds, then it is explained.
  useEffect(() => {
    if (stage === "play" && left <= 0) setStage("dead");
  }, [stage, left]);
  useEffect(() => {
    if (stage !== "dead") return;
    fetch("/api/shootout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "demo-done" }) }).catch(() => {});
    const t = setTimeout(() => setStage("reveal"), 3800);
    return () => clearTimeout(t);
  }, [stage]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const r = await fetch("/api/shootout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r.ok) apply((await r.json()) as State);
    } finally {
      setBusy(false);
    }
  }

  const btn = (on: boolean) => ({
    padding: "8px 4px",
    fontSize: 12,
    borderRadius: 4,
    border: `1px solid ${on ? "#d8b45a" : "#3d4a41"}`,
    background: on ? "#3b3317" : "rgba(14,20,17,.9)",
    color: on ? "#f0d98a" : "#c9bfa6",
    flex: 1
  });

  // A real shootout always comes first.
  if (st?.shootout) {
    const so = st.shootout;
    const mine = so.role === "defender";
    return (
      <Cinema s={so} left={left} total={so.totalMs ?? TOTAL_MS}>
        <div style={{ width: "100%", maxWidth: 380, background: "rgba(12,16,14,.88)", border: "1px solid #8a2f2f", borderRadius: 8, padding: 10, color: "#e8dfc8" }}>
          {mine ? (
            <>
              <div style={{ fontSize: 12, marginBottom: 8, color: "#c9bfa6" }}>
                {so.shooterName} is firing on you. Pick now, or your saved choice plays out when the clock runs out. You're locked down until then.
              </div>
              <button disabled={busy} style={{ ...btn(st.pref.mode === "run"), width: "100%", marginBottom: 6 }} onClick={() => post({ action: "set", mode: "run", pct: st.pref.pct })}>
                Run
              </button>
              <div style={{ fontSize: 11, color: "#9a917a", marginBottom: 3 }}>Return fire (your chance to kill him):</div>
              <div style={{ display: "flex", gap: 4 }}>
                {CHOICES.map((c) => (
                  <button key={c} disabled={busy} style={btn(st.pref.mode === "fire" && st.pref.pct === c)} onClick={() => post({ action: "set", mode: "fire", pct: c })}>
                    {c}%
                  </button>
                ))}
              </div>
              <button disabled={busy} style={{ ...btn(false), width: "100%", marginTop: 8, flex: "none" }} onClick={() => post({ action: "resolve" })}>
                Settle it now
              </button>
            </>
          ) : (
            <div style={{ fontSize: 12, color: "#c9bfa6", textAlign: "center" }}>
              You've opened fire on {so.defenderName}. He's choosing whether to run or shoot back. You're locked down until the clock runs out.
            </div>
          )}
        </div>
      </Cinema>
    );
  }

  // The test run.
  if (stage === "play" || stage === "dead") {
    const fake: Shoot = { role: "defender", shooterName: "Unknown gunman", defenderName: "You", city: demoCity, endsAt: 0, msLeft: left };
    return (
      <>
        <Cinema s={fake} left={left} total={DEMO_TOTAL_MS}>
          {stage === "play" && (
                    <div style={{ width: "100%", maxWidth: 380, background: "rgba(12,16,14,.88)", border: "1px solid #8a2f2f", borderRadius: 8, padding: 10, color: "#c9bfa6", fontSize: 12, textAlign: "center" }}>
              Someone is firing on you. Get down and hold on.
            </div>
          )}
        </Cinema>
        {stage === "dead" && (
          <div style={{ position: "fixed", inset: 0, zIndex: 10000, display: "grid", placeItems: "center", background: "rgba(0,0,0,0.35)", pointerEvents: "none" }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 34, letterSpacing: 6, color: "#c0322e", textShadow: "0 0 18px rgba(160,10,10,.7)" }}>YOU'RE DEAD</div>
          </div>
        )}
      </>
    );
  }

  if (stage === "reveal") {
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "grid", placeItems: "center", padding: 20, background: "#0a0707", touchAction: "none" }}>
        <div style={{ maxWidth: 360, textAlign: "center", color: "#c9bfa6" }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 26, letterSpacing: 4, color: "#e9e1cd" }}>THIS WAS A TEST</div>
          <p style={{ fontSize: 13, lineHeight: 1.5, marginTop: 14 }}>
            Nobody fired on you. You're alive, and nothing on your account has changed.
          </p>
          <p style={{ fontSize: 13, lineHeight: 1.5 }}>
            This is a new feature. If a player with no crew is shot at, they and the shooter get two minutes like that: run, fight back, or choose in advance what happens on the Whack page.
          </p>
          <button
            onClick={() => setStage("off")}
            style={{ marginTop: 16, padding: "9px 22px", fontSize: 13, borderRadius: 6, border: "1px solid #b0904a", background: "linear-gradient(180deg, #8a7038, #4d3d1c)", color: "#f7efdb" }}
          >
            Back to the game
          </button>
        </div>
      </div>
    );
  }

  return null;
}
