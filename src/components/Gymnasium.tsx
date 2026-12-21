"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { GameImage } from "@/components/GameImage";
import HalfTimerBadge, { useGymHalf } from "@/components/HalfTimerBadge";

type Session = { key: string; name: string; energy: number; xp: number };
type Stat = {
  key: "strength" | "stamina" | "agility";
  label: string;
  blurb: string;
  level: number;
  into: number;
  needed: number;
  maxed: boolean;
  sessions: Session[];
};
type Data = {
  jailed: boolean;
  maxLevel: number;
  stats: Stat[];
  perks: { energySaved: number; jailBonus: number };
};

const GOLD = "#c69a48";
const IVORY = "#e8dcc0";

const ICONS: Record<Stat["key"], string> = { strength: "🏋", stamina: "🏃", agility: "🤸" };

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  letterSpacing: 0.5,
  color: IVORY,
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};

export default function GymnasiumSection({
  onEnergy,
  onLevels
}: {
  onEnergy: (energy: number) => void;
  onLevels: (levels: { strength: number; stamina: number; agility: number }) => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [active, setActive] = useState<Stat["key"]>("strength");
  const [shown, setShown] = useState(false);
  const halved = useGymHalf().active;

  // A result floats in the middle of the screen and fades, so the page never jumps.
  useEffect(() => {
    if (!message) {
      setShown(false);
      return;
    }
    setShown(true);
    const fade = window.setTimeout(() => setShown(false), 2800);
    const gone = window.setTimeout(() => setMessage(""), 3500);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [message]);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/gym", { cache: "no-store" });
      if (!r.ok) return;
      const d: Data = await r.json();
      setData(d);
      onLevels({
        strength: d.stats.find((s) => s.key === "strength")?.level ?? 0,
        stamina: d.stats.find((s) => s.key === "stamina")?.level ?? 0,
        agility: d.stats.find((s) => s.key === "agility")?.level ?? 0
      });
    } catch {
      /* keep what is on screen */
    }
  }, [onLevels]);

  useEffect(() => {
    load();
  }, [load]);

  // When Maisie's favour runs out, fetch the normal energy costs again.
  const wasHalved = useRef(false);
  useEffect(() => {
    if (wasHalved.current && !halved) load();
    wasHalved.current = halved;
  }, [halved, load]);

  async function train(stat: string, session: string) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/gym", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stat, session })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok && typeof j.energy === "number") onEnergy(j.energy);
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
        <div style={bar}>Gymnasium</div>
        <p className="flavour">Loading…</p>
      </div>
    );
  }

  const s = data.stats.find((x) => x.key === active) ?? data.stats[0];
  const perk =
    s.key === "stamina"
      ? `${data.perks.energySaved}% less energy on crimes and auto theft`
      : s.key === "agility"
        ? `+${data.perks.jailBonus}% chance when breaking out of jail`
        : s.blurb;
  const pct = s.maxed ? 100 : Math.min(100, Math.round((s.into / Math.max(1, s.needed)) * 100));

  const LINE = "#6b5d3a";

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Gymnasium</div>
      <HalfTimerBadge what="gym energy" favour="gym" />

      {message && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: "42%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 60,
            maxWidth: "92vw",
            width: "max-content",
            padding: "6px 12px",
            textAlign: "center",
            fontSize: 11,
            lineHeight: 1.3,
            color: "#fff",
            background: good ? "#24472b" : "#682a26",
            border: `1px solid ${good ? "#3f8f4e" : "#b13f38"}`,
            borderRadius: 9,
            boxShadow: "0 4px 18px rgba(0,0,0,0.65)",
            opacity: shown ? 1 : 0,
            transition: "opacity 0.7s ease",
            pointerEvents: "none"
          }}
        >
          {message}
        </div>
      )}

      {/* One framed card: tabs, picture, progress and sessions all share the same edges */}
      <div style={{ border: `1px solid ${LINE}`, borderTop: 0, borderRadius: "0 0 9px 9px", background: "#1a221e", overflow: "hidden" }}>
        {/* The three stats, as tabs joined to the card */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", borderBottom: `1px solid ${LINE}` }}>
          {data.stats.map((x, n) => {
            const on = x.key === active;
            return (
              <button
                key={x.key}
                type="button"
                onClick={() => setActive(x.key)}
                style={{
                  padding: "3px 2px 2px",
                  border: 0,
                  borderLeft: n === 0 ? 0 : `1px solid ${LINE}`,
                  borderBottom: on ? "2px solid #e4c04d" : "2px solid transparent",
                  background: on ? "linear-gradient(180deg, #6f5b2c, #3f3318)" : "#161d19",
                  color: on ? "#f7efdb" : "#b7ad93",
                  cursor: "pointer",
                  lineHeight: 1.2
                }}
              >
                <span style={{ display: "block", fontSize: 11 }}>
                  <span style={{ fontSize: 12, marginRight: 3 }}>{ICONS[x.key]}</span>
                  {x.label}
                                  </span>
                <span style={{ display: "block", fontSize: 10, color: on ? "#f0dfa8" : GOLD }}>Lv {x.level}</span>
              </button>
            );
          })}
        </div>

        {/* Picture banner, edge to edge, with the level over it */}
        <div style={{ position: "relative", aspectRatio: "1680 / 276", overflow: "hidden", background: "#0b0f0d" }}>
          {/* the picture starts right under the tabs, so the top of the art is never covered */}
          <div style={{ position: "absolute", top: 0, left: -1, right: -1, bottom: 0 }}>
            <GameImage slot={`gym/${s.key}`} width="100%" ratio={1680 / 276} bare />
          </div>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              padding: "6px 10px",
              background: "linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.8))",
              pointerEvents: "none"
            }}
          >
            <span style={{ fontFamily: "Georgia, serif", fontSize: 17, color: IVORY, textShadow: "0 2px 4px #000" }}>
              {s.label}
            </span>
            <span style={{ fontFamily: "Georgia, serif", fontSize: 13, color: IVORY, textShadow: "0 2px 4px #000" }}>
              Level <strong style={{ fontSize: 20 }}>{s.level}</strong> / {data.maxLevel}
            </span>
          </div>
        </div>

        {/* Progress to next level */}
        <div style={{ padding: "7px 10px 5px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#b7ad93", marginBottom: 3 }}>
            <span>{s.maxed ? "Fully trained" : "Next level"}</span>
            <span>{s.maxed ? "MAX" : `${s.into.toLocaleString("en-GB")} / ${s.needed.toLocaleString("en-GB")} xp`}</span>
          </div>
          <div style={{ height: 13, background: "#0e1411", border: `1px solid ${LINE}`, borderRadius: 7, overflow: "hidden", position: "relative", boxSizing: "border-box" }}>
            <div style={{ width: `${pct}%`, height: "100%", background: `linear-gradient(180deg, #e0be66, ${GOLD})` }} />
            <span
              style={{
                position: "absolute",
                inset: 0,
                textAlign: "center",
                fontSize: 9,
                lineHeight: "11px",
                fontWeight: 700,
                color: "#fff",
                textShadow: "0 1px 1px #000"
              }}
            >
              {pct}%
            </span>
          </div>
          <div style={{ marginTop: 5, fontSize: 11, color: "#b7ad93", textAlign: "center", fontStyle: "italic", lineHeight: 1.35 }}>{perk}</div>
        </div>

        {/* The four sessions as cards */}
        {!data.jailed && !s.maxed && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, padding: "6px 10px 10px", borderTop: `1px solid #2a342d` }}>
            {s.sessions.map((x) => (
              <div
                key={x.key}
                style={{ border: "1px solid #3d4a41", borderRadius: 9, background: "#141a17", padding: "6px 6px 6px", textAlign: "center", display: "flex", flexDirection: "column", gap: 3 }}
              >
                <div style={{ fontSize: 12, color: IVORY }}>{x.name}</div>
                <div style={{ fontSize: 11, marginBottom: 2 }}>
                  <span style={{ color: "#e3d3a8" }}>+{x.xp} xp</span>
                  <span style={{ color: LINE }}> · </span>
                  <span style={{ color: halved ? "#f0c14b" : "#b7ad93" }}>{x.energy} energy</span>
                </div>
                <button
                  type="button"
                  onClick={() => train(s.key, x.key)}
                  style={{
                    width: "100%",
                    padding: "5px 0",
                    border: "1px solid #a08340",
                    borderRadius: 8,
                    background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
                    color: IVORY,
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: 0.5,
                    cursor: "pointer",
                    opacity: 1
                  }}
                >
                  Train
                </button>
              </div>
            ))}
          </div>
        )}
        {data.jailed && (
          <p style={{ margin: 0, padding: "6px 10px 10px", fontSize: 11, color: "#b7ad93", textAlign: "center" }}>
            There is no training behind bars.
          </p>
        )}
      </div>
    </div>
  );
}
