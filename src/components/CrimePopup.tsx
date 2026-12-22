"use client";

import { useEffect, useRef, useState } from "react";
import { useIsApp } from "@/lib/useIsApp";

export type CrimeOutcome = {
  crimeName: string;
  displayName?: string;
  label: string;
  tier: string;
  sceneTitle: string;
  setup: string;
  result: string;
  success: boolean;
  cashChange: number;
  xpGained: number;
  leveledUp: boolean;
  rank: string;
  jailSeconds: number;
};

const COLOURS: Record<string, string> = {
  perfect: "#e4c04d",
  clean: "#7fe08f",
  messy: "#d9a441",
  backed_off: "#b7ad93",
  got_away: "#e0a07f",
  caught: "#e06b5e"
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const SHOW_MS = 6000;

// The small box that pops up after a job: what happened and whether it worked.
function WebPopup({ outcome, onClose }: { outcome: CrimeOutcome; onClose: () => void }) {
  const [running, setRunning] = useState(false);
  // Kept in a ref so the page re-drawing (energy ticks, balance checks) never restarts the timer.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const colour = COLOURS[outcome.tier] ?? (outcome.success ? "#7fe08f" : "#e06b5e");
  const good = outcome.success;

  useEffect(() => {
    const start = window.setTimeout(() => setRunning(true), 60);
    const end = window.setTimeout(() => closeRef.current(), SHOW_MS);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
    };
  }, [outcome]);

  const fined = outcome.cashChange < 0;
  const hasMoney = outcome.cashChange !== 0;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-label={outcome.label}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(0, 0, 0, 0.45)"
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 270,
          background: "#1a221e",
          border: "1px solid #6b5d3a",
          borderTop: `2px solid ${colour}`,
          boxShadow: "0 6px 22px rgba(0,0,0,0.7)",
          overflow: "hidden"
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 8px",
            borderBottom: "1px solid #3a3320"
          }}
        >
          <span
            style={{
              flex: 1,
              fontFamily: "Georgia, serif",
              fontSize: 12,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: colour
            }}
          >
            {outcome.label}
          </span>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{ background: "none", border: 0, color: "#8f8670", fontSize: 15, lineHeight: 1, cursor: "pointer", padding: 0 }}
          >
            ×
          </button>
        </div>

        <div style={{ padding: "6px 8px" }}>
          <div style={{ fontSize: 9, color: "#8f8670", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 2 }}>
            {outcome.displayName ?? outcome.crimeName}
          </div>
          <p style={{ margin: "0 0 6px", color: "#e0d7bf", fontSize: 12, lineHeight: 1.35 }}>{outcome.result}</p>

          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              padding: "3px 6px",
              borderTop: "1px solid #3a3320",
              borderBottom: "1px solid #3a3320"
            }}
          >
            <span style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: good ? "#7fc48a" : "#d9877a" }}>
              {good ? "Successful" : "Failed"}
            </span>
            {hasMoney && (
              <span style={{ fontSize: 13, fontWeight: 600, color: fined ? "#f09a8c" : "#8fdf9a" }}>
                {fined ? `−${gbp(Math.abs(outcome.cashChange))}` : `+${gbp(outcome.cashChange)}`}
              </span>
            )}
          </div>

          {outcome.jailSeconds > 0 && (
            <div style={{ marginTop: 5, fontSize: 11, color: "#f09a8c" }}>
              Jailed for {outcome.jailSeconds >= 60 ? `${Math.ceil(outcome.jailSeconds / 60)} min` : `${outcome.jailSeconds} sec`}
            </div>
          )}
        </div>

        <div style={{ height: 2, background: "#0e1411" }}>
          <div
            style={{
              height: "100%",
              width: running ? "0%" : "100%",
              background: colour,
              transition: `width ${SHOW_MS}ms linear`
            }}
          />
        </div>
      </div>
    </div>
  );
}
// App only: the same result as a card in the middle of the screen, tinted by how the job went.
const JAIL_COLOUR = "#9fb4d0";
const ICON_OK = "M5 12.500l4.500 4.500L19 7.500";
const ICON_BAD = "M6 6l12 12M18 6L6 18";
const ICON_JAIL = "M6 3v18M12 3v18M18 3v18M3 7h18M3 17h18";

function jailText(sec: number) {
  if (sec >= 3600) return `${Math.floor(sec / 3600)}h ${Math.ceil((sec % 3600) / 60)}m`;
  if (sec >= 60) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  return `${sec}s`;
}

