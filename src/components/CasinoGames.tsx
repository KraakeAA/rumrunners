"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { InfoButton, OwnerBar } from "@/components/CasinoInfo";

type Result = {
  error?: string;
  money?: number;
  bet?: number;
  payout?: number;
  fullPayout?: number;
  net?: number;
  drawn?: number[];
  matches?: number;
  multiplier?: number;
  reels?: string[];
  combination?: string;
  takeover?: boolean;
  previousOwner?: string | null;
  city?: string;
};

type Props = {
  game: "Keno" | "Slots";
  cash: number;
  onCash: (cash: number) => void;
  ownerName?: string | null;
  ownerCrewColor?: string | null;
  wealth?: string | null;
  maxBet?: number;
  onPlayed?: (info: { takeover: boolean; previousOwner: string | null; payout: number; win?: number }) => void;
};

export default function CasinoGames({
  game,
  cash,
  onCash,
  ownerName,
  ownerCrewColor,
  wealth,
  maxBet,
  onPlayed,
}: Props) {
  const limit = maxBet ?? 2_000_000_000;
  const [bet, setBet] = useState("10");
  const [selected, setSelected] = useState<number[]>([]);
  const [savedSets, setSavedSets] = useState<number[][]>([]);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("rr-keno-sets");
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        setSavedSets(parsed.filter((x) => Array.isArray(x) && x.length === 10).slice(0, 12));
      }
    } catch {
      /* no saved sets */
    }
  }, []);
  const [editSets, setEditSets] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  // Slots: how many reels have stopped, the final reels, and a ticker that makes the spinning ones flicker.
  const [stopped, setStopped] = useState(3);
  const [finalReels, setFinalReels] = useState<string[] | null>(null);
  const [spinTick, setSpinTick] = useState(0);
  // After a Keno win the board is held for a moment so the win can be seen; taps do nothing until then.
  const holdUntil = useRef(0);
  const holding = () => Date.now() < holdUntil.current;
  useEffect(() => {
    if (game !== "Slots" || !busy) return;
    const t = window.setInterval(() => setSpinTick((n) => n + 1), 90);
    return () => window.clearInterval(t);
  }, [game, busy]);

  const numbers = useMemo(
    () => Array.from({ length: 80 }, (_, i) => i + 1),
    []
  );

  function storeSets(sets: number[][]) {
    setSavedSets(sets);
    try {
      window.localStorage.setItem("rr-keno-sets", JSON.stringify(sets));
    } catch {
      /* not saved this time */
    }
  }

  function toggleNumber(number: number) {
    if (busy || holding()) return;

    setMessage("");

    setSelected((current) =>
      current.includes(number)
        ? current.filter((n) => n !== number)
        : current.length < 10
          ? [...current, number]
          : current
    );
  }

  function clearNumbers() {
    if (busy || holding()) return;
    setSelected([]);
    setResult(null);
    setMessage("");
  }

  function quickPick() {
    if (busy || holding()) return;
    const pool = Array.from({ length: 80 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setSelected(pool.slice(0, 10).sort((x, y) => x - y));
    setResult(null);
    setMessage("");
  }

  function saveNumbers() {
    if (selected.length !== 10) {
      setMessage("Choose exactly 10 numbers before saving.");
      return;
    }

    const sorted = [...selected].sort((x, y) => x - y);
    if (savedSets.some((set) => set.join(",") === sorted.join(","))) {
      setMessage("You have already saved that set.");
      return;
    }
    if (savedSets.length >= 12) {
      setMessage("You can only keep 12 saved sets. Delete one first.");
      return;
    }

    storeSets([...savedSets, sorted]);
    setMessage("Your numbers have been saved.");
  }

  function loadSet(set: number[]) {
    if (busy || holding()) return;
    setSelected([...set]);
    setResult(null);
    setMessage("");
  }

  async function play() {
    if (holding()) return;
    setMessage("");
    setResult(null);

    const stake = Number(bet);

    if (!Number.isSafeInteger(stake) || stake < 1) {
      setMessage("Enter a valid whole-number stake.");
      return;
    }

    if (game === "Keno" && selected.length !== 10) {
      setMessage("Choose exactly 10 numbers.");
      return;
    }

    setBusy(true);
    const startedAt = Date.now();
    if (game === "Slots") {
      setStopped(0);
      setFinalReels(null);
    }

    try {
      const response = await fetch(`/api/game/${game.toLowerCase()}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          game === "Keno"
            ? { bet: stake, selected }
            : { bet: stake }
        ),
      });

      const data: Result = await response.json();

      if (!response.ok) {
        setMessage(data.error || "The game could not be played.");
        setStopped(3);
      } else {
        if (game === "Slots") {
          // Let the reels spin for a moment, then stop them one at a time.
          const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
          await wait(Math.max(0, 900 - (Date.now() - startedAt)));
          setFinalReels(data.reels || null);
          for (let i = 1; i <= 3; i++) {
            setStopped(i);
            await wait(320);
          }
        }
        setResult(data);
        if (game === "Keno" && (data.fullPayout ?? data.payout ?? 0) > 0) {
          holdUntil.current = Date.now() + 2200;
        }

        if (typeof data.money === "number") {
          onCash(data.money);
        }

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

  if (game === "Keno") {
    const drawn = result?.drawn || [];
    const matchCount = result?.matches ?? 0;
    const won = (result?.fullPayout ?? result?.payout ?? 0) > 0;
    const panelBg = "radial-gradient(ellipse at 50% 30%, #1f5a3a 0%, #123a25 70%, #0c2a1a 100%)";
    const insetBg = "rgba(0,0,0,.35)";

    const outlineButton: React.CSSProperties = {
      padding: "2px 8px",
      border: 0,
      borderRadius: 8,
      background: "linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f)",
      boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5)",
      color: "#fff",
      textShadow: "0 1px 2px rgba(0,0,0,.6)",
      fontWeight: 700,
      fontSize: 11,
      lineHeight: 1.2,
      cursor: busy ? "default" : "pointer",
      WebkitAppearance: "none",
    };

    return (
      <section
        style={{
          width: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
          border: "2px solid #b9a36a",
          borderRadius: 6,
          background: panelBg,
          color: "#e8e0d4",
        }}
      >
        <style>{`@keyframes kenoFlash { 0%, 100% { background: #9a22f0; box-shadow: 0 0 0 rgba(200,120,255,0); } 50% { background: #d98bff; box-shadow: 0 0 10px 3px rgba(222,150,255,.9); } }`}</style>
        <div
          style={{
            padding: "4px 8px",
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
              fontFamily: "Georgia, serif",
              fontSize: 13,
              fontWeight: 700,
              textShadow: "0 1px 2px #000",
            }}
          >
            Keno
          </strong>
          <InfoButton game="Keno" />
        </div>

        <OwnerBar ownerName={ownerName} crewColor={ownerCrewColor} />

        <div
          style={{
            margin: "5px auto 4px",
            width: "89%",
            minHeight: 22,
            padding: "3px 6px",
            borderRadius: 6,
            background: insetBg,
            textAlign: "center",
            fontSize: 12,
            lineHeight: 1.3,
            color: "#f1e8d3",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxSizing: "border-box",
          }}
        >
          {result ? (
            (result.fullPayout ?? result.payout ?? 0) > 0 ? (
              <span>
                You matched <b>{matchCount}</b> numbers and won{" "}
                <b>£{(result.fullPayout ?? result.payout ?? 0).toLocaleString("en-GB")}</b>!
              </span>
            ) : (
              <span>
                You matched <b>{matchCount}</b> numbers, no win.
              </span>
            )
          ) : (
            <span style={{ color: "#cfe3d4" }}>Picked <b>{selected.length}</b>/10</span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(10, minmax(0, 1fr))",
            gap: 0,
            margin: "0 auto",
            width: "89%",
            border: "1px solid #8a8a80",
            boxSizing: "border-box",
          }}
        >
          {numbers.map((number) => {
            const isSelected = selected.includes(number);
                      const isDrawn = drawn.includes(number);
            const isMatch = isSelected && isDrawn;

            let background = "#5a5a55";
            let color = "#cfc9bb";

            if (isSelected) {
              background = "#e8341f";
              color = "#fff";
            }
            if (isDrawn && !isSelected) {
              background = "#0a0adf";
              color = "#fff";
            }
            if (isMatch) {
              background = "#9a22f0";
              color = "#fff";
            }

            return (
              <button
                key={number}
                type="button"
                onClick={() => toggleNumber(number)}
                disabled={busy}
                aria-label={`Number ${number}`}
                style={{
                  minWidth: 0,
                  width: "100%",
                  aspectRatio: "1 / 1",
                  padding: 0,
                  margin: 0,
                  borderRadius: 0,
                  border: "1px solid #8a8a80",
                  background,
                  color,
                  fontSize: "clamp(10px, 3.4vw, 15px)",
                  fontWeight: 400,
                  lineHeight: 1,
                  display: "grid",
                  placeItems: "center",
                  cursor: busy ? "default" : "pointer",
                  boxSizing: "border-box",
                  WebkitAppearance: "none",
                  touchAction: "manipulation",
                  animation: isMatch && won ? "kenoFlash .6s ease-in-out 4" : undefined,
                }}
              >
                {number}
              </button>
            );
          })}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "start",
            gap: 5,
            margin: "4px auto 0",
            width: "89%",
          }}
        >
          <div style={{ justifySelf: "start" }}>
            <button type="button" onClick={clearNumbers} disabled={busy} style={outlineButton}>
              Clear!
            </button>
          </div>

          <div style={{ textAlign: "center", display: "grid", gap: 3, justifyItems: "center" }}>
            <button type="button" onClick={quickPick} disabled={busy} style={outlineButton}>
              Quick pick
            </button>
            <span style={{ fontSize: 13, color: "#f1e8d3", whiteSpace: "nowrap" }}>£{cash.toLocaleString("en-GB")}</span>
          </div>

          <div style={{ justifySelf: "end" }}>
            <button type="button" onClick={saveNumbers} disabled={busy} style={outlineButton}>
              Save!
            </button>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 6,
            padding: "5px 8px 2px",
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
            aria-label="Keno bet amount"
            style={{
              width: "min(52%, 200px)",
              height: 28,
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
              padding: "0 12px",
              height: 24,
              borderRadius: 8,
              background: "linear-gradient(180deg, #e9937f, #d9532a 55%, #c2431f)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 2px 4px rgba(0,0,0,.5)",
              color: "#fff",
              textShadow: "0 1px 2px rgba(0,0,0,.6)",
              fontWeight: 700,
              border: 0,
              fontSize: 13,
              whiteSpace: "nowrap",
              cursor: busy ? "wait" : "pointer",
              opacity: busy ? 0.7 : 1,
            }}
          >
            {busy ? "…" : "Bet!"}
          </button>
        </div>

        <div style={{ textAlign: "center", fontSize: 11, lineHeight: 1.4, color: "#f1e8d3", padding: "1px 8px 5px" }}>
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
              width: "89%",
              boxSizing: "border-box",
              padding: "5px 8px",
              background: "#6a2a2a",
              border: "2px solid #b3403a",
              color: "#fff",
              borderRadius: 0,
              textAlign: "center",
              fontSize: 13,
            }}
          >
            {message}
          </div>
        )}

        <div style={{ margin: "0 auto 6px", width: "89%", boxSizing: "border-box", padding: "4px 6px 6px", borderRadius: 6, background: insetBg }}>
          <div style={{ fontSize: 11, marginBottom: 4 }}>
            <b>Saved Sets</b>{" "}
            <button
              type="button"
              onClick={() => setEditSets((e) => !e)}
              style={{ background: "none", border: 0, padding: 0, color: "#d9b45f", fontSize: 12, cursor: "pointer" }}
            >
              ({editSets ? "Done" : "Edit"})
            </button>
          </div>

          {savedSets.length === 0 ? (
            <div style={{ fontSize: 11, color: "#b7ad93" }}>No saved sets</div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
              {savedSets.map((set, idx) => (
                <div key={set.join("-")} style={{ position: "relative" }}>
                  <button
                    type="button"
                    onClick={() => (editSets ? storeSets(savedSets.filter((_, i) => i !== idx)) : loadSet(set))}
                    aria-label={editSets ? "Delete this set" : "Use this set"}
                    style={{
                      width: "100%",
                      padding: 0,
                      border: "1px solid #8a8a80",
                      background: "#5a5a55",
                      display: "grid",
                      gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                      cursor: "pointer",
                      WebkitAppearance: "none",
                    }}
                  >
                    {set.map((n) => (
                      <span
                        key={n}
                        style={{
                          fontSize: "clamp(9px, 3vw, 13px)",
                          lineHeight: 1.3,
                          color: "#e8e0d4",
                          textAlign: "center",
                          border: "1px solid #8a8a80",
                          padding: "1px 0",
                        }}
                      >
                        {n}
                      </span>
                    ))}
                  </button>
                  {editSets && (
                    <span
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        top: -6,
                        right: -6,
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        background: "#c0392b",
                        color: "#fff",
                        fontSize: 11,
                        lineHeight: "16px",
                        textAlign: "center",
                        pointerEvents: "none",
                      }}
                    >
                      ×
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  const slotSymbols: Record<string, { src: string; alt: string }> = {
    "7": {
      src: "/seven.png",
      alt: "Lucky seven",
    },
    BAR: {
      src: "/bar-rum.png",
      alt: "BAR with rum bottle",
    },
    "🍒": {
      src: "/cherries.png",
      alt: "Cherries",
    },
    "🍊": {
      src: "/orange.png",
      alt: "Orange",
    },
  };

  function getSlotArtwork(symbol: string) {
    const key = symbol.trim();
    const normalised = key.toLowerCase();

    if (
      key === "7" ||
      normalised === "seven" ||
      normalised === "777"
    ) {
      return slotSymbols["7"];
    }

    if (key === "BAR" || normalised === "bar") {
      return slotSymbols.BAR;
    }

    if (
      key === "🍒" ||
      normalised === "cherries" ||
      normalised === "cherry"
    ) {
      return slotSymbols["🍒"];
    }

    if (
      key === "🍊" ||
      normalised === "orange" ||
      normalised === "oranges"
    ) {
      return slotSymbols["🍊"];
    }

    return slotSymbols["7"];
  }

  const SPIN_SYMBOLS = ["7", "BAR", "🍒", "🍊"];
  const restingReels = finalReels || result?.reels || ["7", "BAR", "🍒"];
  const reels = [0, 1, 2].map((i) =>
    busy && i >= stopped
      ? SPIN_SYMBOLS[(spinTick + i * 3 + (i === 1 ? 1 : 0)) % SPIN_SYMBOLS.length]
          : restingReels[i] ?? "7"
  );
  const slotWin = result?.fullPayout ?? result?.payout ?? 0;
  const slotWon = Boolean(result && !busy && slotWin > 0);
  const chips: { label: string; value: number }[] = [
    { label: "£100", value: 100 },
    { label: "£1k", value: 1000 },
    { label: "£10k", value: 10000 },
    { label: "£100k", value: 100000 },
  ];
  const maxStake = Math.max(1, Math.min(limit, cash));

  return (
    <section
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "4px 0 8px",
        boxSizing: "border-box",
        background: "transparent",
        color: "#f2eadb",
      }}
    >
      <div
        style={{
          width: "min(100%, 300px)",
          overflow: "hidden",
          border: "2px solid #b0904a",
          borderRadius: 6,
          background: "linear-gradient(160deg, #665033 0%, #49351f 40%, #2c1e10 100%)",
          boxShadow: slotWon
            ? "0 0 16px #e4c04d99, 0 3px 10px #0008, inset 0 0 0 1px #80643e"
            : "0 3px 10px #0008, inset 0 0 0 1px #80643e",
        }}
      >
        {/* Machine header */}
        <div
          style={{
            minHeight: 24,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2px 8px",
            boxSizing: "border-box",
            borderBottom: "2px solid #c1a16b",
            background: "linear-gradient(180deg, #a18459 0%, #80613d 30%, #594027 68%, #382617 100%)",
            color: "#f4dfb7",
            fontFamily: "Georgia, serif",
            fontSize: 13,
            letterSpacing: 0.5,
            textShadow: "0 1px 3px #000",
            position: "relative",
          }}
        >
          Slot Machines
          <InfoButton game="Slots" />
        </div>
        <OwnerBar ownerName={ownerName} crewColor={ownerCrewColor} />

        {/* Reel window */}
        <div
          style={{
            position: "relative",
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 3,
            padding: 3,
            background: "linear-gradient(180deg, #c6a979, #94744b 55%, #62472b)",
            borderTop: "2px solid #b0904a",
            borderBottom: "2px solid #b0904a",
          }}
        >
          {reels.map((symbol, index) => {
            const artwork = getSlotArtwork(symbol);
            const spinning = busy && index >= stopped;
            return (
              <div
                key={index}
                style={{
                  height: "clamp(46px, 14vw, 60px)",
                  minWidth: 0,
                  background: spinning
                    ? "linear-gradient(180deg, #e9dcc0, #fffaf0 50%, #e9dcc0)"
                    : "#fffaf0",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 3,
                  boxSizing: "border-box",
                  border: "1px solid #d8c49f",
                  boxShadow: "inset 0 0 8px #9b8157, inset 0 6px 8px -6px #0006, inset 0 -6px 8px -6px #0006",
                  overflow: "hidden",
                }}
              >
                <img
                  src={artwork.src}
                  alt={artwork.alt}
                  style={{
                    display: "block",
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    filter: spinning ? "blur(1.5px)" : "none",
                    transform: spinning ? "translateY(" + (spinTick % 2 === 0 ? "-3px" : "3px") + ")" : "none",
                  }}
                />
              </div>
            );
          })}
          {/* Pay line */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 2,
              right: 2,
              top: "50%",
              height: 2,
              background: slotWon ? "#e4c04d" : "#8a1f1f88",
              pointerEvents: "none",
            }}
          />
        </div>

        {/* Win or no-win message */}
        <div
          aria-live="polite"
          style={{
            minHeight: 22,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "3px 5px",
            boxSizing: "border-box",
            background: slotWon
              ? "linear-gradient(180deg, #61764f, #405638)"
              : "linear-gradient(180deg, #80613c, #584027)",
            borderBottom: "2px solid #b0904a",
            color: "#f4e6c7",
            textAlign: "center",
            fontSize: slotWon ? 13 : 12,
            fontWeight: 700,
            lineHeight: 1.3,
            textShadow: "0 1px 2px #0008",
          }}
        >
          {busy
            ? "Spinning…"
            : result
              ? slotWon
                ? `You won £${slotWin.toLocaleString("en-GB")}!`
                : `You lost £${(result.bet ?? (Number(bet) || 0)).toLocaleString("en-GB")}`
              : "Place your bet"}
        </div>

        {/* Controls */}
        <div
          style={{
            padding: "6px 8px 8px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 5,
            boxSizing: "border-box",
            background:
              "linear-gradient(145deg, #70583b 0%, #5b452d 25%, #493520 55%, #352516 80%, #291b10 100%)",
            boxShadow: "inset 0 2px 8px #c4a16b33, inset 0 -5px 12px #120b05aa",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%" }}>
            <span style={{ fontSize: 18, lineHeight: 1, color: "#f0d7a5", textShadow: "0 1px 3px #000" }}>£</span>
            <input
              type="number"
              min="1"
              max="2000000000"
              step="1"
              value={bet}
              onChange={(e) => setBet(e.target.value)}
              disabled={busy}
              aria-label="Slot machine bet amount"
              style={{
                width: 110,
                maxWidth: "50%",
                height: 28,
                padding: "5px 8px",
                border: "2px solid #c4a675",
                borderRadius: 7,
                background: "#f7f4ed",
                color: "#17120c",
                fontSize: 16,
                textAlign: "center",
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* Quick stakes */}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 5 }}>
            {chips.map((c) => (
              <button
                key={c.value}
                type="button"
                disabled={busy}
                onClick={() => setBet(String(c.value))}
                style={{
                  padding: "2px 8px",
                  border: "1px solid #c4a675",
                  borderRadius: 12,
                  background: bet === String(c.value) ? "#c4a675" : "#00000055",
                  color: bet === String(c.value) ? "#17120c" : "#f4dfb7",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {c.label}
              </button>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={() => setBet(String(maxStake))}
              style={{
                padding: "2px 8px",
                border: "1px solid #c4a675",
                borderRadius: 12,
                background: "#00000055",
                color: "#f4dfb7",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              Max
            </button>
          </div>

          <button
            type="button"
            onClick={play}
            disabled={busy}
            style={{
              width: "min(100%, 200px)",
              minHeight: 30,
              padding: "3px 14px",
              borderRadius: 24,
              border: "2px solid #c5b18c",
              background: "linear-gradient(180deg, #f1f1ed 0%, #c9c5bc 52%, #99958d 100%)",
              color: "#17130e",
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: 0.5,
              boxShadow: "0 2px 3px #100d09",
              cursor: busy ? "wait" : "pointer",
              opacity: busy ? 0.75 : 1,
            }}
          >
            {busy ? "Spinning…" : "Pull Handle"}
          </button>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              fontSize: 12,
              color: "#f7efdb",
              whiteSpace: "nowrap",
              textShadow: "0 1px 2px #000",
            }}
          >
            <span aria-hidden="true">💵</span>
            £{cash.toLocaleString("en-GB")}
          </div>

          {message && (
            <div
              role="alert"
              style={{
                width: "100%",
                padding: 8,
                boxSizing: "border-box",
                background: "#382522",
                border: "1px solid #b18a5b",
                color: "#f0c5b5",
                borderRadius: 3,
                textAlign: "center",
                fontSize: 12,
              }}
            >
              {message}
            </div>
          )}
        </div>
      </div>

      <div style={{ textAlign: "center", fontSize: 12, lineHeight: 1.5, color: "#f1e8d3", marginTop: 6 }}>
        <div>
          <b>Maximum bet:</b> {limit >= 2_000_000_000 ? "No limit" : `£${limit.toLocaleString("en-GB")}`}
        </div>
        {wealth ? (
          <div>
            <b>Wealth:</b> {wealth}
          </div>
        ) : null}
      </div>
    </section>
  );
}
