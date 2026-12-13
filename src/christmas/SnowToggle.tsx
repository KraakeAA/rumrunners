"use client";

import { useEffect, useRef, useState } from "react";
import { christmasOn } from "@/christmas/config";

// Snow over the whole game, with a small button to switch it off and on. The choice is remembered on this phone.
// The snow never catches a tap: touches go straight through it to the game underneath.

type Flake = { x: number; y: number; r: number; speed: number; sway: number; phase: number; alpha: number };

const KEY = "rr-snow";

function newFlake(w: number, h: number, anywhere: boolean): Flake {
  const r = 0.8 + Math.pow(Math.random(), 2.2) * 2.8;
  return {
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -r * 2 - Math.random() * 40,
    r,
    // Bigger flakes are nearer, so they fall faster and look brighter.
    speed: 22 + r * 14 + Math.random() * 12,
    sway: 8 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.45 + (r / 3.6) * 0.5
  };
}

export default function SnowToggle() {
  const [on, setOn] = useState(true);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Read the saved choice. Without one, snow is on, unless the phone asks for less motion.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(KEY);
    } catch {
      // No storage: just use the default.
    }
    if (saved === "1") setOn(true);
    else if (saved === "0") setOn(false);
    else setOn(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    // Snow is part of the Christmas event: no event, no snow and no button.
    setReady(christmasOn());
    // The Ornament Store has a snow switch too.
    const fromStore = (e: Event) => setOn(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener("rr-snow-set", fromStore);
    return () => window.removeEventListener("rr-snow-set", fromStore);
  }, []);

  // Tell anything that shows the snow setting (the store) when it changes, and remember it.
  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(KEY, on ? "1" : "0");
    } catch {
      // Not remembered, that is all.
    }
    window.dispatchEvent(new CustomEvent("rr-snow-changed", { detail: on }));
  }, [on, ready]);

  useEffect(() => {
    if (!ready || !on) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let last = performance.now();
    let wind = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.max(50, Math.min(130, Math.round(w / 5.5)));
      while (flakes.length < want) flakes.push(newFlake(w, h, true));
      if (flakes.length > want) flakes = flakes.slice(0, want);
    };
    resize();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // A slow gust that comes and goes.
      wind = Math.sin(now / 5200) * 14 + Math.sin(now / 1900) * 5;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speed * dt;
        f.x += (wind * (0.4 + f.r / 4) + Math.sin(now / 900 + f.phase) * f.sway * 0.6) * dt;
        if (f.y > h + 6 || f.x < -12 || f.x > w + 12) {
          flakes[i] = newFlake(w, h, false);
          if (f.x < -12) flakes[i].x = w + Math.random() * 10;
          else if (f.x > w + 12) flakes[i].x = -Math.random() * 10;
          continue;
        }
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        if (f.r > 2.4) {
          // The near flakes get a soft halo.
          ctx.globalAlpha = f.alpha * 0.25;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(step);
    };

    const onVisible = () => {
      cancelAnimationFrame(frame);
      if (document.visibilityState === "visible") {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisible);
      ctx.clearRect(0, 0, w, h);
    };
  }, [on, ready]);

  function toggle() {
    setOn((v) => !v);
  }

  return (
    <>
      {ready && on && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 40 }}
        />
      )}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        aria-label={on ? "Turn the snow off" : "Turn the snow on"}
        title={on ? "Snow: on" : "Snow: off"}
        style={{
          position: "fixed",
          left: 8,
          bottom: 56,
          zIndex: 45,
          width: 28,
          height: 28,
          padding: 0,
          borderRadius: "50%",
          border: "1px solid rgba(185,163,106,0.7)",
          background: on ? "rgba(30, 50, 70, 0.78)" : "rgba(0, 0, 0, 0.55)",
          color: on ? "#e8f3ff" : "#8a8470",
          fontSize: 15,
          lineHeight: "26px",
          textAlign: "center",
          cursor: "pointer",
          opacity: 0.85,
          touchAction: "manipulation"
        }}
      >
        ❄
      </button>
    </>
  );
}
