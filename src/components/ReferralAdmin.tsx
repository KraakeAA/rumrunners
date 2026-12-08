"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const cell: CSSProperties = { background: "#1f2a25", border: "1px solid #6b5d3a", padding: 8, fontSize: 13 };

type Row = {
  id: string;
  status: string;
  blockReason: string | null;
  referrer: string;
  friend: string;
  rank: string;
  verified: boolean;
  days: number;
  rankOk: boolean;
  ocs: number;
  ready: boolean;
  sameConnection: number;
  ocLeaders: string[];
  referrerPaidThisMonth: number;
  gold: number;
};
type Data = { claims: boolean; earned: number; gold: number; cap: number; open: Row[]; done: Row[] };

const ok = (v: boolean) => <span style={{ color: v ? "#7fe08f" : "#f09a8c" }}>{v ? "✓" : "✗"}</span>;

export default function ReferralAdmin() {
  const [d, setD] = useState<Data | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/referrals")
      .then((r) => r.json())
      .then((j) => {
        if (j && j.open) setD(j);
      })
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  async function claims(open: boolean) {
    const res = await fetch("/api/admin/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "claims", open })
    });
    const j = await res.json().catch(() => ({}));
    setMsg(j.message || j.error || "Done.");
    load();
  }

  async function act(id: string, action: "pay" | "reject") {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action })
      });
      const j = await res.json().catch(() => ({}));
      setMsg(j.message || j.error || "Done.");
      load();
    } finally {
      setBusy(false);
    }
  }

  if (!d) return null;
  return (
    <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
      <div style={bar}>Referrals ({d.gold} gold each)</div>
      {msg && <div style={{ ...cell, textAlign: "center" }}>{msg}</div>}
      <div style={{ ...cell, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span>
          Claims are <b>{d.claims ? "open" : "closed"}</b> · {d.earned} waiting
        </span>
        <button className="button" onClick={() => claims(!d.claims)} style={{ padding: "4px 12px" }}>
          {d.claims ? "Close claims" : "Open claims"}
        </button>
      </div>
      {d.open.length === 0 && <div style={{ ...cell, textAlign: "center" }}>Nothing waiting.</div>}
      {d.open.map((r) => (
        <div key={r.id} style={cell}>
          <div>
            <b>{r.friend}</b> invited by <b>{r.referrer}</b>
          </div>
          <div style={{ fontSize: 12, margin: "4px 0" }}>
            {ok(r.verified)} Email · {r.days} days · {ok(r.rankOk)} {r.rank} · {r.ocs} OC
            {r.ocLeaders.length > 0 && <> (with {r.ocLeaders.join(", ")})</>}
            <br />
            Accounts from the same connection: {r.sameConnection}
            <br />
            Referrer paid this month: {r.referrerPaidThisMonth}/{d.cap}
          </div>
          {r.status === "blocked" ? (
            <div style={{ color: "#f09a8c", fontSize: 12 }}>Blocked: {r.blockReason}</div>
          ) : null}
          <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
            {r.status === "pending" && <span style={{ alignSelf: "center" }}>{r.ready ? "Ready to claim" : "In progress"}</span>}
            <button className="button" disabled={busy} onClick={() => act(r.id, "reject")} style={{ padding: "4px 12px" }}>
              Reject
            </button>
          </div>
        </div>
      ))}
      {d.done.length > 0 && <div style={{ ...cell, fontSize: 12 }}>
        Recent: {d.done.map((r) => `${r.friend} (${r.referrer}, ${r.status})`).join(" · ")}
      </div>}
    </div>
  );
}
