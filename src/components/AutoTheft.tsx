"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CARS, MAX_THEFT_CHANCE, THEFT_COOLDOWNS, THEFT_LEVELS, theftChance } from "@/lib/era";
import { rankForLevel } from "@/lib/ranks";
import { energyCostFor } from "@/lib/training";

type TheftResult = {
  success: boolean;
  car: { key: string; name: string; maker: string; year: string; speed: number; boot: number; price: number; tier: number; scrap: number; note: string };
  place: string;
  city: string;
  chance: number;
  heat: number;
  plate: string;
  damage: number;
  fine: number;
  jailSeconds?: number;
  notices?: string[];
  xpGained: number;
  leveledUp: boolean;
  energy: number;
  money: number;
  experience: number;
  rank: string;
  rankLevel: number;
};

type Props = {
  rankLevel: number;
  energy: number;
  staminaLevel?: number;
  theftLeft: (level: number) => number;
  jailLeft: number;
  isAdmin?: boolean;
  onActed: () => void;
  currentCity: string;
  onResult: (r: {
    energy: number;
    money: number;
    experience: number;
    rank: string;
    rankLevel: number;
  }) => void;
};

const panel: CSSProperties = {
  background: "#1f2a25",
  border: "1px solid #6b5d3a",
  marginBottom: 6,
  color: "#f1e8d3",
  fontSize: 12,
};
const barStyle: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontSize: 13,
  lineHeight: 1.25,
  fontWeight: 400,
  fontFamily: "Georgia, serif",
  letterSpacing: 0.3,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038 0%, #4d3d1c 100%)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000",
};
const btn: CSSProperties = {
  padding: "6px 12px",
  border: "1px solid #b0904a",
  borderRadius: 3,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontSize: 13,
  cursor: "pointer",
};

