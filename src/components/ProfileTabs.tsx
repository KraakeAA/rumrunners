"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

const bar: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontFamily: "Arial, Helvetica, sans-serif",
  fontWeight: 400,
  fontSize: 15,
  color: "#ffffff",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};
const cell: CSSProperties = { background: "#1f2a25", border: "1px solid #6b5d3a", padding: 6 };
const field: CSSProperties = {
  boxSizing: "border-box",
  padding: "5px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  minWidth: 0
};
const blue: CSSProperties = { padding: "4px 14px", fontSize: 13, cursor: "pointer" };

type Friend = { username: string; dead: boolean; online: boolean };

export function FriendsTab() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<{ username: string }[]>([]);
  const [sent, setSent] = useState<{ username: string }[]>([]);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/friends", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setFriends(j.friends ?? []);
      setPending(j.pending ?? []);
      setSent(j.sent ?? []);
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(payload: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    setNote("");
    try {
      const r = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setMsg(String(j.error ?? "That did not work."));
      else {
        setName("");
        setTicked({});
        if (j.message) setNote(String(j.message));
      }
      await load();
    } catch {
      setMsg("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = Object.keys(ticked).filter((k) => ticked[k]);

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {msg && (
        <div role="alert" style={{ padding: "8px 10px", textAlign: "center", fontSize: 13, color: "#fff", background: "#b3261e", border: "1px solid #7a1812" }}>
          {msg}
        </div>
      )}

      {note && (
        <div role="status" style={{ padding: "8px 10px", textAlign: "center", fontSize: 13, color: "#f1e8d3", background: "#2f5d3a", border: "1px solid #234a2d" }}>
          {note} Pending until they accept.
        </div>
      )}

      <section>
        <div style={bar}>Friends</div>
        {friends.length === 0 && sent.length === 0 && (
          <div style={{ ...cell, textAlign: "center", fontStyle: "italic", color: "#b7ad93" }}>You have no friends yet.</div>
        )}
        {friends.map((f) => (
          <div key={f.username} style={{ display: "flex", alignItems: "stretch", border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25" }}>
            <label style={{ display: "grid", placeItems: "center", width: 40, borderRight: "1px solid #6b5d3a" }}>
              <input
                type="checkbox"
                style={{ width: 18, height: 18 }}
                checked={Boolean(ticked[f.username])}
                onChange={() => setTicked({ ...ticked, [f.username]: !ticked[f.username] })}
              />
            </label>
            <a href={`/profile/${encodeURIComponent(f.username)}`} style={{ flex: 1, minWidth: 0, padding: "5px 10px", color: "#f1e8d3", textDecoration: "none", overflowWrap: "anywhere" }}>
              {f.username}
            </a>
            <div
              style={{
                width: "28%",
                display: "grid",
                placeItems: "center",
                fontWeight: 700,
                fontSize: 12,
                color: f.dead ? "#fff" : f.online ? "#00ff00" : "#b7ad93",
                background: f.dead ? "#5a4444" : "#17201c",
                borderLeft: "1px solid #6b5d3a"
              }}
            >
              {f.dead ? "DEAD" : f.online ? "ONLINE" : "OFFLINE"}
            </div>
          </div>
        ))}
        {sent.map((f) => (
          <div key={`sent-${f.username}`} style={{ display: "flex", alignItems: "stretch", border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25" }}>
            <div style={{ width: 40, borderRight: "1px solid #6b5d3a" }} />
            <a href={`/profile/${encodeURIComponent(f.username)}`} style={{ flex: 1, minWidth: 0, padding: "5px 10px", color: "#b7ad93", textDecoration: "none", overflowWrap: "anywhere" }}>
              {f.username}
            </a>
            <div style={{ width: "28%", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 12, color: "#f0c14b", background: "#17201c", borderLeft: "1px solid #6b5d3a" }}>
              PENDING
            </div>
          </div>
        ))}
      </section>

      <section>
        <div style={bar}>Add/Remove</div>
        <div style={{ ...cell, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input
            aria-label="Add friend"
            placeholder="Player name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ ...field, flex: 1, minWidth: 120, height: 30, padding: "0 8px" }}
          />
          <button className="button" style={{ ...blue, opacity: busy || !name.trim() ? 0.6 : 1 }} disabled={busy || !name.trim()} onClick={() => act({ action: "add", username: name })}>
            Add!
          </button>
          <button className="button" style={{ ...blue, opacity: busy || chosen.length === 0 ? 0.6 : 1 }} disabled={busy || chosen.length === 0} onClick={() => act({ action: "remove", usernames: chosen })}>
            Remove!
          </button>
        </div>
      </section>

      <section>
        <div style={bar}>Pending friend requests</div>
        {pending.length === 0 ? (
          <div style={{ ...cell, textAlign: "center", fontStyle: "italic", color: "#b7ad93" }}>No-one is waiting to be friends with you</div>
        ) : (
          pending.map((p) => (
            <div key={p.username} style={{ ...cell, borderTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{p.username}</span>
              <button className="button" style={blue} disabled={busy} onClick={() => act({ action: "accept", username: p.username })}>
                Accept
              </button>
              <button className="button" style={blue} disabled={busy} onClick={() => act({ action: "decline", username: p.username })}>
                Decline
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

type Row = { name: string; seconds: number };

function clock(total: number) {
  const s = Math.max(0, total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}h ${m}m ${sec}s` : m > 0 ? `${m}m ${sec}s` : `${sec}s`;
}

export function TimersTab() {
  const [rows, setRows] = useState<{ title: string; items: Row[] }[] | null>(null);
  const [, setTick] = useState(0);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/timers", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setRows([
        { title: "Crimes", items: j.crimes ?? [] },
        { title: "Auto Theft", items: j.thefts ?? [] },
        { title: "Other", items: j.others ?? [] }
      ]);
      setLoadedAt(Date.now());
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    load();
    const a = window.setInterval(() => setTick((n) => n + 1), 1000);
    const b = window.setInterval(load, 30000);
    return () => {
      window.clearInterval(a);
      window.clearInterval(b);
    };
  }, [load]);

  if (!rows) return <div style={{ padding: 8, color: "#b7ad93" }}>Loading…</div>;
  const spent = Math.floor((Date.now() - loadedAt) / 1000);
  const any = rows.some((g) => g.items.some((i) => i.seconds - spent > 0));

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={bar}>Timers</div>
      {!any && <div style={{ ...cell, textAlign: "center", fontStyle: "italic", color: "#b7ad93" }}>Nothing is counting down.</div>}
      {rows.map((g) => {
        const live = g.items.filter((i) => i.seconds - spent > 0);
        if (live.length === 0) return null;
        return (
          <section key={g.title}>
            <div style={{ ...bar, fontSize: 13, padding: "4px 8px" }}>{g.title}</div>
            {live.map((i) => (
              <div key={i.name} style={{ ...cell, borderTop: 0, display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span>{i.name}</span>
                <strong style={{ color: "#e4c04d" }}>{clock(i.seconds - spent)}</strong>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
