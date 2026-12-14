"use client";

import { useEffect, useState, type CSSProperties } from "react";
import PlinkoGame from "@/components/PlinkoGame";
import { useGame } from "@/components/GameContext";
import { PLINKO_MAX_BET } from "@/lib/venues";

type Settings = { maxBet: number; open?: boolean; canManage?: boolean };

const box: CSSProperties = {
  maxWidth: 560,
  margin: "0 auto 8px",
  padding: "8px 10px",
  border: "1px solid #b13f38",
  background: "#1f2a25",
  fontSize: 13,
  display: "grid",
  gap: 6
};
const field: CSSProperties = {
  flex: 1,
  minWidth: 0,
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16
};

// The head administrator's controls. They change Plinko in every city at once. Nobody else sees this.
function PlinkoControls({ s, onSaved }: { s: Settings; onSaved: (s: Settings) => void }) {
  const [max, setMax] = useState(String(s.maxBet));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(change: { open?: boolean; maxBet?: number }) {
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch("/api/game/plinko", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "settings", ...change })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setNote({ ok: false, text: d.error ?? "That could not be saved." });
      else {
        onSaved(d);
        setMax(String(d.maxBet));
        setNote({ ok: true, text: "Saved for every city." });
      }
    } catch {
      setNote({ ok: false, text: "That could not be saved." });
    }
    setBusy(false);
  }

  const n = Number(max);
  const step = (factor: number) => setMax(String(Math.max(100, Math.round((Number(max) || s.maxBet) * factor))));

  return (
    <div style={box}>
      <div style={{ fontFamily: "Georgia, serif", textAlign: "center", color: "#f7efdb" }}>Plinko controls (head administrator only)</div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span>
          Plinko is <strong style={{ color: s.open ? "#7fe08f" : "#f09a8c" }}>{s.open ? "OPEN" : "CLOSED"}</strong> in every city
        </span>
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => save({ open: !s.open })}
          style={{ padding: "6px 12px", fontSize: 13, flexShrink: 0, ...(s.open ? { background: "#7a2f2a", borderColor: "#b13f38" } : {}) }}
        >
          {s.open ? "Turn off" : "Turn on"}
        </button>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <span style={{ flexShrink: 0 }}>Max bet £</span>
        <input value={max} inputMode="numeric" onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} style={field} />
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" className="button secondary" disabled={busy} onClick={() => step(0.5)} style={{ flex: 1, padding: "6px 8px", fontSize: 13 }}>
          Lower (÷2)
        </button>
        <button type="button" className="button secondary" disabled={busy} onClick={() => step(2)} style={{ flex: 1, padding: "6px 8px", fontSize: 13 }}>
          Raise (×2)
        </button>
        <button
          type="button"
          className="button"
          disabled={busy || !max || n === s.maxBet}
          onClick={() => save({ maxBet: n })}
          style={{ flex: 1, padding: "6px 8px", fontSize: 13 }}
        >
          Save
        </button>
      </div>
      <div style={{ fontSize: 11, color: "#b7ad93" }}>
        Now £{s.maxBet.toLocaleString("en-GB")} in every city. When Plinko is off, players still see the page as normal but can&apos;t drop a ball.
      </div>
      {note && <div style={{ fontSize: 12, color: note.ok ? "#9be39f" : "#f09a8c" }}>{note.text}</div>}
    </div>
  );
}

// Plinko is run by Rumrunners itself, so it has no owner and no buy screen.
export default function Page() {
  const { money, setMoney } = useGame();
  const [settings, setSettings] = useState<Settings>({ maxBet: PLINKO_MAX_BET });

  useEffect(() => {
    fetch("/api/game/plinko", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.maxBet === "number") setSettings(d);
      })
      .catch(() => {});
  }, []);

  return (
    <>
      {settings.canManage && <PlinkoControls s={settings} onSaved={setSettings} />}
      <PlinkoGame cash={money} onCash={setMoney} maxBet={settings.maxBet} />
    </>
  );
}