// The car picture. Drop transparent art into public/images/cars/<car key>.webp (or .png).
function CarArt({ carKey, name }: { carKey: string; name: string }) {
  const [attempt, setAttempt] = useState(0);
  const files = [`${carKey}.webp`, `${carKey}.png`];
  if (attempt >= files.length) {
    return (
      <div
        style={{
          height: 150,
          display: "grid",
          placeItems: "center",
          fontSize: 12,
          letterSpacing: 1,
          textTransform: "uppercase",
          color: "#7d765f",
        }}
      >
        {name}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/cars/${files[attempt]}`}
      alt={name}
      onError={() => setAttempt((a) => a + 1)}
      style={{ display: "block", width: "100%", maxHeight: 300, objectFit: "contain", textShadow: "none" }}
    />
  );
}

const POPUP_MS = 8000;

// Full-screen pop-up after a theft: the car large on the dimmed page, then what you took.
// Tap anywhere to close.
function TheftPopup({ result, onClose }: { result: TheftResult; onClose: () => void }) {
  // Kept in a ref so the page redrawing never restarts the timer.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const end = window.setTimeout(() => closeRef.current(), POPUP_MS);
    return () => window.clearTimeout(end);
  }, [result]);

  const good = result.success;
  const shadow = "0 2px 6px #000, 0 0 14px #000";

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-label={good ? "Car stolen" : "Caught"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        background: "rgba(0, 0, 0, 0.8)",
        textAlign: "center",
        color: "#fff",
        textShadow: shadow,
      }}
    >
      {good ? (
        <>
          <div
            style={{
              width: "100%",
              maxWidth: 520,
              // A soft light behind the car, so dark paintwork does not vanish into the page.
              background: "radial-gradient(ellipse 60% 55% at 50% 52%, rgba(150, 132, 92, 0.5), rgba(150, 132, 92, 0) 100%)",
            }}
          >
            <CarArt carKey={result.car.key} name={result.car.name} />
          </div>
          <div style={{ marginTop: 4, fontSize: 16, fontWeight: 700 }}>You stole a</div>
          <div style={{ margin: "6px 0", fontSize: 28, lineHeight: 1.1, fontWeight: 800 }}>{result.car.name}</div>
          <div style={{ fontSize: 15 }}>It has {result.damage}% damage</div>
          <div style={{ marginTop: 3, fontSize: 12, color: "#d9cfb4" }}>
            from {result.place}{result.leveledUp ? ` · Promoted to ${result.rank}!` : ""}
          </div>
        </>
      ) : (
        <>
          <div style={{ marginTop: 4, fontSize: 28, fontWeight: 800, color: "#f09a8c" }}>Caught!</div>
          <div style={{ marginTop: 6, fontSize: 15 }}>
            A constable spotted you trying to steal a car at {result.place}.
          </div>
          {result.jailSeconds ? (
            <div style={{ marginTop: 4, fontSize: 13, color: "#f09a8c" }}>
              Locked up for {result.jailSeconds >= 60 ? `${Math.ceil(result.jailSeconds / 60)} minutes` : `${result.jailSeconds} seconds`}.
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
// How long a level makes you wait, in plain words.
function waitWords(secs: number) {
  if (secs >= 3600) return `${Math.round(secs / 3600)} hr`;
  return `${Math.round(secs / 60)} min`;
}

// Countdown on a button: m:ss, or h:mm:ss for the long waits.
function countdown(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const sec = secs % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

// A slim picture strip for each job. Drop art into public/images/autotheft/level-1.webp (or .jpg / .png).
function LevelBanner({ level, name, locked, unlock }: { level: number; name: string; locked: boolean; unlock: string }) {
  const [attempt, setAttempt] = useState(0);
  const files = [`level-${level}.webp`, `level-${level}.jpg`, `level-${level}.png`];
  return (
    <div
      style={{
        position: "relative",
        height: 54,
        overflow: "hidden",
        background: "linear-gradient(135deg, #2b2a24, #14130f)",
        borderBottom: "1px solid #6b5d3a",
      }}
    >
      {attempt < files.length && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/images/autotheft/${files[attempt]}`}
          alt=""
          onError={() => setAttempt((a) => a + 1)}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: locked ? 0.35 : 0.85,
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "0 8px",
          background: "linear-gradient(90deg, rgba(0,0,0,0.7), rgba(0,0,0,0.15))",
        }}
      >
        <span
          style={{
            fontFamily: "Georgia, serif",
            fontSize: 14,
            fontWeight: 700,
            color: "#f7efdb",
            textShadow: "0 1px 3px #000",
            lineHeight: 1.15,
          }}
        >
          {name}
        </span>
        <span
          style={{
            flexShrink: 0,
            fontSize: 10,
            color: locked ? "#e0a24f" : "#e4c04d",
            textShadow: "0 1px 2px #000",
            textAlign: "right",
          }}
        >
          {locked ? `Unlocks at ${unlock}` : ""}
        </span>
      </div>
    </div>
  );
}

// A bar that fills as far as the chance goes, with the 50% cap as full.
function ChanceBar({ chance }: { chance: number }) {
  const pct = Math.round(chance * 100);
  return (
    <div
      title={`${pct}% chance of success`}
      aria-label={`${pct}% chance of success`}
      style={{
        position: "relative",
        flex: 1,
        minWidth: 0,
        height: 14,
        background: "#120d09",
        border: "1px solid #55503f",
        borderRadius: 3,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: `${Math.min(100, (chance / MAX_THEFT_CHANCE) * 100)}%`,
          height: "100%",
          background: "linear-gradient(180deg, #d9b24a, #7a5a14)",
        }}
      />
      <span
        style={{
          position: "absolute",
          inset: 0,
          textAlign: "center",
          fontSize: 10,
          lineHeight: "13px",
          fontWeight: 700,
          color: "#fff",
          textShadow: "0 1px 1px #000",
        }}
      >
        {pct}%
      </span>
    </div>
  );
}
