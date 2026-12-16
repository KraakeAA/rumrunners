"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { PrizeArt, type LootReveal } from "@/components/LootboxReveal";

// Unwrapping Lawyer's birthday present, on a black screen:
//   1. the wrapped present drops in and bounces,
//   2. it wobbles and hops, faster and faster,
//   3. pop: the lid and bow fly off, confetti bursts out and gold light pours from the open box,
//   4. the prizes fly up out of the box one by one and line up above it (the car last, and biggest).
// Tap anywhere to close once they are all out.
// Pictures: public/images/items/present/ (closed.webp, box.webp, lid.webp), all 600 wide, transparent.

const DIR = "/images/items/present";
const W = 230; // width of the present on screen
const CLOSED_W = Math.round(W * 1.22); // the wrapped picture has the bow in it, so it is drawn a little bigger to match the box
const CLOSED_H = Math.round((CLOSED_W * 609) / 600);
const BOX_H = Math.round((W * 587) / 600);
const LID_H = Math.round((W * 413) / 600);

const DROP_MS = 700;
const WOBBLE_MS = 1100;
const POP_AT = DROP_MS + WOBBLE_MS;
const OUT_AT = POP_AT + 500;
const PRIZE_GAP_MS = 450;
const FLY_MS = 950;

const SLOT = 74; // width of each small prize in the row
const CAR_W = 130; // the car gets more room
const ROW_H = 118;
const GAP = 14;

// Confetti: the same scatter every time, so it never jumps about between renders.
const CONFETTI = Array.from({ length: 28 }, (_, i) => {
  const a = -170 + ((i * 137) % 160); // mostly upwards
  const d = 110 + ((i * 53) % 120);
  const colours = ["#8f1d1d", "#c9a35a", "#efe0bf", "#b5302a", "#e4c04d"];
  return { a, d, c: colours[i % colours.length], w: 6 + (i % 3) * 2, h: 10 + (i % 4) * 3, spin: (i % 2 ? 1 : -1) * (200 + i * 15), delay: (i % 5) * 25 };
});

function Pic({ name, style }: { name: string; style: CSSProperties }) {
  const [bad, setBad] = useState(false);
  if (bad) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`${DIR}/${name}.webp`} alt="" draggable={false} onError={() => setBad(true)} style={{ position: "absolute", display: "block", ...style }} />
  );
}

function CarArt({ p }: { p: LootReveal }) {
  const [bad, setBad] = useState(false);
  if (!p.image || bad) return <span style={{ fontSize: 44 }}>🚗</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={p.image} alt="" onError={() => setBad(true)} style={{ width: CAR_W, height: "auto", display: "block" }} />;
}

