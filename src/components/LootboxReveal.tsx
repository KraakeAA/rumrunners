"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { CashIcon, GoldIcon } from "@/components/CurrencyIcons";

// Opening a loot box: the screen goes black, the crate drops in and shakes, bursts apart with a flash,
// then the prizes pop out one by one. Tap anywhere to close once they are all out.
export type LootReveal = { kind: string; label: string; image: string | null };

// The crate on its own, cut out with no tile behind it. If it is missing, the item tile is used instead.
const BOX = "/images/items/lootbox-crate.webp";
const BOX_TILE = "/images/items/supplies/lootbox.webp";
const SHAKE_MS = 1400; // the crate drops in and rattles
const BURST_MS = 600; // the crate flies apart
const PRIZE_GAP_MS = 450; // between each prize appearing

function PrizeArt({ p }: { p: LootReveal }) {
  const [bad, setBad] = useState(false);
  if (p.kind === "item" && p.image && !bad) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.image} alt="" onError={() => setBad(true)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />;
  }
  if (p.kind === "cash") return <CashIcon width={78} />;
  if (p.kind === "gold") return <GoldIcon size={70} />;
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

export default function LootboxReveal({ loot, onClose }: { loot: LootReveal[]; onClose: () => void }) {
  const [phase, setPhase] = useState<"shake" | "burst" | "prizes">("shake");
  const [shown, setShown] = useState(0);
  const [boxTry, setBoxTry] = useState(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase("burst"), SHAKE_MS);
    const t2 = window.setTimeout(() => setPhase("prizes"), SHAKE_MS + BURST_MS);
    const ts = loot.map((_, i) => window.setTimeout(() => setShown(i + 1), SHAKE_MS + BURST_MS + 150 + i * PRIZE_GAP_MS));
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ts.forEach((t) => window.clearTimeout(t));
    };
  }, [loot]);

  const done = phase === "prizes" && shown >= loot.length;

  const half = (side: "left" | "right") => (
    <div
      style={{
        position: "absolute",
        inset: 0,
        clipPath: side === "left" ? "inset(0 50% 0 0)" : "inset(0 0 0 50%)",
        animation: phase === "burst" || phase === "prizes" ? `${side === "left" ? "rrLootL" : "rrLootR"} ${BURST_MS}ms ease-out forwards` : undefined
      }}
    >
      {boxTry >= 2 ? (
        <span style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", fontSize: 80 }}>📦</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={boxTry === 0 ? BOX : BOX_TILE}
          alt=""
          draggable={false}
          onError={(e) => {
            // Both halves fail together, so move on by which picture failed, not by counting.
            const crateFailed = e.currentTarget.src.includes("lootbox-crate");
            setBoxTry((n) => (crateFailed ? Math.max(n, 1) : 2));
          }}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.8))" }}
        />
      )}
    </div>
  );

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
        @keyframes rrLootDrop {
          0% { transform: translateY(-60vh) scale(0.7); }
          55% { transform: translateY(0) scale(1.05); }
          70% { transform: translateY(-14px) scale(1); }
          100% { transform: translateY(0) scale(1); }
        }
        @keyframes rrLootShake {
          0%, 100% { transform: rotate(0deg); }
          20% { transform: rotate(-5deg) translateX(-3px); }
          40% { transform: rotate(5deg) translateX(3px); }
          60% { transform: rotate(-7deg) translateX(-4px); }
          80% { transform: rotate(7deg) translateX(4px); }
        }
        @keyframes rrLootL {
          0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
          100% { transform: translate(-120px, 80px) rotate(-35deg); opacity: 0; }
        }
        @keyframes rrLootR {
          0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
          100% { transform: translate(120px, 80px) rotate(35deg); opacity: 0; }
        }
        @keyframes rrLootFlash {
          0% { opacity: 0; transform: scale(0.3); }
          30% { opacity: 1; transform: scale(1.4); }
          100% { opacity: 0; transform: scale(2.4); }
        }
        @keyframes rrLootSpark {
          0% { opacity: 1; transform: rotate(var(--a)) translateY(0) scale(1); }
          100% { opacity: 0; transform: rotate(var(--a)) translateY(-150px) scale(0.4); }
        }
        @keyframes rrLootRays {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes rrLootPrize {
          0% { opacity: 0; transform: translateY(40px) scale(0.3) rotateY(180deg); }
          60% { opacity: 1; transform: translateY(-8px) scale(1.12) rotateY(0deg); }
          100% { opacity: 1; transform: translateY(0) scale(1) rotateY(0deg); }
        }
        @keyframes rrLootGlow {
          0%, 100% { box-shadow: 0 0 12px 2px rgba(228,192,77,0.35); }
          50% { box-shadow: 0 0 26px 6px rgba(228,192,77,0.7); }
        }
      `}</style>

      {/* The crate, then the burst where it was */}
      {phase !== "prizes" || shown === 0 ? (
        <div style={{ position: "relative", width: 210, height: 210 }}>
          {phase === "shake" && (
            <div style={{ position: "absolute", inset: 0, animation: `rrLootDrop 700ms cubic-bezier(.3,.9,.4,1) forwards` }}>
              <div style={{ position: "absolute", inset: 0, animation: `rrLootShake 260ms ease-in-out 700ms 3` }}>
                {half("left")}
                {half("right")}
              </div>
            </div>
          )}
          {phase !== "shake" && (
            <>
              {half("left")}
              {half("right")}
              <div
                style={{
                  position: "absolute",
                  inset: -60,
                  borderRadius: "50%",
                  background: "radial-gradient(circle, rgba(255,240,190,1) 0%, rgba(228,192,77,0.8) 25%, rgba(228,192,77,0) 65%)",
                  animation: `rrLootFlash ${BURST_MS + 200}ms ease-out forwards`
                }}
              />
              {Array.from({ length: 14 }, (_, i) => (
                <span
                  key={i}
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: 6,
                    height: 14,
                    marginLeft: -3,
                    marginTop: -7,
                    borderRadius: 3,
                    background: i % 3 === 0 ? "#fff4c2" : "#e4c04d",
                    "--a": `${(360 / 14) * i}deg`,
                    animation: `rrLootSpark ${BURST_MS + 300}ms ease-out forwards`
                  } as CSSProperties}
                />
              ))}
            </>
          )}
        </div>
      ) : null}

      {/* The prizes */}
      {phase === "prizes" && shown > 0 && (
        <>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 22, color: "#e4c04d", textShadow: "0 2px 6px #000", marginBottom: 14 }}>
            Inside the crate
          </div>
          <div style={{ position: "relative", display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", perspective: 600 }}>
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: 360,
                height: 360,
                marginLeft: -180,
                marginTop: -180,
                borderRadius: "50%",
                background: "repeating-conic-gradient(rgba(228,192,77,0.14) 0deg 10deg, rgba(228,192,77,0) 10deg 30deg)",
                WebkitMaskImage: "radial-gradient(circle, #000 25%, transparent 70%)",
                maskImage: "radial-gradient(circle, #000 25%, transparent 70%)",
                animation: "rrLootRays 8s linear infinite",
                pointerEvents: "none"
              }}
            />
            {loot.slice(0, shown).map((p, i) => (
              <div key={i} style={{ position: "relative", width: 96, animation: "rrLootPrize 520ms cubic-bezier(.2,.8,.3,1) both" }}>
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
                          animation: "rrLootGlow 1.4s ease-in-out infinite"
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
                <div style={{ marginTop: 7, fontSize: 13, fontWeight: 700, lineHeight: 1.2, color: p.kind === "gold" ? "#f2cf5a" : p.kind === "cash" ? "#8fdf9a" : "#f7efdb", textShadow: "0 1px 3px #000" }}>
                  {p.label}
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 22, fontSize: 12, color: "#b7ad93", opacity: done ? 1 : 0, transition: "opacity 0.4s" }}>Tap anywhere to continue</div>
        </>
      )}
    </div>
  );
}
