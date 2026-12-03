"use client";

import { useRef, useState } from "react";
import { InfoButton } from "@/components/CasinoInfo";
import { RACE_COLOURS, raceColour } from "@/lib/racetrack";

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

export default function RaceGame({ cash, onCash, ownerName, ownerCrewColor, wealth, maxBet, onPlayed }: Props) {
  const limit = maxBet ?? 2_000_000_000;
  const [bet, setBet] = useState("10");
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  // After a win the board is held for a moment so the win can be seen.
  const holdUntil = useRef(0);
  const holding = () => Date.now() < holdUntil.current;

  function choose(key: string) {
    if (busy || holding()) return;
    setPick(key);
    setMessage("");
    setResult(null);
  }

  async function play() {
    if (holding()) return;
    setMessage("");

    const stake = Number(bet);
    if (!Number.isSafeInteger(stake) || stake < 1) {
      setMessage("Enter a valid whole-number stake.");
      return;
    }
    if (!pick) {
      setMessage("Choose a colour first.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/game/racetrack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet: stake, colour: pick }),
      });
      const data: Result = await response.json();

      if (!response.ok) {
        setMessage(data.error || "The game could not be played.");
      } else {
        setResult(data);
        if ((data.fullPayout ?? data.payout ?? 0) > 0) holdUntil.current = Date.now() + 1400;
        if (typeof data.money === "number") onCash(data.money);
        if (onPlayed) {
          onPlayed({
            takeover: Boolean(data.takeover),
            previousOwner: data.previousOwner ?? null,
            payout: data.payout || 0,
            win: data.fullPayout ?? data.payout ?? 0,
          });
        }
      }
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const won = (result?.fullPayout ?? result?.payout ?? 0) > 0;
  const pickedName = raceColour(result?.pick ?? "")?.label;
  const winnerName = raceColour(result?.winner ?? "")?.label;
  const panelBg = "radial-gradient(ellipse at 50% 30%, #1f5a3a 0%, #123a25 70%, #0c2a1a 100%)";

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
      <style>{`@keyframes raceFlash { 0%, 100% { box-shadow: 0 0 0 rgba(255,235,140,0); filter: brightness(1); } 50% { box-shadow: 0 0 12px 3px rgba(255,235,140,.95); filter: brightness(1.35); } }`}</style>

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
              You picked <b>{pickedName}</b> and <b>{winnerName}</b> won. Congratulations, you won{" "}
              <b>£{(result.fullPayout ?? result.payout ?? 0).toLocaleString("en-GB")}</b>!
            </span>
          ) : (
            <span>
              You picked <b>{pickedName}</b> but <b>{winnerName}</b> won!
            </span>
          )
        ) : (
          <span>{pick ? `You picked ${raceColour(pick)?.label}. Place your bet!` : "Pick a colour and place your bet!"}</span>
        )}
      </div>

      <div
        style={{
          margin: "0 auto",
          width: "89.5%",
          border: "1px solid #8a8a80",
          boxSizing: "border-box",
          boxShadow: "0 2px 10px rgba(0,0,0,.6)",
          background: "#5a5a55",
        }}
      >
        {RACE_COLOURS.map((c, i) => {
          const picked = pick === c.key;
          const isWinner = result?.winner === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => choose(c.key)}
              aria-pressed={picked}
              aria-label={`${c.label}, pays ${c.mult} times`}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr auto",
                alignItems: "center",
                width: "100%",
                height: 30,
                padding: 0,
                margin: 0,
                border: 0,
                borderTop: i === 0 ? 0 : "1px solid #8a8a80",
                background: "#3d3d39",
                color: "#f1e8d3",
                fontSize: 12,
                textAlign: "left",
                cursor: busy ? "default" : "pointer",
                boxSizing: "border-box",
                WebkitAppearance: "none",
                touchAction: "manipulation",
                outline: picked ? "2px solid #e8341f" : "none",
                outlineOffset: -2,
                animation: isWinner && won ? "raceFlash .35s ease-in-out 4" : undefined,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", height: "100%" }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: "42%",
                    height: "100%",
                    flexShrink: 0,
                    background: c.hex,
                    color: c.text,
                    display: "flex",
                    alignItems: "center",
                    paddingLeft: 10,
                    fontWeight: 600,
                    boxSizing: "border-box",
                  }}
                >
                  {c.label}
                </span>
                <span style={{ paddingLeft: 10 }}>
                  {isWinner ? <b style={{ color: "#ffe08a" }}>Winner</b> : picked ? <span style={{ color: "#ff9b8f" }}>Your pick</span> : null}
                </span>
              </span>
              <span style={{ paddingRight: 10, color: "#d4cab2" }}>pays x{c.mult}</span>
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
          type="number"
          inputMode="numeric"
          min="1"
          step="1"
          value={bet}
          onChange={(e) => setBet(e.target.value)}
          disabled={busy}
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
          <b>Maximum bet:</b> {limit >= 2_000_000_000 ? "No limit" : `£${limit.toLocaleString("en-GB")}`}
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
