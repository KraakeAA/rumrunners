"use client";

import { useEffect, useState } from "react";

// The item a crime just turned up: it pops up in the middle of the screen, spins on the spot with a glint,
// then shrinks away after a few seconds. It never blocks the page underneath.
export type FoundItem = { name: string; image: string; uses: number; id?: number };

const SHOW_MS = 3200;

export default function FoundItemPop({ item, onDone }: { item: FoundItem; onDone: () => void }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(onDone, SHOW_MS);
    return () => window.clearTimeout(t);
  }, [item, onDone]);

  return (
    <div
      aria-live="polite"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        // Taps go straight through to the page, so crimes can carry on while it shows.
        pointerEvents: "none",
        background: "transparent"
      }}
    >
      <style>{`
        @keyframes rrFoundWrap {
          0% { opacity: 0; transform: translateY(18px) scale(0.2); }
          14% { opacity: 1; transform: translateY(-6px) scale(1.12); }
          22% { transform: translateY(0) scale(1); }
          84% { opacity: 1; transform: translateY(0) scale(1); }
          100% { opacity: 0; transform: translateY(-30px) scale(0.6); }
        }
        @keyframes rrFoundSpin {
          0% { transform: rotateY(0deg); }
          18% { transform: rotateY(0deg); }
          62% { transform: rotateY(720deg); }
          100% { transform: rotateY(720deg); }
        }
        @keyframes rrFoundGlow {
          0%, 100% { box-shadow: 0 0 14px 2px rgba(228,192,77,0.35), 0 8px 22px rgba(0,0,0,0.6); }
          50% { box-shadow: 0 0 30px 8px rgba(228,192,77,0.75), 0 8px 22px rgba(0,0,0,0.6); }
        }
        @keyframes rrFoundShine {
          0%, 60% { transform: translateX(-140%) skewX(-20deg); }
          80%, 100% { transform: translateX(240%) skewX(-20deg); }
        }
        @keyframes rrFoundRays {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
      <div style={{ animation: `rrFoundWrap ${SHOW_MS}ms cubic-bezier(.2,.8,.3,1) forwards`, textAlign: "center" }}>
        <div style={{ position: "relative", width: 112, height: 112, margin: "0 auto", perspective: 500 }}>
          {/* soft golden rays behind the tile */}
          <div
            style={{
              position: "absolute",
              inset: -46,
              borderRadius: "50%",
              background:
                "repeating-conic-gradient(rgba(228,192,77,0.22) 0deg 10deg, rgba(228,192,77,0) 10deg 30deg)",
              WebkitMaskImage: "radial-gradient(circle, #000 30%, transparent 70%)",
              maskImage: "radial-gradient(circle, #000 30%, transparent 70%)",
              animation: "rrFoundRays 6s linear infinite"
            }}
          />
          <div
            style={{
              position: "relative",
              width: 112,
              height: 112,
              borderRadius: 6,
              overflow: "hidden",
              border: "2px solid #e4c04d",
              background: "linear-gradient(135deg, #2f8f5f, #0f3d28)",
              animation: `rrFoundSpin ${SHOW_MS}ms ease-in-out forwards, rrFoundGlow 1.2s ease-in-out infinite`,
              transformStyle: "preserve-3d"
            }}
          >
            {failed ? (
              <span style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", fontSize: 48 }}>🎁</span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.image}
                alt=""
                draggable={false}
                onError={() => setFailed(true)}
                style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
              />
            )}
            {/* a glint that sweeps across once the spin settles */}
            <span
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                width: "45%",
                background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)",
                animation: `rrFoundShine ${SHOW_MS}ms ease-out forwards`
              }}
            />
          </div>
        </div>
        <div
          style={{
            marginTop: 14,
            display: "inline-block",
            padding: "5px 12px",
            borderRadius: 999,
            background: "rgba(14,20,17,0.92)",
            border: "1px solid #b0904a",
            color: "#f7efdb",
            fontFamily: "Georgia, serif",
            fontSize: 14,
            textShadow: "0 1px 2px #000"
          }}
        >
          <span style={{ color: "#e4c04d" }}>Found:</span> {item.name}
          {item.uses > 1 ? ` (${item.uses})` : ""}
        </div>
      </div>
    </div>
  );
}