function AppPopup({ outcome, onClose }: { outcome: CrimeOutcome; onClose: () => void }) {
  const [running, setRunning] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const jailed = outcome.jailSeconds > 0;
  const good = outcome.success;
  const accent = jailed ? JAIL_COLOUR : COLOURS[outcome.tier] ?? (good ? "#7fe08f" : "#e06b5e");
  const fined = outcome.cashChange < 0;
  const hasMoney = outcome.cashChange !== 0;

  useEffect(() => {
    const start = window.setTimeout(() => setRunning(true), 60);
    const end = window.setTimeout(() => closeRef.current(), SHOW_MS);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
    };
  }, [outcome]);

  // The big figure: the cash, or the jail time when there was no cash.
  const big = hasMoney ? `${fined ? "−" : "+"}${gbp(Math.abs(outcome.cashChange))}` : jailed ? jailText(outcome.jailSeconds) : gbp(0);
  const bigLabel = hasMoney ? (fined ? "Fined" : "Cash") : jailed ? "Jail time" : "Cash";
  const bigColour = jailed && !hasMoney ? accent : fined ? "#f09a8c" : good ? "#a8f0b4" : "#f2a89e";

  const chips: { v: string; l: string }[] = [];
  if (outcome.leveledUp && outcome.rank) chips.push({ v: outcome.rank, l: "Rank up" });
  if (jailed && hasMoney) chips.push({ v: jailText(outcome.jailSeconds), l: "Jail time" });

  const sans = "Arial, Helvetica, sans-serif";

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-label={outcome.label}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        background: "rgba(0, 0, 0, 0.62)"
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 292,
          boxSizing: "border-box",
          border: `2px solid ${accent}`,
          borderRadius: 22,
          background: `radial-gradient(ellipse at 50% 0, ${accent}45 0, #121712 50%, #070907 100%)`,
          boxShadow: `0 0 30px ${accent}55, 0 10px 30px rgba(0,0,0,0.7)`,
          padding: "0 14px 12px",
          overflow: "hidden",
          fontFamily: "Georgia, 'Times New Roman', serif",
          color: "#f1e8d3"
        }}
      >
        <div style={{ position: "absolute", inset: 4, border: `1px solid ${accent}55`, borderRadius: 18, pointerEvents: "none" }} />
        <div
          style={{
            position: "absolute",
            top: -30,
            left: -50,
            width: 90,
            height: 220,
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.09), transparent)",
            transform: "rotate(22deg)",
            pointerEvents: "none"
          }}
        />
        <div
          style={{
            position: "relative",
            top: 12,
            width: 48,
            height: 48,
            margin: "0 auto",
            borderRadius: "50%",
            border: `2px solid ${accent}`,
            background: `radial-gradient(circle at 35% 25%, #fff 0, ${accent} 58%, #1a1408 135%)`,
            boxShadow: `0 0 14px ${accent}77`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#10140f"
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={jailed ? ICON_JAIL : good ? ICON_OK : ICON_BAD} />
          </svg>
        </div>
        <div style={{ position: "relative", textAlign: "center", marginTop: 18, fontSize: 19, letterSpacing: 4, textTransform: "uppercase", color: accent, textShadow: "0 1px 3px #000" }}>
          {outcome.label}
        </div>
        <div style={{ position: "relative", textAlign: "center", marginTop: 2, fontFamily: sans, fontSize: 10, letterSpacing: 1.8, textTransform: "uppercase", color: "#a9a08a" }}>
          {outcome.displayName ?? outcome.crimeName}
        </div>
        <div style={{ position: "relative", height: 1, margin: "9px 18px 0", background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
        <p style={{ position: "relative", margin: "8px 0 0", textAlign: "center", fontSize: 13, lineHeight: 1.4, color: "#e8dcb8" }}>{outcome.result}</p>
        <div
          style={{
            position: "relative",
            textAlign: "center",
            marginTop: 10,
            fontSize: 34,
            lineHeight: 1,
            color: bigColour,
            textShadow: `0 2px 3px #000, 0 0 16px ${accent}66`,
            overflowWrap: "anywhere"
          }}
        >
          {big}
        </div>
        <div style={{ position: "relative", textAlign: "center", marginTop: 3, fontFamily: sans, fontSize: 9.5, letterSpacing: 2, textTransform: "uppercase", color: "#a9a08a" }}>
          {bigLabel}
        </div>
        {chips.length > 0 && (
          <div style={{ position: "relative", display: "flex", gap: 6, marginTop: 10 }}>
            {chips.map((c) => (
              <div key={c.l} style={{ flex: 1, minWidth: 0, border: `1px solid ${accent}44`, borderRadius: 10, background: "rgba(0,0,0,0.35)", padding: "5px 4px", textAlign: "center" }}>
                <div style={{ fontSize: 14, color: "#f7efdb", overflowWrap: "anywhere" }}>{c.v}</div>
                <div style={{ fontFamily: sans, fontSize: 9, letterSpacing: 1.5, textTransform: "uppercase", color: "#a9a08a" }}>{c.l}</div>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          style={{
            position: "relative",
            display: "block",
            width: "100%",
            height: 34,
            marginTop: 11,
            borderRadius: 99,
            border: "1px solid #f0d27a",
            background: "linear-gradient(180deg, #a8893f, #5a4620)",
            boxShadow: "0 2px 6px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.25)",
            color: "#fff8e0",
            fontFamily: "inherit",
            fontSize: 13,
            letterSpacing: 1.5,
            textTransform: "uppercase",
            cursor: "pointer"
          }}
        >
          Continue
        </button>
        <div style={{ height: 3, background: "#0b100d", margin: "11px -14px -12px" }}>
          <div style={{ height: "100%", width: running ? "0%" : "100%", background: accent, transition: `width ${SHOW_MS}ms linear` }} />
        </div>
      </div>
    </div>
  );
}

export default function CrimePopup({ outcome, onClose }: { outcome: CrimeOutcome; onClose: () => void }) {
  const isApp = useIsApp();
  return isApp ? <AppPopup outcome={outcome} onClose={onClose} /> : <WebPopup outcome={outcome} onClose={onClose} />;
}
