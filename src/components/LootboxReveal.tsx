"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CashIcon, GoldIcon } from "@/components/CurrencyIcons";

// Opening a loot box, on a black screen:
//   1. the smuggler's crate drops in and the padlock rattles,
//   2. the padlock is busted off with a flash of sparks and falls away,
//   3. the lid bursts up off the crate and tumbles away, and gold light pours out,
//   4. the prizes fly up out of the crate one by one, in front of it, and line up above it.
// Tap anywhere to close once they are all out.
// Pictures: public/images/items/crate/ (body.webp, lid.webp, lock.webp).
export type LootReveal = { kind: string; label: string; image: string | null };

const CRATE = "/images/items/crate";
const CRATE_W = 280;
const CRATE_H = Math.round((CRATE_W * 478) / 600); // the pictures are 600 × 478
// Where the lid and the padlock sit on the crate, as a share of its width and height.
const LID_H = 120 / 478;
const LOCK = { left: 244 / 600, top: 203 / 478, width: 100 / 600, height: 147 / 478 };

const DROP_MS = 700; // the crate falls into place
const RATTLE_MS = 900; // the padlock rattles
const BUST_AT = DROP_MS + RATTLE_MS; // the lock is smashed off
const LID_AT = BUST_AT + 450; // the lid bursts off
const OUT_AT = LID_AT + 450; // the first prize flies out
const PRIZE_GAP_MS = 450; // between prizes
const FLY_MS = 950; // each prize's flight: up out of the crate, then across to its place

const SLOT = 108; // width of each prize in the row
const ROW_H = 132; // height of the prize row (picture and label)
const GAP = 18; // between the row and the crate

export function PrizeArt({ p }: { p: LootReveal }) {
  const [bad, setBad] = useState(false);
  const [noBullets, setNoBullets] = useState(false);
  if (p.kind === "item" && p.image && !bad) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.image} alt="" onError={() => setBad(true)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />;
  }
  if (p.kind === "cash") return <CashIcon width={78} />;
  if (p.kind === "gold") return <GoldIcon size={70} />;
  if (p.kind === "bullets" && !noBullets) {
    // The bullets picture, in the same style as the cash and gold (public/icons/bullets-256.webp).
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/icons/bullets-256.webp" alt="" width={74} height={74} onError={() => setNoBullets(true)} style={{ display: "block", objectFit: "contain" }} />;
  }
  if (p.kind === "bullets") {
    return (
      <svg viewBox="0 0 48 48" width="72" height="72" aria-hidden="true">
        {[10, 20, 30].map((x) => (
          <g key={x}>
            <rect x={x} y="18" width="8" height="22" rx="1" fill="#c9a24a" stroke="#6b4e18" strokeWidth="1" />
            <path d={`M${x} 18 Q${x + 4} 4 ${x + 8} 18 Z`} fill="#b87333" stroke="#6b3a18" strokeWidth="1" />
            <rect x={x} y="36" width="8" height="3" fill="#8a6a28" />
          </g>
        ))}
      </svg>
    );
  }
  return <span style={{ fontSize: 34 }}>🎁</span>;
}

// A crate picture. If one is missing it is simply left out, so the animation never breaks.
function Layer({ name, style }: { name: string; style: CSSProperties }) {
  const [bad, setBad] = useState(false);
  if (bad) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`${CRATE}/${name}.webp`} alt="" draggable={false} onError={() => setBad(true)} style={{ position: "absolute", display: "block", ...style }} />
  );
}

const AUTO_NEXT_MS = 1400; // after the last prize lands, before the next box starts by itself

