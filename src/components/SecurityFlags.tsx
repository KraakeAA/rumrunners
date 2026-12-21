"use client";

import { useCallback, useEffect, useState } from "react";

type Flag = { id: string; username: string; kind: string; detail: string; at: string; inSewer: boolean; offence: number };

const KIND: Record<string, string> = {
  rhythm: "Robot rhythm",
  taps: "Scripted clicks",
  "taps-soft": "Some scripted clicks",
  webdriver: "Automated browser",
  "no-page": "Actions with no game page",
  "no-token": "Actions with no ticket",
  timing: "Robot timing",
  honeypot: "Hit the hidden trap",
  "repeat-scripter": "Repeat scripter"
};

// Lets two players on the same connection (a family, flatmates) do things together. Staff only.
function AllowPair() {
  const [open, setOpen] = useState(false);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [msg, setMsg] = useState("");
  async function send(allowed: boolean) {
    setMsg("");
    try {
      const r = await fetch("/api/admin/allowpair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ a, b, allowed }) });
      const d = await r.json().catch(() => ({}));
      setMsg(d.message || d.error || "Done.");
    } catch {
      setMsg("Could not reach the server.");
    }
  }
  async function reset() {
    if (!window.confirm("DELETE every saved address and sign-up address for every player? The shared-address lists will be empty and nobody is paired until they play again. This cannot be undone.")) return;
    setMsg("");
    try {
      const r = await fetch("/api/admin/allowpair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }) });
      const d = await r.json().catch(() => ({}));
      setMsg(d.message || d.error || "Done.");
    } catch {
      setMsg("Could not reach the server.");
    }
  }
  const input = { fontSize: 12, padding: "3px 6px", width: "100%", boxSizing: "border-box" as const };
  return (
    <div style={{ border: "1px solid #6b5d3a", background: "#1a1812", padding: 8, marginBottom: 8, fontSize: 12, color: "#e8dcc0" }}>
      <button type="button" onClick={() => setOpen(!open)} style={{ background: "none", border: 0, padding: 0, color: "#f1d58a", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>
        {open ? "▾" : "▸"} Same connection: allow two players
      </button>
      {open && (
        <div style={{ marginTop: 6 }}>
          <div style={{ color: "#b7ad93", fontSize: 11, marginBottom: 6 }}>
            Players on the same connection can't trade, bust, team up or fight each other. Let a real family or pair of friends through here.
          </div>
          <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
            <input value={a} onChange={(e) => setA(e.target.value)} placeholder="First player" style={input} />
            <input value={b} onChange={(e) => setB(e.target.value)} placeholder="Second player" style={input} />
          </div>
          <button type="button" onClick={() => void send(true)} style={{ fontSize: 11, padding: "2px 8px", cursor: "pointer", marginRight: 6 }}>
            Allow
          </button>
          <button type="button" onClick={() => void send(false)} style={{ fontSize: 11, padding: "2px 8px", cursor: "pointer" }}>
            Put back
          </button>
          <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px solid #3a3325" }}>
            <div style={{ color: "#b7ad93", fontSize: 11, marginBottom: 4 }}>Head administrator only. Deletes every saved address so the shared-address lists start empty. Cannot be undone.</div>
            <button type="button" onClick={() => void reset()} style={{ fontSize: 11, padding: "2px 8px", cursor: "pointer" }}>
              Wipe all saved addresses
            </button>
          </div>
          {msg && <div style={{ marginTop: 6, color: "#c9a06a" }}>{msg}</div>}
        </div>
      )}
    </div>
  );
}

// Admin: players whose play looked like a script. Tap a name to look them up, "Done" once handled.
export default function SecurityFlags({ onPick }: { onPick: (name: string) => void }) {
  const [flags, setFlags] = useState<Flag[] | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/flags", { cache: "no-store" });
      if (r.ok) setFlags(((await r.json()) as { flags: Flag[] }).flags);
    } catch {
      /* leave as is */
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function done(id: string, action: "done" | "free" = "done") {
    setFlags((f) => (f ?? []).filter((x) => x.id !== id));
    await fetch("/api/admin/flags", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => {});
  }

  return (
    <>
      <AllowPair />
      {flags && flags.length > 0 && (
    <div style={{ border: "1px solid #7a2a2a", background: "#241413", padding: 8, marginBottom: 8, fontSize: 12, color: "#e8dcc0" }}>
      <div style={{ fontWeight: 700, color: "#ff9d8c", marginBottom: 4 }}>Possible scripts ({flags.length})</div>
      {flags.map((f) => (
        <div key={f.id} style={{ display: "flex", gap: 6, alignItems: "center", padding: "3px 0", borderTop: "1px solid #3a2523" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <button type="button" onClick={() => onPick(f.username)} style={{ background: "none", border: 0, padding: 0, color: "#f1d58a", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>
              {f.username}
            </button>{" "}
            <span style={{ color: "#ff9d8c" }}>{KIND[f.kind] ?? f.kind}</span>
            {f.inSewer && <span style={{ color: "#c9a06a" }}> · in the Sewer (offence {f.offence})</span>}
            <div style={{ color: "#b7ad93", fontSize: 11 }}>{f.detail}</div>
          </div>
          {f.inSewer && (
            <button type="button" onClick={() => void done(f.id, "free")} style={{ fontSize: 11, padding: "2px 8px", cursor: "pointer" }}>
              Free
            </button>
          )}
          <button type="button" onClick={() => void done(f.id)} style={{ fontSize: 11, padding: "2px 8px", cursor: "pointer" }}>
            Done
          </button>
        </div>
      ))}
    </div>
      )}
    </>
  );
}
