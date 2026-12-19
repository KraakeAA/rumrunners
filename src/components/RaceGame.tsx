"use client";

import { useEffect, useRef, useState } from "react";
import { InfoButton } from "@/components/CasinoInfo";
import { holdBalance, releaseBalance } from "@/lib/balance-hold";
import { RACE_COLOURS, raceColour } from "@/lib/racetrack";
import { commas } from "@/lib/commas";

type Result = {
  error?: string;
  money?: number;
  bet?: number;
  payout?: number;
  fullPayout?: number;
  net?: number;
  pick?: string;
  winner?: string;
  takeover?: boolean;
  previousOwner?: string | null;
};

type Props = {
  cash: number;
  onCash: (cash: number) => void;
  ownerName?: string | null;
  ownerCrewColor?: string | null;
  wealth?: string | null;
  maxBet?: number;
  onPlayed?: (info: { takeover: boolean; previousOwner: string | null; payout: number; win?: number }) => void;
};

const TRACK_H = 250;
const HORSE_H = 38;
const HORSE_W = 22;
const DASH_MS = 700;
const COATS = ["#6b4423", "#4a2e18", "#8a5a2b", "#3b2414", "#7a4a22"];

// A horse seen from above, facing up, with a jockey in the given silks.
function Horse({ silk, coat, edge }: { silk: string; coat: string; edge: string }) {
  return (
    <svg viewBox="0 0 22 38" width={HORSE_W} height={HORSE_H} aria-hidden="true" style={{ display: "block", overflow: "visible", filter: "drop-shadow(2px 3px 2px rgba(0,0,0,.5))" }}>
      <path d="M11 33 q-2 3 -1 5 q1 -2 1 -3 q0 1 1 3 q1 -2 -1 -5z" fill="#1c130c" />
      <ellipse cx="11" cy="22" rx="5.6" ry="10" fill={coat} stroke="#1c130c" strokeWidth="0.6" />
      <ellipse cx="11" cy="8.5" rx="2.7" ry="6" fill={coat} stroke="#1c130c" strokeWidth="0.6" />
      <path d="M8.6 4 l-1 -3.2 l2.2 2z M13.4 4 l1 -3.2 l-2.2 2z" fill="#1c130c" />
      <path d="M4.6 15 v4 M17.4 15 v4 M4.8 26 v4 M17.2 26 v4" stroke="#1c130c" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M5.6 19 l-3 4 M16.4 19 l3 4" stroke={edge} strokeWidth="1.3" strokeLinecap="round" />
      <ellipse cx="11" cy="20.5" rx="4.4" ry="5.2" fill={silk} stroke={edge} strokeWidth="0.8" />
      <circle cx="11" cy="15.8" r="2.6" fill={silk} stroke={edge} strokeWidth="0.8" />
    </svg>
  );
}

