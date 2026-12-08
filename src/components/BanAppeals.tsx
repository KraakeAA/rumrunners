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
const cell: CSSProperties = { background: "#1f2a25", border: "1px solid #6b5d3a", borderTop: 0, padding: 8, fontSize: 13, lineHeight: 1.4 };

type Appeal = { id: string; username: string; text: string; at: string; category: string; info: string; banner: string };

// Staff list of appeals against permanent bans: lift the ban, or turn the appeal down.
export default function BanAppeals() {
  const [list, setList] = useState<Appeal[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/appeals", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (j && Array.isArray(j.appeals)) setList(j.appeals);
      })
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  async function act(id: string, action: "grant" | "deny") {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/admin/appeals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action })
      });
      const j = await r.json().catch(() => ({}));
      setMsg(j.message || j.error || "");
    } finally {
      setBusy(false);
      load();
    }
  }

  if (!list) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <div style={bar}>Ban appeals ({list.length})</div>
      {msg && <div style={{ ...cell, color: "#9be39f" }}>{msg}</div>}
      {list.length === 0 && <div style={{ ...cell, color: "#b7ad93", textAlign: "center" }}>No appeals waiting.</div>}
      {list.map((a) => (
        <div key={a.id} style={cell}>
          <div>
            <strong>{a.username}</strong> · {a.category}
            {a.banner ? ` · banned by ${a.banner}` : ""}
          </div>
          {a.info && <div style={{ color: "#b7ad93", fontSize: 12 }}>Reason given: {a.info}</div>}
          <div style={{ margin: "6px 0", padding: 6, background: "#0e1411", border: "1px solid #3a4a40", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{a.text}</div>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className="button" disabled={busy} onClick={() => act(a.id, "grant")} style={{ padding: "5px 10px", fontSize: 12 }}>
              Unban
            </button>
            <button type="button" className="button secondary" disabled={busy} onClick={() => act(a.id, "deny")} style={{ padding: "5px 10px", fontSize: 12 }}>
              Deny
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
