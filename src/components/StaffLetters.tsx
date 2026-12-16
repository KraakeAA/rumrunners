"use client";

import { useEffect, useState, type CSSProperties } from "react";

// Staff only (inside the Admin page): one player's letters to and from other players.
// Nothing loads until a moderator taps Show, and every look is written to the staff activity log.

type Letter = { id: string; at: string; from: string; to: string; subject: string; body: string; read: boolean; senderDeleted: boolean };

const field: CSSProperties = {
  flex: 1,
  minWidth: 0,
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  fontFamily: "inherit"
};
const sub: CSSProperties = { fontSize: 11, color: "#b7ad93" };
const btn: CSSProperties = { padding: "6px 12px", fontSize: 13, flexShrink: 0 };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function StaffLetters({ username }: { username: string }) {
  const [withName, setWithName] = useState("");
  const [letters, setLetters] = useState<Letter[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState("");

  // Looking up someone else clears what was shown for the last player.
  useEffect(() => {
    setLetters(null);
    setWithName("");
    setError("");
    setOpenId("");
  }, [username]);

  async function load() {
    setBusy(true);
    setError("");
    try {
      const q = new URLSearchParams({ username, ...(withName.trim() ? { with: withName.trim() } : {}) });
      const r = await fetch(`/api/admin/letters?${q}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(String(d.error ?? "The letters could not be loaded."));
        setLetters(null);
      } else {
        setLetters(Array.isArray(d.letters) ? d.letters : []);
      }
    } catch {
      setError("Couldn't reach the game. Try again.");
    }
    setBusy(false);
  }

  return (
    <>
      <div style={sub}>
        Letters {username} has sent to and received from other players, newest first (up to 100). Use this to look into reports of scams,
        threats or abuse. Every look is written to the staff activity log.
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <input value={withName} placeholder="Only with this player (optional)" onChange={(e) => setWithName(e.target.value)} style={field} />
        <button type="button" className="button" disabled={busy} onClick={load} style={btn}>
          {busy ? "Loading…" : letters ? "Refresh" : "Show letters"}
        </button>
      </div>
      {error && <div style={{ ...sub, color: "#f09a8c" }}>{error}</div>}
      {letters && letters.length === 0 && <div style={sub}>No letters between players.</div>}
      {letters?.map((l) => {
        const out = l.from.toLowerCase() === username.toLowerCase();
        const open = openId === l.id;
        return (
          <div key={l.id} style={{ border: "1px solid #3d4a41", background: "#151d19", padding: "6px 8px" }}>
            <button
              type="button"
              onClick={() => setOpenId(open ? "" : l.id)}
              style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: 0, padding: 0, color: "inherit", fontFamily: "inherit", cursor: "pointer" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12 }}>
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  <span style={{ color: out ? "#9fd39a" : "#8ec9e8" }}>{out ? "Sent to" : "From"}</span>{" "}
                  <b style={{ color: "#f7efdb" }}>{out ? l.to : l.from}</b>
                </span>
                <span style={{ ...sub, flexShrink: 0 }}>{when(l.at)}</span>
              </div>
              <div style={{ fontSize: 13, color: "#e8dfc6", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: open ? "normal" : "nowrap" }}>
                {l.subject || "(no subject)"}
              </div>
            </button>
            {open && (
              <>
                <div style={{ marginTop: 6, fontSize: 13, color: "#f1e8d3", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{l.body}</div>
                <div style={{ ...sub, marginTop: 4 }}>
                  {l.read ? "Read by the receiver." : "Not read yet."}
                  {l.senderDeleted ? " The sender has deleted it from their side." : ""}
                </div>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}
