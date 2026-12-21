"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { TIMER_GROUPS, timerClock, type TimerRow } from "@/lib/timers";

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
  borderRadius: 8,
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
        <div role="alert" style={{ padding: "8px 10px", textAlign: "center", fontSize: 13, color: "#fff", background: "#b3261e", border: "1px solid #7a1812", borderRadius: 9 }}>
          {msg}
        </div>
      )}

      {note && (
        <div role="status" style={{ padding: "8px 10px", textAlign: "center", fontSize: 13, color: "#f1e8d3", background: "#2f5d3a", border: "1px solid #234a2d" }}>
          {note} Pending until they accept.
        </div>
      )}

      <section style={{ borderRadius: 9, overflow: "hidden" }}>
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

      <section style={{ borderRadius: 9, overflow: "hidden" }}>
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

      <section style={{ borderRadius: 9, overflow: "hidden" }}>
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

// Every timer, with a tick box for whether it shows on the menu.
export function TimersTab() {
  const [rows, setRows] = useState<TimerRow[] | null>(null);
  const [show, setShow] = useState<string[]>([]);
  const [loadedAt, setLoadedAt] = useState(0);
  const [msg, setMsg] = useState("");
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/timers", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setRows(Array.isArray(j.timers) ? j.timers : []);
      setShow(Array.isArray(j.show) ? j.show : []);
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

  async function save(next: string[]) {
    const before = show;
    setShow(next);
    setMsg("");
    try {
      const r = await fetch("/api/timers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ show: next })
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setShow(before);
        setMsg(String(j.error ?? "That did not save."));
        return;
      }
      window.dispatchEvent(new Event("rr:timers"));
    } catch {
      setShow(before);
      setMsg("Could not reach the server.");
    }
  }

  if (!rows) return <div style={{ padding: 8, color: "#b7ad93" }}>Loading…</div>;
  const spent = Math.floor((Date.now() - loadedAt) / 1000);
  const toggle = (key: string) => save(show.includes(key) ? show.filter((k) => k !== key) : [...show, key]);

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ borderRadius: 9, overflow: "hidden" }}>
      <div style={bar}>Timers</div>
      <div style={{ ...cell, fontSize: 13, color: "#c9bfa6", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ flex: 1, minWidth: 160 }}>Tick a timer to show it on your menu.</span>
        <button className="button" style={blue} onClick={() => save(rows.map((t) => t.key))}>
          All
        </button>
        <button className="button" style={blue} onClick={() => save([])}>
          None
        </button>
      </div>
      </div>
      {msg && (
        <div role="alert" style={{ padding: "8px 10px", textAlign: "center", fontSize: 13, color: "#fff", background: "#b3261e", border: "1px solid #7a1812", borderRadius: 9 }}>
          {msg}
        </div>
      )}
      {TIMER_GROUPS.map((g) => {
        const list = rows.filter((t) => t.group === g);
        if (list.length === 0) return null;
        return (
          <section key={g} style={{ borderRadius: 9, overflow: "hidden" }}>
            <div style={{ ...bar, fontSize: 13, padding: "4px 8px" }}>{g}</div>
            {list.map((t) => {
              const s = t.seconds - spent;
              return (
                <label
                  key={t.key}
                  style={{ ...cell, borderTop: 0, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}
                >
                  <input type="checkbox" style={{ width: 18, height: 18 }} checked={show.includes(t.key)} onChange={() => toggle(t.key)} />
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{t.name}</span>
                  <strong style={{ color: s > 0 ? "#e4c04d" : "#6fcf6f" }}>{s > 0 ? timerClock(s) : t.ready}</strong>
                </label>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