export default function PresentReveal({ loot, onClose }: { loot: LootReveal[]; onClose: () => void }) {
  const [step, setStep] = useState<"drop" | "wobble" | "open">("drop");
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const ts = [
      window.setTimeout(() => setStep("wobble"), DROP_MS),
      window.setTimeout(() => setStep("open"), POP_AT),
      ...loot.map((_, i) => window.setTimeout(() => setShown(i + 1), OUT_AT + i * PRIZE_GAP_MS))
    ];
    const end = window.setTimeout(() => setShown(loot.length + 1), OUT_AT + (loot.length - 1) * PRIZE_GAP_MS + FLY_MS);
    return () => {
      ts.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(end);
    };
  }, [loot]);

  const done = shown > loot.length;
  const open = step === "open";
  const widthOf = (p: LootReveal) => (p.kind === "car" ? CAR_W + 10 : SLOT);
  const rowW = loot.reduce((n, p) => n + widthOf(p), 0);

  return (
    <div
      role="dialog"
      aria-label="Birthday present"
      onClick={(e) => {
        e.stopPropagation();
        if (done) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2100,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        background: "#000",
        color: "#fff",
        textAlign: "center",
        overflow: "hidden",
        cursor: done ? "pointer" : "default"
      }}
    >
      <style>{`
        @font-face { font-family: 'RR Serif'; src: url('/fonts/rr-serif-bold.woff') format('woff'); font-weight: 700; font-display: swap; }
        @keyframes rrGiftDrop {
          0% { transform: translateY(-70vh); }
          60% { transform: translateY(0); }
          75% { transform: translateY(-18px); }
          88% { transform: translateY(0); }
          94% { transform: translateY(-5px); }
          100% { transform: translateY(0); }
        }
        @keyframes rrGiftWobble {
          0% { transform: rotate(0deg) translateY(0); }
          10% { transform: rotate(-4deg) translateY(0); }
          20% { transform: rotate(4deg) translateY(-4px); }
          30% { transform: rotate(-5deg) translateY(0); }
          40% { transform: rotate(5deg) translateY(-8px); }
          50% { transform: rotate(-6deg) translateY(0); }
          60% { transform: rotate(6deg) translateY(-12px); }
          70% { transform: rotate(-7deg) translateY(0); }
          80% { transform: rotate(7deg) translateY(-16px); }
          90% { transform: rotate(-3deg) translateY(0) scale(1.04, 0.94); }
          100% { transform: rotate(0deg) translateY(0) scale(1.06, 0.9); }
        }
        @keyframes rrLidPop {
          0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
          35% { transform: translate(20px, -150px) rotate(16deg); opacity: 1; }
          100% { transform: translate(260px, 280px) rotate(95deg); opacity: 0; }
        }
        @keyframes rrBoxSettle {
          0% { transform: scale(1.06, 0.9); }
          45% { transform: scale(0.97, 1.05); }
          100% { transform: scale(1, 1); }
        }
        @keyframes rrPopFlash {
          0% { opacity: 0; transform: scale(0.2); }
          25% { opacity: 1; transform: scale(1.2); }
          100% { opacity: 0; transform: scale(2.4); }
        }
        @keyframes rrConfetti {
          0% { opacity: 1; transform: rotate(var(--a)) translateY(0) rotate(0deg); }
          70% { opacity: 1; }
          100% { opacity: 0; transform: rotate(var(--a)) translateY(calc(var(--d) * -1)) rotate(var(--s)); }
        }
        @keyframes rrInsideGlow {
          0% { opacity: 0; transform: scaleY(0.2); }
          100% { opacity: 1; transform: scaleY(1); }
        }
        @keyframes rrGiftRays {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes rrGiftFly {
          0% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(0.2) rotate(0deg); }
          10% { opacity: 1; }
          35% { transform: translate(var(--dx), calc(var(--dy) - 80px)) scale(0.75) rotate(-6deg); }
          70% { transform: translate(calc(var(--dx) * 0.15), -18px) scale(1.12) rotate(4deg); }
          100% { opacity: 1; transform: translate(0, 0) scale(1) rotate(0deg); }
        }
        @keyframes rrGiftTitle {
          0% { opacity: 0; transform: translateY(10px) scale(0.9); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      {/* The greeting, once the present is open */}
      <div
        style={{
          minHeight: 70,
          marginBottom: 8,
          fontFamily: "'RR Serif', 'Crimson Text', Georgia, serif",
          opacity: open ? 1 : 0,
          animation: open ? "rrGiftTitle 500ms ease-out both" : undefined
        }}
      >
        <div style={{ fontSize: 13, letterSpacing: 4, color: "#c9a35a" }}>A PRESENT FROM</div>
        <div style={{ fontSize: 34, fontWeight: 700, color: "#efe0bf", textShadow: "0 2px 6px #000", lineHeight: 1.1 }}>Happy Birthday, Lawyer!</div>
      </div>

      {/* The prizes, which fly up out of the box into this row */}
      <div style={{ position: "relative", zIndex: 5, height: ROW_H, width: rowW, display: "flex", justifyContent: "center", alignItems: "flex-end" }}>
        {loot.slice(0, shown).map((p, i) => {
          // Back to the middle (where the box is) from this prize's place in the row.
          const before = loot.slice(0, i).reduce((n, q) => n + widthOf(q), 0);
          const centre = before + widthOf(p) / 2;
          const dx = rowW / 2 - centre;
          const dy = ROW_H / 2 + GAP + BOX_H * 0.2;
          const car = p.kind === "car";
          return (
            <div
              key={i}
              style={
                {
                  position: "relative",
                  width: widthOf(p),
                  "--dx": `${dx}px`,
                  "--dy": `${dy}px`,
                  animation: `rrGiftFly ${FLY_MS}ms cubic-bezier(.25,.8,.3,1) both`,
                  zIndex: 3
                } as CSSProperties
              }
            >
              <div
                style={{
                  width: car ? CAR_W : 66,
                  height: car ? 72 : 66,
                  margin: "0 auto",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: car ? 12 : "50%",
                  background: "radial-gradient(circle, rgba(228,192,77,0.35) 0%, rgba(228,192,77,0) 70%)",
                  filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.8))"
                }}
              >
                {car ? <CarArt p={p} /> : <PrizeArt p={p} />}
              </div>
              <div
                style={{
                  marginTop: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  color: p.kind === "gold" ? "#f2cf5a" : p.kind === "cash" ? "#8fdf9a" : "#f7efdb",
                  textShadow: "0 1px 3px #000"
                }}
              >
                {p.label}
              </div>
            </div>
          );
        })}
      </div>

      {/* The present */}
      <div style={{ position: "relative", zIndex: 1, width: W, height: BOX_H, marginTop: GAP + 30, animation: `rrGiftDrop ${DROP_MS}ms cubic-bezier(.3,.9,.4,1) both` }}>
        {/* Slowly turning gold rays behind the box once it is open */}
        {open && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "50%",
              top: "10%",
              width: 520,
              height: 520,
              marginLeft: -260,
              marginTop: -260,
              borderRadius: "50%",
              background: "repeating-conic-gradient(rgba(228,192,77,0.16) 0deg 10deg, rgba(228,192,77,0) 10deg 22deg)",
              WebkitMaskImage: "radial-gradient(circle, #000 0%, transparent 65%)",
              maskImage: "radial-gradient(circle, #000 0%, transparent 65%)",
              animation: "rrGiftRays 14s linear infinite",
              zIndex: 0
            }}
          />
        )}

        <div
          style={{
            position: "absolute",
            inset: 0,
            transformOrigin: "50% 100%",
            animation: step === "wobble" ? `rrGiftWobble ${WOBBLE_MS}ms ease-in both` : open ? "rrBoxSettle 450ms ease-out both" : undefined,
            zIndex: 1
          }}
        >
          {!open && <Pic name="closed" style={{ left: (W - CLOSED_W) / 2, bottom: -4, width: CLOSED_W, height: CLOSED_H }} />}
          {open && (
            <>
              {/* Gold light pouring up out of the open top */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "12%",
                  width: "70%",
                  top: -70,
                  height: 140,
                  background: "radial-gradient(ellipse at 50% 100%, rgba(255,220,130,0.85) 0%, rgba(228,192,77,0.35) 45%, rgba(228,192,77,0) 75%)",
                  transformOrigin: "50% 100%",
                  animation: "rrInsideGlow 500ms ease-out both",
                  zIndex: 2
                }}
              />
              <Pic name="box" style={{ left: 0, top: 0, width: W, height: BOX_H, zIndex: 1 }} />
            </>
          )}
        </div>

        {/* The lid and bow, blown off at the pop */}
        {open && (
          <Pic
            name="lid"
            style={{
              left: -4,
              top: -LID_H * 0.42,
              width: W + 8,
              height: LID_H + 3,
              zIndex: 4,
              animation: "rrLidPop 900ms cubic-bezier(.3,.7,.5,1) both"
            }}
          />
        )}

        {/* Flash and confetti at the pop */}
        {open && (
          <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: 10, width: 0, height: 0, zIndex: 6 }}>
            <div
              style={{
                position: "absolute",
                left: -90,
                top: -90,
                width: 180,
                height: 180,
                borderRadius: "50%",
                background: "radial-gradient(circle, rgba(255,240,200,0.95) 0%, rgba(228,192,77,0.5) 40%, rgba(228,192,77,0) 70%)",
                animation: "rrPopFlash 600ms ease-out both"
              }}
            />
            {CONFETTI.map((c, i) => (
              <span
                key={i}
                style={
                  {
                    position: "absolute",
                    left: -c.w / 2,
                    top: -c.h / 2,
                    width: c.w,
                    height: c.h,
                    borderRadius: 1,
                    background: c.c,
                    "--a": `${c.a + 90}deg`,
                    "--d": `${c.d}px`,
                    "--s": `${c.spin}deg`,
                    animation: `rrConfetti 1300ms cubic-bezier(.2,.7,.4,1) ${c.delay}ms both`
                  } as CSSProperties
                }
              />
            ))}
          </div>
        )}
      </div>

      <div style={{ marginTop: 26, minHeight: 20, fontSize: 14, color: "#b3a283", opacity: done ? 1 : 0, transition: "opacity 400ms" }}>Tap anywhere to close</div>
    </div>
  );
}
