"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { InfoButton } from "@/components/CasinoInfo";
import { commas } from "@/lib/commas";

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
  takeover?: boolean;
  previousOwner?: string | null;
  city?: string;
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

export default function KenoGame({
  cash,
  onCash,
  ownerName,
  ownerCrewColor,
  wealth,
  maxBet,
  onPlayed,
}: Props) {
  const limit = maxBet ?? 1_000_000_000_000_000;
  const [bet, setBet] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [savedSets, setSavedSets] = useState<number[][]>([]);
  // Saved sets and the last numbers played live on the account (so they follow the player to any device, and to the
  // Home Screen app), with a copy on this device so they show at once.
  useEffect(() => {
    let local: number[][] = [];
    try {
      const raw = window.localStorage.getItem("rr-keno-sets");
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        local = parsed.filter((x) => Array.isArray(x) && x.length === 10).slice(0, 12);
        setSavedSets(local);
      }
      const last = JSON.parse(window.localStorage.getItem("rr-keno-last") ?? "[]");
      if (Array.isArray(last) && last.length === 10) setSelected((cur) => (cur.length ? cur : last.map(Number)));
    } catch {
      /* no saved sets on this device */
    }
    let alive = true;
    fetch("/api/game/keno/set", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sets?: number[][]; last?: number[]; saved?: boolean } | null) => {
        if (!alive || !d) return;
        if (!d.saved && local.length > 0) {
          // First time on the account: move this device's sets up to it.
          fetch("/api/game/keno/set", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sets: local }) }).catch(() => {});
        } else if (Array.isArray(d.sets)) {
          setSavedSets(d.sets);
          try {
            window.localStorage.setItem("rr-keno-sets", JSON.stringify(d.sets));
          } catch {}
        }
        if (Array.isArray(d.last) && d.last.length === 10) {
          const last = d.last;
          setSelected((cur) => (cur.length ? cur : last));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const [editSets, setEditSets] = useState(false);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  const autoRef = useRef(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  // After a win the board is held for a moment so the win can be seen; taps do nothing until then.
  const holdUntil = useRef(0);
  const holding = () => Date.now() < holdUntil.current;
  // Holding Enter bets again and again. One bet at a time, and a refused bet stops the run until the key is released.
  const inFlight = useRef(false);
  const halted = useRef(false);
  const playRef = useRef<() => Promise<boolean>>(async () => false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [hasKeyboard, setHasKeyboard] = useState(false);
  // The gold frame. Tries each name it might have been uploaded under; until one loads (or if none does) the plain gold border shows.
  const [frame, setFrame] = useState<{ src: string; slice: number } | null>(null);
  useEffect(() => {
    const tries = [
      { src: "/images/casino/keno-frame.webp", slice: 57 },
      { src: "/images/casino/Keno-Frame.png", slice: 95 },
      { src: "/images/casino/keno-frame.png", slice: 95 },
    ];
    let alive = true;
    (function next(i: number) {
      if (!alive || i >= tries.length) return;
      const img = new Image();
      img.onload = () => {
        if (alive) setFrame(tries[i]);
      };
      img.onerror = () => next(i + 1);
      img.src = tries[i].src;
    })(0);
    return () => {
      alive = false;
    };
  }, []);

  const numbers = useMemo(
    () => Array.from({ length: 80 }, (_, i) => i + 1),
    []
  );

  function storeSets(sets: number[][]) {
    setSavedSets(sets);
    try {
      window.localStorage.setItem("rr-keno-sets", JSON.stringify(sets));
    } catch {
      /* not on this device this time */
    }
    fetch("/api/game/keno/set", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sets }) }).catch(() => {});
  }

  // The last 10 numbers played, so they are already picked next time.
  const lastSent = useRef("");
  function rememberLast(nums: number[]) {
    const key = [...nums].sort((a, b) => a - b).join(",");
    if (key === lastSent.current) return;
    lastSent.current = key;
    try {
      window.localStorage.setItem("rr-keno-last", JSON.stringify(nums));
    } catch {}
    fetch("/api/game/keno/set", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ last: nums }) }).catch(() => {});
  }

  function toggleNumber(number: number) {
    if (busy || auto) return;

    // Picking new numbers wipes the last draw, so its blue and purple squares don't stay stuck on the board.
    if (result) setResult(null);

    if (!selected.includes(number) && selected.length >= 10) {
      setMessage("That's 10. Tap a red number to take it off first.");
      return;
    }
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
    if (busy || auto) return;
    setSelected([]);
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
    if (busy || auto) return;
    setSelected([...set]);
    setResult(null);
    setMessage("");
  }

  async function play(): Promise<boolean> {
    if (holding() || inFlight.current) return false;
    setMessage("");

    const stake = Number(bet);

    if (!Number.isSafeInteger(stake) || stake < 100) {
      halted.current = true;
      setMessage("The minimum bet is £100.");
      return false;
    }

    if (selected.length !== 10) {
      halted.current = true;
      setMessage("Choose exactly 10 numbers.");
      return false;
    }

    inFlight.current = true;
    setBusy(true);
    let ok = false;

    try {
      const response = await fetch("/api/game/keno", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ bet: stake, selected }),
      });

      const data: Result = await response.json();

      if (!response.ok) {
        halted.current = true;
        setMessage(data.error || "The game could not be played.");
      } else {
        rememberLast(selected);
        setResult(data);
        if ((data.fullPayout ?? data.payout ?? 0) > 0) {
          holdUntil.current = Date.now() + 1400;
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
        ok = true;
      }
    } catch {
      halted.current = true;
      setMessage("Unable to connect. Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    return ok;
  }

  // Auto keeps betting the same numbers and stake until it is stopped, or a bet is refused (for example, out of cash).
  async function toggleAuto() {
    if (autoRef.current) {
      autoRef.current = false;
      setAuto(false);
      return;
    }
    if (busy) return;
    autoRef.current = true;
    setAuto(true);
    while (autoRef.current) {
      const wait = holdUntil.current - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (!autoRef.current) break;
      const ok = await playRef.current();
      if (!ok) break;
      await new Promise((r) => setTimeout(r, 450));
    }
    autoRef.current = false;
    setAuto(false);
  }

  // Leaving the page stops it.
  useEffect(() => () => { autoRef.current = false; }, []);

  // Always call the newest play(), so the key handler below sees the current bet and numbers.
  useEffect(() => {
    playRef.current = play;
  });

  // Desktop: hold Enter to keep betting without clicking.
  useEffect(() => {
    setHasKeyboard(window.matchMedia("(hover: hover) and (pointer: fine)").matches);

    // Either Enter key (main or numpad).
    const isBetKey = (e: KeyboardEvent) => e.key === "Enter";

    function onKeyDown(e: KeyboardEvent) {
      if (!isBetKey(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      const tag = el?.tagName;
      if (tag === "TEXTAREA" || tag === "SELECT" || tag === "A" || el?.isContentEditable) return;
      if (tag === "INPUT" && el?.getAttribute("aria-label") !== "Keno bet amount") return;
      if (tag === "BUTTON" && !sectionRef.current?.contains(el)) return;

      // Stop a focused button also being clicked by the same key.
      e.preventDefault();
      if (tag === "BUTTON") el?.blur();

      if (autoRef.current) return;
      if (e.repeat && halted.current) return;
      if (!e.repeat) halted.current = false;
      playRef.current();
    }

    function onKeyUp(e: KeyboardEvent) {
      if (isBetKey(e)) halted.current = false;
    }

    function onBlur() {
      halted.current = false;
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
    const drawn = result?.drawn || [];
  const matchCount = result?.matches ?? 0;
  const won = (result?.fullPayout ?? result?.payout ?? 0) > 0;
  const panelBg = "radial-gradient(ellipse at 50% 30%, #1f5a3a 0%, #123a25 70%, #0c2a1a 100%)";
  const insetBg = "rgba(0,0,0,.35)";

  const outlineButton: React.CSSProperties = {
    padding: "2px 8px",
    border: "2px solid #9a9a94",
    borderRadius: 0,
    background: "#e4e4e0",
    boxShadow: "none",
    color: "#111",
    fontWeight: 400,
    fontSize: 12,
    lineHeight: 1.2,
    cursor: busy ? "default" : "pointer",
    WebkitAppearance: "none",
  };

  return (
    <section
      ref={sectionRef}
      style={{
        width: "calc(100% + 6px)",
        margin: "0 -3px",
        boxSizing: "border-box",
        overflow: "hidden",
        ...(frame
          ? {
              // The gold Art Deco frame, sliced so the corners stay sharp on any screen.
              border: "22px solid transparent",
              borderImage: `url(${frame.src}) ${frame.slice} fill / 22px stretch`,
            }
          : { border: "2px solid #b9a36a", borderRadius: 6 }),
        background: panelBg,
        color: "#e8e0d4",
        boxShadow: "0 2px 12px rgba(0,0,0,.65)",
      }}
    >
      <style>{`@keyframes kenoFlash { 0%, 100% { background: #9a22f0; box-shadow: 0 0 0 rgba(200,120,255,0); } 50% { background: #d98bff; box-shadow: 0 0 10px 3px rgba(222,150,255,.9); } }`}</style>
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
          Keno
        </strong>
        <InfoButton game="Keno" />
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
          margin: "13px auto 18px",
          width: "95%",
          minHeight: 44,
          padding: "6px 8px",
          borderRadius: 6,
          background: insetBg,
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
          <span>Select 10 numbers and place your bet!</span>
        )}
      </div>
            <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(10, minmax(0, 1fr))",
          gap: 0,
          margin: "0 auto",
          width: "89.5%",
          border: "1px solid #8a8a80",
          boxSizing: "border-box",
          boxShadow: "0 2px 10px rgba(0,0,0,.6)",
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
                animation: isMatch && won ? "kenoFlash .35s ease-in-out 4" : undefined,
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
          margin: "11px auto 0",
          width: "89.5%",
        }}
      >
        <div style={{ justifySelf: "start" }}>
          <button type="button" onClick={clearNumbers} disabled={busy} style={outlineButton}>
            Clear!
          </button>
        </div>

        <div style={{ textAlign: "center", paddingTop: 3 }}>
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
          padding: "13px 8px 2px",
          boxSizing: "border-box",
        }}
      >
        <span style={{ fontSize: 13, color: "#d4cab2" }}>£</span>

        <input
          type="text"
          inputMode="numeric"
          value={commas(bet)}
          onChange={(e) => setBet(e.target.value.replace(/[^0-9]/g, ""))}
          disabled={busy || auto}
          placeholder="Bet"
          aria-label="Keno bet amount"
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
          onClick={() => void play()}
          disabled={busy || auto}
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

        <button
          type="button"
          onClick={() => void toggleAuto()}
          style={{
            padding: "0 8px",
            height: 20,
            borderRadius: 12,
            background: auto ? "#c0392b" : "#2f7d4f",
            color: "#fff",
            fontWeight: 400,
            border: auto ? "2px solid #ffc9c2" : "2px solid #bfe6cd",
            fontSize: 13,
            whiteSpace: "nowrap",
            cursor: "pointer",
          }}
        >
          {auto ? "Stop" : "Auto"}
        </button>
      </div>

      <div style={{ textAlign: "center", fontSize: 11, lineHeight: 1.4, color: "#f1e8d3", padding: "1px 8px 5px" }}>
        <div>
          <b>Maximum bet:</b> {limit >= 1_000_000_000_000_000 ? "No limit" : `£${limit.toLocaleString("en-GB")}`}
        </div>
        {hasKeyboard ? <div style={{ color: "#b7ad93" }}>Hold Enter to keep betting.</div> : null}
        {auto ? <div style={{ color: "#b7ad93" }}>Auto is betting. Tap Stop to end it.</div> : null}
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
            borderRadius: 0,
            textAlign: "center",
            fontSize: 13,
          }}
        >
          {message}
        </div>
      )}

      <div style={{ margin: "0 auto 6px", width: "89.5%", boxSizing: "border-box", padding: "4px 6px 6px", borderRadius: 6, background: insetBg }}>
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
