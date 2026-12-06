"use client";

import { useState } from "react";

export type OwnedCasino = {
  city: string;
  game: string;
  profit: number;
  gameKey: string;
  chips: number;
  maxBet: number;
  locked: boolean;
};

const UNLIMITED = 2_000_000_000;
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

// Small owner popup: current chips, add or remove chips, and set the max bet.
export default function CasinoManage({
  casino,
  cash,
  onClose,
  onChanged
}: {
  casino: OwnedCasino;
  cash: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [chipsAmt, setChipsAmt] = useState("");
  const [maxAmt, setMaxAmt] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);

  const num = (v: string) => Number(v.replace(/[^0-9]/g, ""));

  async function send(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/venues/casino", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ city: casino.city, game: casino.gameKey, ...body })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setMsg({ text: d.error ?? "That could not be completed.", bad: true });
      else {
        setMsg({ text: d.message ?? "Done.", bad: false });
        setChipsAmt("");
        setMaxAmt("");
        onChanged();
      }
    } catch {
      setMsg({ text: "That could not be completed.", bad: true });
    }
    setBusy(false);
  }

  const input: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    padding: "4px 6px",
    fontSize: 13,
    color: "#f7efdb",
    background: "rgba(0,0,0,0.35)",
    border: "1px solid rgba(247,239,219,0.35)",
    borderRadius: 4
  };
  const btn: React.CSSProperties = {
    padding: "4px 8px",
    fontSize: 12,
    fontWeight: 700,
    color: "#f7efdb",
    background: "#3a2d1c",
    border: "1px solid rgba(247,239,219,0.45)",
    borderRadius: 4,
    cursor: "pointer"
  };
  const row: React.CSSProperties = { display: "flex", gap: 6, marginTop: 6 };
  const label: React.CSSProperties = { fontSize: 12, color: "#b7ad93", marginTop: 10 };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-label="Manage casino"
      style={{ position: "fixed", inset: 0, zIndex: 310, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.6)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 280, padding: 14, background: "#1d1710", border: "1px solid rgba(247,239,219,0.5)", borderRadius: 8, fontFamily: "Georgia, serif", color: "#f7efdb" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 15 }}>
            {casino.city} {casino.game}
          </span>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: "none", border: 0, color: "#f7efdb", fontSize: 18, cursor: "pointer", lineHeight: 1 }}>
            ×
          </button>
        </div>
        <div style={{ fontSize: 13, marginTop: 8 }}>
          Chips: <b>{gbp(casino.chips)}</b>
        </div>
        <div style={{ fontSize: 13, marginTop: 2 }}>
          Max bet: <b>{casino.maxBet >= UNLIMITED ? "No limit" : gbp(casino.maxBet)}</b>
        </div>
        <div style={{ fontSize: 13, marginTop: 2, color: "#b7ad93" }}>Your cash: {gbp(cash)}</div>

        {casino.locked ? (
          <p style={{ fontSize: 12, fontStyle: "italic", color: "#e0584f", marginTop: 10 }}>This casino is in an escrow trade and can't be changed.</p>
        ) : (
          <>
            <div style={label}>Chips</div>
            <div style={row}>
              <input style={input} inputMode="numeric" placeholder="Amount" value={chipsAmt} onChange={(e) => setChipsAmt(e.target.value)} />
            </div>
            <div style={row}>
              <button type="button" style={btn} disabled={busy} onClick={() => send({ action: "deposit", amount: num(chipsAmt) })}>
                Add
              </button>
              <button type="button" style={btn} disabled={busy} onClick={() => send({ action: "withdraw", amount: num(chipsAmt) })}>
                Remove
              </button>
              <button type="button" style={btn} disabled={busy || casino.chips < 1} onClick={() => send({ action: "withdraw", amount: casino.chips })}>
                Remove all
              </button>
            </div>

            <div style={label}>Max bet (min £2,500)</div>
            <div style={row}>
              <input style={input} inputMode="numeric" placeholder="Amount" value={maxAmt} onChange={(e) => setMaxAmt(e.target.value)} />
              <button type="button" style={btn} disabled={busy} onClick={() => send({ action: "setMaxBet", maxBet: num(maxAmt) })}>
                Set
              </button>
            </div>
            <div style={row}>
              <button type="button" style={btn} disabled={busy} onClick={() => send({ action: "setMaxBet", unlimited: true })}>
                No limit
              </button>
            </div>
          </>
        )}

        {msg && <p style={{ margin: "10px 0 0", fontSize: 12, fontStyle: "italic", color: msg.bad ? "#e0584f" : "#6fcf6f" }}>{msg.text}</p>}
      </div>
    </div>
  );
}
