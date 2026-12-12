"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";

export type ShowAction = {
  key: string;
  label: string;
  tone?: "gold" | "green" | "red" | "plain";
  onClick: () => void;
};

export type ShowBadge = { text: string; colour: string };

const TONES: Record<string, CSSProperties> = {
  gold: { border: "1px solid #e4c04d", background: "linear-gradient(180deg, #8a7038, #4d3d1c)" },
  plain: { border: "1px solid #b0904a", background: "linear-gradient(180deg, #3a3426, #211d14)" },
  green: { border: "1px solid #5f8f4a", background: "linear-gradient(180deg, #34502c, #1d2e19)" },
  red: { border: "1px solid #a0443c", background: "linear-gradient(180deg, #4a2a26, #2a1513)" }
};

const arrow: CSSProperties = {
  position: "absolute",
  top: "50%",
  transform: "translateY(-50%)",
  width: 30,
  height: 30,
  padding: 0,
  borderRadius: "50%",
  border: "1px solid #b0904a",
  background: "rgba(0,0,0,0.55)",
  color: "#f7efdb",
  fontSize: 20,
  lineHeight: "26px",
  fontFamily: "Georgia, serif",
  cursor: "pointer",
  zIndex: 2
};

// The car on its platform. Left and right (or a swipe) move to the next car.
export default function CarShowroom({
  carId,
  backdrop = "/images/cars/street.webp",
  modelKey,
  name,
  index,
  count,
  plateNode,
  heatNode,
  route,
  routeColour,
  badges,
  stats,
  actions,
  onPrev,
  onNext,
  children
}: {
  carId: string;
  backdrop?: string;
  modelKey: string;
  name: string;
  index: number;
  count: number;
  plateNode: ReactNode;
  heatNode: ReactNode;
  route: string;
  routeColour: string;
  badges: ShowBadge[];
  stats: string;
  actions: ShowAction[];
  onPrev: () => void;
  onNext: () => void;
  children?: ReactNode;
}) {
  const [bad, setBad] = useState("");
  const [noBg, setNoBg] = useState(false);
  const startX = useRef<number | null>(null);

  function touchEnd(x: number) {
    if (startX.current === null) return;
    const dx = x - startX.current;
    startX.current = null;
    if (count < 2 || Math.abs(dx) < 40) return;
    if (dx < 0) onNext();
    else onPrev();
  }

  return (
    <div
      style={{
        marginTop: 8,
        border: "1px solid #3d4a41",
        borderRadius: 10,
        overflow: "hidden",
        boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
        background:
          "radial-gradient(ellipse at 50% -10%, rgba(228,192,77,0.28), transparent 62%), repeating-linear-gradient(0deg, rgba(255,255,255,0.028) 0 1px, transparent 1px 14px), linear-gradient(180deg, #19221d, #0d1210)"
      }}
    >
      <style>{`@keyframes rrCarIn { from { opacity: 0; transform: translateX(14px) scale(0.96); } to { opacity: 1; transform: none; } }`}</style>

      <div
        style={{ position: "relative", height: 128, touchAction: "pan-y" }}
        onTouchStart={(e) => {
          startX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => touchEnd(e.changedTouches[0].clientX)}
      >
        {/* Your own backdrop picture, if the file exists; otherwise the drawn wall shows */}
        {!noBg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={backdrop}
            alt=""
            onError={() => setNoBg(true)}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 70%" }}
          />
        )}
        {!noBg && (
          <div
            aria-hidden="true"
            style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.15), rgba(0,0,0,0.35))" }}
          />
        )}
        {/* The platform: a dark rim underneath and a lit top */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "50%",
            bottom: 8,
            width: "80%",
            height: 26,
            transform: "translateX(-50%)",
            borderRadius: "50%",
            background: "#0a0c0a",
            border: "1px solid #6b5d3a"
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "50%",
            bottom: 14,
            width: "80%",
            height: 26,
            transform: "translateX(-50%)",
            borderRadius: "50%",
            background: "radial-gradient(ellipse at 50% 40%, #5a4e33 0%, #2a2519 65%, #1a170f 100%)",
            border: "1px solid #b0904a",
            boxShadow: "0 0 18px rgba(228,192,77,0.28)"
          }}
        />

        <div
          key={carId}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 26,
            display: "flex",
            justifyContent: "center",
            animation: "rrCarIn 0.28s ease-out"
          }}
        >
          {bad !== modelKey ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/images/cars/${modelKey}.webp`}
              alt={name}
              onError={() => setBad(modelKey)}
              style={{ height: 84, maxWidth: "62%", objectFit: "contain", filter: "drop-shadow(0 6px 6px rgba(0,0,0,0.7))" }}
            />
          ) : (
            <span style={{ fontFamily: "Georgia, serif", fontSize: 18, color: "#f7efdb", paddingBottom: 30 }}>{name}</span>
          )}
        </div>

        <div style={{ position: "absolute", top: 6, left: 6, display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start", zIndex: 1 }}>
          {badges.map((b) => (
            <span
              key={b.text}
              style={{
                padding: "1px 7px",
                borderRadius: 999,
                border: `1px solid ${b.colour}`,
                background: "rgba(0,0,0,0.6)",
                color: b.colour,
                fontSize: 9,
                fontWeight: 700,
                letterSpacing: 0.6,
                lineHeight: "13px",
                whiteSpace: "nowrap"
              }}
            >
              {b.text}
            </span>
          ))}
        </div>
        <span style={{ position: "absolute", top: 6, right: 8, fontSize: 10, color: "#b8944a", zIndex: 1 }}>
          {index + 1} / {count}
        </span>

        {count > 1 && (
          <>
            <button type="button" aria-label="Previous car" onClick={onPrev} style={{ ...arrow, left: 4 }}>
              ‹
            </button>
            <button type="button" aria-label="Next car" onClick={onNext} style={{ ...arrow, right: 4 }}>
              ›
            </button>
          </>
        )}
      </div>

      <div style={{ padding: "0 8px 8px", textAlign: "center" }}>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb", lineHeight: 1.2 }}>{name}</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 4 }}>
          {plateNode}
          <span style={{ fontSize: 11, color: routeColour, whiteSpace: "nowrap" }}>{route}</span>
          {heatNode}
        </div>
        <div style={{ marginTop: 3, fontSize: 10, color: "#b7ad93" }}>{stats}</div>
        {children}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4, marginTop: 6 }}>
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={a.onClick}
              style={{
                ...TONES[a.tone ?? "plain"],
                height: 26,
                padding: "0 12px",
                minWidth: 64,
                borderRadius: 999,
                color: "#f7efdb",
                fontSize: 12,
                fontFamily: "Georgia, serif",
                cursor: "pointer"
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