export default function RaceGame({ cash, onCash, ownerName, ownerCrewColor, wealth, maxBet, onPlayed }: Props) {
  const limit = maxBet ?? 1_000_000_000_000_000;
  const [bet, setBet] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  // How far each horse has run, 0 (the gate) to 1 (the line), one number per colour.
  const [progress, setProgress] = useState<number[]>(() => RACE_COLOURS.map(() => 0));
  const holdUntil = useRef(0);
  const frame = useRef(0);
  const holding = () => Date.now() < holdUntil.current;

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      releaseBalance();
    },
    []
  );

  function resetRunners() {
    cancelAnimationFrame(frame.current);
    setProgress(RACE_COLOURS.map(() => 0));
  }

  function choose(key: string) {
    if (busy || holding()) return;
    setPick(key);
    setMessage("");
    setResult(null);
    resetRunners();
  }

  // Where each horse ends up: the winner on the line, the rest strung out behind it.
  function finishPositions(winner: string) {
    const others = RACE_COLOURS.filter((c) => c.key !== winner).map((c) => c.key);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    return RACE_COLOURS.map((c) => {
      if (c.key === winner) return 1;
      const place = others.indexOf(c.key);
      return 0.9 - place * 0.045 - Math.random() * 0.02;
    });
  }

  // A very short dash to the finish, then the result goes on the board.
  function dash(data: Result, onDone: () => void) {
    const targets = finishPositions(data.winner ?? "");
    const pace = RACE_COLOURS.map(() => 0.85 + Math.random() * 0.15);
    const start = performance.now();
    const step = (now: number) => {
      const t = now - start;
      const next = targets.map((end, i) => {
        const u = Math.min(1, t / (DASH_MS * pace[i]));
        return end * (1 - Math.pow(1 - u, 3));
      });
      setProgress(next);
      if (t < DASH_MS) frame.current = requestAnimationFrame(step);
      else {
        setProgress(targets);
        onDone();
      }
    };
    frame.current = requestAnimationFrame(step);
  }

  async function play() {
    if (holding() || busy) return;
    setMessage("");

    const stake = Number(bet);
    if (!Number.isSafeInteger(stake) || stake < 100) {
      setMessage("The minimum bet is £100.");
      return;
    }
    if (!pick) {
      setMessage("Choose a colour first.");
      return;
    }

    setBusy(true);
    setResult(null);
    resetRunners();
    holdBalance(4000);

    try {
      const response = await fetch("/api/game/racetrack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet: stake, colour: pick }),
      });
      const data: Result = await response.json();

      if (!response.ok) {
        releaseBalance();
        setMessage(data.error || "The game could not be played.");
        setBusy(false);
        return;
      }

      const win = data.fullPayout ?? data.payout ?? 0;
      dash(data, () => {
        setResult(data);
        if (win > 0) holdUntil.current = Date.now() + 1400;
        releaseBalance();
        if (typeof data.money === "number") onCash(data.money);
        if (onPlayed) {
          onPlayed({
            takeover: Boolean(data.takeover),
            previousOwner: data.previousOwner ?? null,
            payout: data.payout || 0,
            win,
          });
        }
        setBusy(false);
      });
    } catch {
      releaseBalance();
      setMessage("Unable to connect. Please try again.");
      setBusy(false);
    }
  }
    const won = (result?.fullPayout ?? result?.payout ?? 0) > 0;
  const pickedName = raceColour(result?.pick ?? "")?.label;
  const winnerName = raceColour(result?.winner ?? "")?.label;
  const panelBg = "radial-gradient(ellipse at 50% 30%, #1f5a3a 0%, #123a25 70%, #0c2a1a 100%)";
  const run = TRACK_H - HORSE_H - 6;
    return (
    <section
      style={{
        width: "calc(100% + 6px)",
        margin: "0 -3px",
        boxSizing: "border-box",
        overflow: "hidden",
        border: "2px solid #b9a36a",
        borderRadius: 6,
        background: panelBg,
        color: "#e8e0d4",
        boxShadow: "0 2px 12px rgba(0,0,0,.65)",
      }}
    >
      <style>{`@keyframes raceFlash { 0%, 100% { background-color: rgba(255,235,140,0); } 50% { background-color: rgba(255,235,140,.55); } }`}</style>

      <div
        style={{
          padding: "4px 8px",
          minHeight: 36,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          boxSizing: "border-box",
          background: "linear-gradient(180deg, #2a6b47, #123a25)",
          borderBottom: "2px solid #b9a36a",
        }}
      >
        <strong
          style={{
            color: "#f7efdb",
            fontFamily: "system-ui, -apple-system, Arial, sans-serif",
            fontSize: 14,
            fontWeight: 500,
            textShadow: "0 1px 2px #000",
          }}
        >
          Racetrack
        </strong>
        <InfoButton game="Racetrack" />
      </div>

      <div
        style={{
          minHeight: 21,
          padding: "3px 8px",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          fontSize: 11,
          lineHeight: 1.3,
          color: "#f7efdb",
          background: "rgba(0,0,0,.28)",
          borderBottom: "1px solid rgba(185,163,106,.55)",
        }}
      >
        {ownerName && ownerCrewColor ? (
          <span aria-hidden="true" style={{ width: 9, height: 9, flexShrink: 0, background: ownerCrewColor }} />
        ) : null}
        {ownerName ? (
          <a href={`/profile/${encodeURIComponent(ownerName)}`} style={{ color: "#f7efdb", textDecoration: "none" }}>
            {ownerName}
          </a>
        ) : (
          <span>Rumrunners</span>
        )}
      </div>

      <div
        style={{
          margin: "13px auto 14px",
          width: "95%",
          minHeight: 44,
          padding: "6px 8px",
          borderRadius: 6,
          background: "rgba(0,0,0,.35)",
          textAlign: "center",
          fontSize: 10,
          lineHeight: 1.3,
          color: "#f1e8d3",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxSizing: "border-box",
        }}
      >
        {result ? (
          won ? (
            <span>
              You picked <b>{pickedName}</b>. <b>{winnerName}</b> won. Congratulations, you won{" "}
              <b>£{(result.fullPayout ?? result.payout ?? 0).toLocaleString("en-GB")}</b>!
            </span>
          ) : (
            <span>
              You picked <b>{pickedName}</b>. <b>{winnerName}</b> won. You lost{" "}
              <b>£{(result.bet ?? 0).toLocaleString("en-GB")}</b>!
            </span>
          )
        ) : (
          <span>{pick ? `You picked ${raceColour(pick)?.label}.` : "Pick a colour and place your bet!"}</span>
        )}
      </div>

      <div
        style={{
          position: "relative",
          margin: "0 auto",
          width: "89.5%",
          height: TRACK_H,
          border: "1px solid #8a8a80",
          boxSizing: "border-box",
          boxShadow: "0 2px 10px rgba(0,0,0,.6)",
          overflow: "hidden",
          background: "repeating-linear-gradient(180deg, #3a8844 0 22px, #2e7839 22px 44px)",
          display: "grid",
          gridTemplateColumns: "repeat(10, minmax(0, 1fr))",
        }}
      >
        {RACE_COLOURS.map((c, i) => {
          const picked = pick === c.key;
          const isWinner = result?.winner === c.key;
          return (
            <div
              key={c.key}
              onClick={() => choose(c.key)}
              role="button"
              aria-label={`${c.label}, odds ${c.mult} to 1`}
              aria-pressed={picked}
              style={{
                position: "relative",
                borderLeft: i === 0 ? 0 : "1px dashed rgba(255,255,255,.28)",
                background: isWinner && result ? "rgba(255,235,140,.28)" : picked ? "linear-gradient(180deg, rgba(255,255,255,.2), rgba(255,255,255,.07))" : undefined,
                outline: picked ? "2px solid #e8341f" : "none",
                outlineOffset: -2,
                cursor: busy ? "default" : "pointer",
                animation: isWinner && won ? "raceFlash .35s ease-in-out 4" : undefined,
                touchAction: "manipulation",
              }}
            >
              {progress[i] > 0.04 && (
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "50%",
                    marginLeft: -7,
                    width: 14,
                    height: 26,
                    bottom: 6 + progress[i] * run - 24,
                    background: "radial-gradient(ellipse at 50% 0, rgba(235,220,170,.5), rgba(235,220,170,0) 70%)",
                  }}
                />
              )}
              <div
                aria-hidden="true"
                style={{ position: "absolute", left: 0, right: 0, bottom: 8, textAlign: "center", fontSize: 9, fontWeight: 700, color: "rgba(255,255,255,.55)" }}
              >
                {i + 1}
              </div>
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "50%",
                  bottom: 6 + progress[i] * run,
                  marginLeft: -HORSE_W / 2,
                }}
              >
                <Horse
                  silk={c.hex}
                  coat={COATS[i % COATS.length]}
                  edge={c.key === "black" ? "#9a9a9a" : "#14100a"}
                />
              </div>
            </div>
          );
        })}

        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            background: "radial-gradient(ellipse at 50% 40%, rgba(255,255,255,.08), rgba(0,0,0,.3) 100%)",
            boxShadow: "inset 3px 0 0 #ecece6, inset -3px 0 0 #ecece6",
            pointerEvents: "none",
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            height: 12,
            background: "repeating-conic-gradient(#f4f4f0 0 25%, #151515 0 50%) 0 0 / 12px 12px",
            pointerEvents: "none",
          }}
        />
        <div
          aria-hidden="true"
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, background: "#2b2b28", pointerEvents: "none" }}
        />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
          gap: 4,
          margin: "10px auto 0",
          width: "89.5%",
        }}
      >
        {RACE_COLOURS.map((c) => {
          const picked = pick === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => choose(c.key)}
              aria-pressed={picked}
              style={{
                height: 46,
                padding: 0,
                border: picked ? "3px solid #fff" : "1px solid rgba(0,0,0,.55)",
                borderRadius: 7,
                background: `linear-gradient(180deg, ${c.hex}, ${c.hex}dd)`,
                color: c.text,
                boxShadow: picked ? "0 0 0 2px #e8341f, 0 2px 8px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.4)" : "0 2px 5px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.35), inset 0 -8px 12px rgba(0,0,0,.18)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                lineHeight: 1.15,
                cursor: busy ? "default" : "pointer",
                boxSizing: "border-box",
                WebkitAppearance: "none",
                touchAction: "manipulation",
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 600 }}>{c.label}</span>
              <span style={{ fontSize: 12, fontWeight: 700, marginTop: 1, padding: "0 6px", borderRadius: 8, background: "rgba(0,0,0,.2)" }}>{c.mult}:1</span>
            </button>
          );
        })}
      </div>

      <div style={{ textAlign: "center", paddingTop: 11, fontSize: 13, color: "#f1e8d3" }}>£{cash.toLocaleString("en-GB")}</div>

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 6,
          padding: "10px 8px 2px",
          boxSizing: "border-box",
        }}
      >
        <span style={{ fontSize: 13, color: "#d4cab2" }}>£</span>
        <input
          type="text"
          inputMode="numeric"
          value={commas(bet)}
          onChange={(e) => setBet(e.target.value.replace(/[^0-9]/g, ""))}
          disabled={busy}
          placeholder="Bet"
          aria-label="Racetrack bet amount"
          style={{
            width: "min(52%, 200px)",
            height: 30,
            padding: "0 8px",
            background: "#f1e8d3",
            color: "#1b1b18",
            border: 0,
            borderRadius: 4,
            fontSize: 16,
            boxSizing: "border-box",
          }}
        />
        <button
          type="button"
          onClick={play}
          disabled={busy}
          style={{
            padding: "0 8px",
            height: 20,
            borderRadius: 12,
            background: "#3b82f6",
            color: "#fff",
            fontWeight: 400,
            border: "2px solid #cfe0ff",
            fontSize: 13,
            whiteSpace: "nowrap",
            cursor: busy ? "wait" : "pointer",
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? "…" : "Bet!"}
        </button>
      </div>

      <div style={{ textAlign: "center", fontSize: 11, lineHeight: 1.4, color: "#f1e8d3", padding: "1px 8px 8px" }}>
        <div>
          <b>Maximum bet:</b> {limit >= 1_000_000_000_000_000 ? "No limit" : `£${limit.toLocaleString("en-GB")}`}
        </div>
        {wealth ? (
          <div>
            <b>Wealth:</b> {wealth}
          </div>
        ) : null}
      </div>

      {message && (
        <div
          style={{
            margin: "0 auto 8px",
            width: "89.5%",
            boxSizing: "border-box",
            padding: "5px 8px",
            background: "#6a2a2a",
            border: "2px solid #b3403a",
            color: "#fff",
            textAlign: "center",
            fontSize: 13,
          }}
        >
          {message}
        </div>
      )}
    </section>
  );
}
