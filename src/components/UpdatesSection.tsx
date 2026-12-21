"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";

type Item = { id: string; title: string; body: string; authorName: string; kind?: string; createdAt: string };

const KINDS = ["Announcement", "Feature", "Update"];
const KIND_COLOUR: Record<string, string> = { Announcement: "#d9a63c", Feature: "#5fb07c", Update: "#5b9bd0" };
const NEW_MS = 24 * 60 * 60 * 1000;

function dayLabel(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London"
  });
}

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = {
  border: "1px solid #6b5d3a",
  borderTop: 0,
  background: "#1f2a25",
  padding: "8px 10px",
  fontSize: 13,
  lineHeight: 1.45
};
const field: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #a08340",
  borderRadius: 8,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 16,
  fontFamily: "inherit"
};

// Group the newest-first list into days: [["2026-12-03", [...]], ...]
function groupByDay(items: Item[]): [string, Item[]][] {
  const out: [string, Item[]][] = [];
  for (const u of items) {
    const day = new Date(u.createdAt).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
    const last = out[out.length - 1];
    if (last && last[0] === day) last[1].push(u);
    else out.push([day, [u]]);
  }
  return out;
}

export default function UpdatesSection() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState("Update");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/updates", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(d.error ?? "Updates could not be loaded.");
        return;
      }
      setItems(d.updates);
      setIsAdmin(Boolean(d.isAdmin));
    } catch {
      setErr("Updates could not be loaded.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function send(payload: Record<string, unknown>, after?: () => void) {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? "That could not be saved.");
      else {
        after?.();
        load();
      }
    } catch {
      setErr("That could not be saved.");
    }
    setBusy(false);
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Updates</div>
      {err && <p className="notice" style={{ color: "#f09a8c" }}>{err}</p>}

      {isAdmin && (
        <div style={{ ...box, borderRadius: "0 0 9px 9px", display: "grid", gap: 6 }}>
          <select value={kind} onChange={(e) => setKind(e.target.value)} style={field}>
            {KINDS.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
          <input value={title} maxLength={100} placeholder="Title" onChange={(e) => setTitle(e.target.value)} style={field} />
          <textarea value={body} rows={4} maxLength={5000} placeholder="What has changed?" onChange={(e) => setBody(e.target.value)} style={{ ...field, resize: "vertical" }} />
          <button
            type="button"
            className="button"
            disabled={busy || title.trim().length < 3 || body.trim().length < 3}
            onClick={() => send({ title, body, kind }, () => { setTitle(""); setBody(""); })}
            style={{ padding: "6px 12px", fontSize: 13 }}
          >
            Post update
          </button>
        </div>
      )}

      {items === null ? (
        !err && <p className="flavour">Loading…</p>
      ) : items.length === 0 ? (
        <div style={{ ...box, borderRadius: "0 0 9px 9px", color: "#b7ad93", textAlign: "center" }}>No updates yet.</div>
      ) : (
        groupByDay(items).map(([day, list]) => (
          <div key={day} style={{ marginTop: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 2px 6px" }}>
              <span style={{ flex: 1, height: 1, background: "linear-gradient(90deg, transparent, #8a7038)" }} />
              <span style={{ fontFamily: "Georgia, serif", fontSize: 13, color: "#d2b783", letterSpacing: 0.5, textAlign: "center" }}>
                {dayLabel(day)}
              </span>
              <span style={{ flex: 1, height: 1, background: "linear-gradient(270deg, transparent, #8a7038)" }} />
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              {list.map((u) => {
                const kind = u.kind ?? "Update";
                const colour = KIND_COLOUR[kind] ?? KIND_COLOUR.Update;
                const fresh = Date.now() - new Date(u.createdAt).getTime() < NEW_MS;
                return (
                  <article
                    key={u.id}
                    style={{
                      border: "1px solid #3d4a40",
                      borderLeft: `4px solid ${colour}`,
                      borderRadius: 9,
                      background: "linear-gradient(180deg, #243029, #1b2520)",
                      padding: "8px 10px 9px",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.5)"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                      <span
                        style={{
                          fontSize: 10,
                          letterSpacing: 0.6,
                          textTransform: "uppercase",
                          padding: "1px 7px",
                          borderRadius: 999,
                          color: "#14110a",
                          background: colour,
                          fontWeight: 700
                        }}
                      >
                        {kind}
                      </span>
                      {fresh && (
                        <span style={{ fontSize: 10, letterSpacing: 0.6, color: "#e4c04d", fontWeight: 700 }}>NEW</span>
                      )}
                      <span style={{ marginLeft: "auto", fontSize: 10, color: "#9d9580" }}>
                        {new Date(u.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}
                      </span>
                    </div>
                    <div style={{ fontFamily: "Georgia, serif", fontSize: 16, lineHeight: 1.25, color: "#f7efdb", overflowWrap: "anywhere" }}>
                      {u.title}
                    </div>
                    <div style={{ marginTop: 4, fontSize: 13, lineHeight: 1.45, color: "#d9cfb8", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {u.body}
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => send({ action: "delete", id: u.id })}
                        style={{ marginTop: 4, background: "none", border: 0, padding: 0, color: "#e4c04d", textDecoration: "underline", cursor: "pointer", fontSize: 10 }}
                      >
                        Delete
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