// With "auto" (Open all) it closes itself a moment after the prizes land, so the next box can start. "label" is "Box 2 of 5".
export default function LootboxReveal({ loot, onClose, auto, label, onSkipAll }: { loot: LootReveal[]; onClose: () => void; auto?: boolean; label?: string; onSkipAll?: () => void }) {
  const [step, setStep] = useState<"drop" | "rattle" | "bust" | "open">("drop");
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const ts = [
      window.setTimeout(() => setStep("rattle"), DROP_MS),
      window.setTimeout(() => setStep("bust"), BUST_AT),
      window.setTimeout(() => setStep("open"), LID_AT),
      ...loot.map((_, i) => window.setTimeout(() => setShown(i + 1), OUT_AT + i * PRIZE_GAP_MS))
    ];
    const end = window.setTimeout(() => setShown(loot.length + 1), OUT_AT + (loot.length - 1) * PRIZE_GAP_MS + FLY_MS);
    return () => {
      ts.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(end);
    };
  }, [loot]);

  const done = shown > loot.length;
  // The parent redraws every second, so the latest onClose is kept in a ref and the timer is not restarted by it.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!auto || !done) return;
    const t = window.setTimeout(() => closeRef.current(), AUTO_NEXT_MS);
    return () => window.clearTimeout(t);
  }, [auto, done]);
  const busted = step === "bust" || step === "open";
  const open = step === "open";
  const lockX = (LOCK.left + LOCK.width / 2) * CRATE_W;
  const lockY = (LOCK.top + LOCK.height * 0.35) * CRATE_H;

  return (
    <div
      role="dialog"
      aria-label="Loot box"
      onClick={(e) => {
        // Keep the tap from reaching the Character panel behind, which would close it too.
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
        padding: 16,
        background: "#000",
        color: "#fff",
        textAlign: "center",
        overflow: "hidden",
        cursor: done ? "pointer" : "default"
      }}
    >
      <style>{`
        @keyframes rrCrateDrop {
          0% { transform: translateY(-70vh); }
          60% { transform: translateY(0); }
          75% { transform: translateY(-16px); }
          88% { transform: translateY(0); }
          94% { transform: translateY(-4px); }
          100% { transform: translateY(0); }
        }
        @keyframes rrCrateJolt {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-3px); }
          75% { transform: translateX(3px); }
        }
        @keyframes rrLockRattle {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-12deg); }
          75% { transform: rotate(12deg); }
        }
        @keyframes rrLockFall {
          0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
          15% { transform: translate(6px, -14px) rotate(18deg); opacity: 1; }
          100% { transform: translate(40px, 340px) rotate(160deg); opacity: 0; }
        }
        @keyframes rrBustFlash {
          0% { opacity: 0; transform: scale(0.2); }
          25% { opacity: 1; transform: scale(1.2); }
          100% { opacity: 0; transform: scale(2.2); }
        }
        @keyframes rrBustSpark {
          0% { opacity: 1; transform: rotate(var(--a)) translateY(0) scaleY(1); }
          100% { opacity: 0; transform: rotate(var(--a)) translateY(-90px) scaleY(0.4); }
        }
        @keyframes rrLidBlow {
          0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
          30% { transform: translate(-10px, -120px) rotate(-14deg); opacity: 1; }
          100% { transform: translate(-260px, 260px) rotate(-75deg); opacity: 0; }
        }
        @keyframes rrInsideGlow {
          0% { opacity: 0; transform: scaleY(0.2); }
          100% { opacity: 1; transform: scaleY(1); }
        }
        @keyframes rrBeam {
          0% { opacity: 0; }
          40% { opacity: 1; }
          100% { opacity: 0.75; }
        }
        @keyframes rrFlyOut {
          0% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(0.2) rotate(0deg); }
          10% { opacity: 1; }
          35% { transform: translate(var(--dx), calc(var(--dy) - 80px)) scale(0.75) rotate(-6deg); }
          70% { transform: translate(calc(var(--dx) * 0.15), -18px) scale(1.12) rotate(4deg); }
          100% { opacity: 1; transform: translate(0, 0) scale(1) rotate(0deg); }
        }
        @keyframes rrPrizeGlow {
          0%, 100% { box-shadow: 0 0 12px 2px rgba(228,192,77,0.35); }
          50% { box-shadow: 0 0 26px 6px rgba(228,192,77,0.7); }
        }
        @keyframes rrRays {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      {/* The prizes, which fly up out of the crate into this row. They sit in front of the crate. */}
      <div style={{ position: "relative", zIndex: 5, height: ROW_H, width: Math.max(1, loot.length) * SLOT, display: "flex", justifyContent: "center" }}>
        {loot.slice(0, shown).map((p, i) => {
          const dx = ((loot.length - 1) / 2 - i) * SLOT; // back to the middle, where the crate is
          const dy = ROW_H / 2 + GAP + LID_H * CRATE_H * 0.8; // down to the mouth of the crate
          return (
            <div
              key={i}
              style={
                {
                  position: "relative",
                  width: SLOT,
                  "--dx": `${dx}px`,
                  "--dy": `${dy}px`,
                  animation: `rrFlyOut ${FLY_MS}ms cubic-bezier(.25,.8,.3,1) both`,
                  zIndex: 3
                } as CSSProperties
              }
            >
              <div
                style={
                  p.kind === "item"
                    ? {
                        // An item keeps its own green tile.
                        width: 84,
                        height: 84,
                        margin: "0 auto",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        overflow: "hidden",
                                              borderRadius: 8,
                        border: "2px solid #e4c04d",
                        background: "linear-gradient(135deg, #2f8f5f, #0f3d28)",
                        animation: "rrPrizeGlow 1.4s ease-in-out infinite"
                      }
                    : {
                        // Cash, gold and bullets stand on their own, with a soft glow behind them.
                        width: 84,
                        height: 84,
                        margin: "0 auto",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: "50%",
                        background: "radial-gradient(circle, rgba(228,192,77,0.35) 0%, rgba(228,192,77,0) 70%)",
                        filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.8))"
                      }
                }
              >
                <PrizeArt p={p} />
              </div>
              <div
                style={{
                  marginTop: 7,
                  fontSize: 13,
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

      {/* The crate */}
      <div style={{ position: "relative", zIndex: 1, width: CRATE_W, height: CRATE_H, marginTop: GAP, animation: `rrCrateDrop ${DROP_MS}ms cubic-bezier(.3,.9,.4,1) both` }}>
        {/* Slowly turning gold rays behind the crate once it is open */}
        {open && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "50%",
              top: LID_H * CRATE_H,
              width: 520,
              height: 520,
              marginLeft: -260,
              marginTop: -260,
              borderRadius: "50%",
              background: "repeating-conic-gradient(rgba(228,192,77,0.16) 0deg 10deg, rgba(228,192,77,0) 10deg 30deg)",
              WebkitMaskImage: "radial-gradient(circle, #000 20%, transparent 68%)",
              maskImage: "radial-gradient(circle, #000 20%, transparent 68%)",
              animation: "rrRays 10s linear infinite, rrBeam 900ms ease-out both",
              pointerEvents: "none"
            }}
          />
        )}

        <div style={{ position: "absolute", inset: 0, animation: step === "rattle" ? "rrCrateJolt 150ms linear 6" : undefined }}>
          {/* Inside the crate, seen once the lid lifts: dark wood with gold light pouring up out of it */}
          {open && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: "5%",
                  right: "5%",
                  top: `${LID_H * 100 - 16}%`,
                  height: "17%",
                  borderRadius: "6px 6px 2px 2px",
                  background: "linear-gradient(180deg, #0c0703 0%, #24160a 60%, #3d2611 100%)",
                  boxShadow: "inset 0 10px 16px rgba(0,0,0,0.9)",
                  transformOrigin: "bottom",
                  animation: "rrInsideGlow 300ms ease-out both"
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: "8%",
                  right: "8%",
                  top: `${LID_H * 100 - 46}%`,
                  height: "48%",
                  background: "radial-gradient(ellipse 50% 60% at 50% 100%, rgba(255,226,140,0.95) 0%, rgba(228,192,77,0.5) 40%, rgba(228,192,77,0) 75%)",
                  animation: "rrBeam 700ms ease-out both",
                  pointerEvents: "none"
                }}
              />
            </>
          )}

          <Layer name="body" style={{ left: 0, top: 0, width: "100%", height: "100%", filter: "drop-shadow(0 12px 20px rgba(0,0,0,0.85))" }} />

          {/* The lid bursts up off the crate and tumbles away */}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "100%",
              height: `${LID_H * 100}%`,
              transformOrigin: "50% 100%",
              animation: open ? "rrLidBlow 1000ms cubic-bezier(.2,.7,.5,1) both" : undefined,
              zIndex: 2
            }}
          >
            <Layer name="lid" style={{ left: 0, top: 0, width: "100%", height: "100%" }} />
          </div>

          {/* The padlock: rattles, then is smashed off and drops away */}
          <div
            style={{
              position: "absolute",
              left: `${LOCK.left * 100}%`,
              top: `${LOCK.top * 100}%`,
              width: `${LOCK.width * 100}%`,
              height: `${LOCK.height * 100}%`,
              transformOrigin: "50% 8%",
              animation:
                step === "rattle"
                  ? `rrLockRattle 150ms ease-in-out 6`
                  : busted
                    ? `rrLockFall 900ms cubic-bezier(.4,0,.8,.6) both`
                    : undefined,
              zIndex: 2
            }}
          >
            <Layer name="lock" style={{ left: 0, top: 0, width: "100%", height: "100%" }} />
          </div>

          {/* The flash and sparks where the lock breaks */}
          {busted && (
            <div style={{ position: "absolute", left: lockX, top: lockY, width: 0, height: 0, zIndex: 3, pointerEvents: "none" }}>
              <div
                style={{
                  position: "absolute",
                  left: -70,
                  top: -70,
                  width: 140,
                  height: 140,
                  borderRadius: "50%",
                  background: "radial-gradient(circle, rgba(255,250,220,1) 0%, rgba(255,200,90,0.85) 25%, rgba(255,160,40,0) 65%)",
                  animation: "rrBustFlash 500ms ease-out both"
                }}
              />
              {Array.from({ length: 16 }, (_, i) => (
                <span
                  key={i}
                  style={
                                        {
                      position: "absolute",
                      left: -2,
                      top: -9,
                      width: 3,
                      height: 18,
                      borderRadius: 2,
                      background: i % 3 === 0 ? "#fffbe0" : "#ffb347",
                      transformOrigin: "50% 100%",
                      "--a": `${(360 / 16) * i + (i % 2 ? 8 : -6)}deg`,
                      animation: `rrBustSpark ${450 + (i % 4) * 90}ms ease-out both`
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div style={{ marginTop: 18, fontSize: 12, color: "#b7ad93", opacity: done ? 1 : 0, transition: "opacity 0.4s" }}>{auto ? "Next box coming up. Tap to skip ahead." : "Tap anywhere to continue"}</div>
      {label && <div style={{ position: "absolute", top: 14, left: 0, right: 0, fontSize: 12, letterSpacing: 2, color: "#e4c04d", textTransform: "uppercase" }}>{label}</div>}
      {onSkipAll && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkipAll();
          }}
          style={{ position: "absolute", top: 10, right: 10, fontSize: 10, padding: "3px 8px", background: "rgba(0,0,0,.5)", color: "#b7ad93", border: "1px solid #3d4a41", borderRadius: 4, cursor: "pointer" }}
        >
          Skip all
        </button>
      )}
    </div>
  );
}
