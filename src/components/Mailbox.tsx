"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { SYSTEM_SENDERS } from "@/lib/mailtext";

type Sent = { id: string; to: string; body: string; createdAt: string };

type Mail = {
  id: string;
  from: string;
  subject: string;
  body: string;
  ocId: string | null;
  fromPlayer?: boolean;
  read: boolean;
  createdAt: string;
};

const BORDER = "#6b5d3a";

const small: CSSProperties = {
  padding: "2px 8px",
  fontSize: 11,
  border: `1px solid ${BORDER}`,
  background: "#1f2a25",
  color: "#e4dac3",
  cursor: "pointer",
  fontFamily: "inherit"
};

const linkBtn: CSSProperties = {
  background: "none",
  border: 0,
  padding: 0,
  color: "#d9c48f",
  fontSize: 12,
  cursor: "pointer",
  fontFamily: "inherit"
};

const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });

// [[u:Name]] becomes a bold link to that player (only the game writes these tags; a player's own are broken up when sent). In letters from the game itself, **text** becomes bold.
function renderText(text: string, system: boolean): ReactNode {
  const parts: ReactNode[] = [];
  const re = /\[\[u:([^\]]+)\]\]|\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[2] !== undefined && !system) {
      parts.push(match[0]);
    } else if (match[2] !== undefined) {
      parts.push(
        <strong key={`b${match.index}`} style={{ fontWeight: 700, color: "#fff4cf" }}>
          {match[2]}
        </strong>
      );
    } else {
      const name = match[1];
      parts.push(
        <Link
          key={`${match.index}-${name}`}
          href={`/profile/${encodeURIComponent(name)}`}
          style={{ fontWeight: 700, color: "#ffe08a", textDecoration: "underline", textDecorationColor: "#6b5d3a", textUnderlineOffset: 3 }}
        >
          {name}
        </Link>
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

type Line = { id: string; mine: boolean; body: string; at: string; unread: boolean };
type Thread = { name: string; fromPlayer: boolean; lines: Line[]; last: string; anyNew: boolean; lastReceived: Mail | null };

export default function MailboxSection({
  onOpenOc,
  onChanged,
  refreshKey = ""
}: {
  onOpenOc: () => void;
  onReply?: (name: string, quote?: { from: string; at: string; body: string }) => void;
  onChanged?: () => void;
  refreshKey?: string;
}) {
  const [mail, setMail] = useState<Mail[] | null>(null);
  const [sent, setSent] = useState<Sent[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [showBlocked, setShowBlocked] = useState(false);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  // New letters are lit while you are in the mailbox. Opening the mailbox marks
  // them read, so once you leave they are no longer lit.
  const [fresh, setFresh] = useState<string[]>([]);
  // The conversation that is open, and what is being typed into it.
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/mail", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      const list: Mail[] = j.messages ?? [];
      setMail(list);
      setSent(Array.isArray(j.sent) ? j.sent : []);
      setBlocked(Array.isArray(j.blocked) ? j.blocked : []);
      const newIds = list.filter((m) => !m.read).map((m) => m.id);
      if (newIds.length > 0) {
        setFresh((cur) => Array.from(new Set([...cur, ...newIds])));
        fetch("/api/mail", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "readAll" })
        })
          .then(() => onChangedRef.current?.())
          .catch(() => null);
      }
    } catch {
      /* keep what is on screen */
    }
  }, []);

  useEffect(() => {
    load();
    // refreshKey changes whenever a new letter arrives, so reload then.
  }, [load, refreshKey]);

  async function post(body: Record<string, unknown>) {
    await fetch("/api/mail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).catch(() => null);
    await load();
    onChanged?.();
  }

  // Letters from players are grouped into one conversation per person, with your own
  // letters to them mixed in. Letters from the game itself stay as separate cards.
  const { threads, systemMail } = useMemo(() => {
    const map = new Map<string, Thread>();
    const sys: Mail[] = [];
    const get = (name: string, fromPlayer: boolean) => {
      let t = map.get(name);
      if (!t) {
        t = { name, fromPlayer, lines: [], last: "", anyNew: false, lastReceived: null };
        map.set(name, t);
      }
      return t;
    };
    for (const m of mail ?? []) {
      if (SYSTEM_SENDERS.includes(m.from) || !m.fromPlayer) {
        sys.push(m);
        continue;
      }
      const t = get(m.from, true);
      t.lines.push({ id: m.id, mine: false, body: m.body, at: m.createdAt, unread: fresh.includes(m.id) });
      if (fresh.includes(m.id)) t.anyNew = true;
      if (!t.lastReceived || m.createdAt > t.lastReceived.createdAt) t.lastReceived = m;
    }
    for (const s of sent) {
      const t = get(s.to, true);
      t.lines.push({ id: s.id, mine: true, body: s.body, at: s.createdAt, unread: false });
    }
    const list = [...map.values()];
    for (const t of list) {
      t.lines.sort((a, b) => (a.at < b.at ? -1 : 1));
      t.last = t.lines.length ? t.lines[t.lines.length - 1].at : "";
    }
    list.sort((a, b) => (a.last < b.last ? 1 : -1));
    return { threads: list, systemMail: sys };
  }, [mail, sent, fresh]);

  const q = search.trim().toLowerCase();
  const shownThreads = threads.filter(
    (t) => !q || t.name.toLowerCase().includes(q) || t.lines.some((l) => l.body.toLowerCase().includes(q))
  );
  const shownSystem = systemMail.filter(
    (m) => !q || m.from.toLowerCase().includes(q) || m.subject.toLowerCase().includes(q) || m.body.toLowerCase().includes(q)
  );

  // The two kinds of row sit in one list, newest first.
  const rows = useMemo(() => {
    const out: { key: string; at: string; thread?: Thread; mail?: Mail }[] = [];
    for (const t of shownThreads) out.push({ key: `t:${t.name}`, at: t.last, thread: t });
    for (const m of shownSystem) out.push({ key: `m:${m.id}`, at: m.createdAt, mail: m });
    out.sort((a, b) => (a.at < b.at ? 1 : -1));
    return out;
  }, [shownThreads, shownSystem]);

  function toggleBox(key: string) {
    setPicked((cur) => (cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key]));
  }

  async function deleteSelected() {
    if (picked.length === 0) return;
    const names = picked.filter((k) => k.startsWith("t:")).map((k) => k.slice(2));
    const ids = picked.filter((k) => k.startsWith("m:")).map((k) => k.slice(2));
    if (names.length) await post({ action: "deleteThreads", names });
    if (ids.length) await post({ action: "deleteMany", ids });
    setPicked([]);
  }

  async function deleteAll() {
    if (!window.confirm("Delete every message in your mailbox?")) return;
    await post({ action: "deleteAll" });
    setPicked([]);
    setOpen(null);
  }

  async function sendReply(name: string) {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setNote("");
    try {
      const r = await fetch("/api/mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", to: name, body: text })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setDraft("");
        await load();
      } else {
        setNote(String(j.error ?? "That could not be sent."));
      }
    } catch {
      setNote("Could not reach the server.");
    } finally {
      setSending(false);
    }
  }

  async function blockPlayer(name: string) {
    if (!window.confirm(`Block ${name}? They will not be able to message you. You can still see and interact with them in the game.`)) return;
    await post({ action: "block", name });
  }

  function reportPlayer(t: Thread) {
    const quote = t.lastReceived ? t.lastReceived.body.slice(0, 300) : "";
    const qs = new URLSearchParams({ report: t.name, quote });
    window.location.href = `/helpdesk?${qs.toString()}`;
  }

  const openThread = open ? threads.find((t) => t.name === open) ?? null : null;

  // ---- One open conversation ----
  if (open) {
    const t = openThread;
    return (
      <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px", background: "linear-gradient(180deg, #8a7038, #4d3d1c)", border: "1px solid #b0904a" }}>
          <button type="button" style={{ ...linkBtn, color: "#f7efdb" }} onClick={() => { setOpen(null); setDraft(""); setNote(""); }}>
            ‹ Back
          </button>
          <span style={{ flex: 1, textAlign: "center", fontSize: 14, fontWeight: 700, color: "#f7efdb", fontFamily: "Georgia, serif", overflowWrap: "anywhere" }}>
            <Link href={`/profile/${encodeURIComponent(open)}`} style={{ color: "#f7efdb", textDecoration: "underline", textDecorationColor: "#b0904a", textUnderlineOffset: 3 }}>
              {open}
            </Link>
          </span>
          <span style={{ width: 40 }} />
        </div>

        <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
          {(t?.lines ?? []).length === 0 && <p className="flavour" style={{ fontSize: 12 }}>No messages yet.</p>}
          {(t?.lines ?? []).map((l) => (
            <div key={l.id} style={{ display: "flex", justifyContent: l.mine ? "flex-end" : "flex-start" }}>
              <div
                style={{
                  maxWidth: "86%",
                  minWidth: 0,
                  padding: "5px 8px",
                  border: `1px solid ${l.unread ? "#b0904a" : BORDER}`,
                  background: l.mine ? "#2a3a30" : l.unread ? "#26322c" : "#1f2a25"
                }}
              >
                <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 13, lineHeight: 1.4, color: "#efe6cf" }}>{l.body}</div>
                <div style={{ marginTop: 2, fontSize: 9, fontStyle: "italic", color: "#a89f86", textAlign: l.mine ? "right" : "left" }}>
                  {l.mine ? "You · " : ""}
                  {stamp(l.at)}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 8, display: "grid", gap: 4 }}>
          <textarea
            aria-label={`Reply to ${open}`}
            value={draft}
            maxLength={2000}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Write to ${open}…`}
            rows={3}
            style={{ width: "100%", boxSizing: "border-box", padding: "6px 8px", fontSize: 14, border: `1px solid ${BORDER}`, background: "#e8dcc0", color: "#100d0c", resize: "vertical", fontFamily: "inherit" }}
          />
          {note && <div style={{ fontSize: 12, color: "#f09a8c" }}>{note}</div>}
          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            <button type="button" className="button" style={{ padding: "5px 14px", fontSize: 12, opacity: !draft.trim() || sending ? 0.55 : 1 }} disabled={!draft.trim() || sending} onClick={() => sendReply(open)}>
              {sending ? "Sending…" : "Send"}
            </button>
            <span style={{ flex: 1 }} />
            <button type="button" style={linkBtn} onClick={() => blockPlayer(open)}>
              Block
            </button>
            <span style={{ color: BORDER }}>·</span>
            <button type="button" style={linkBtn} onClick={() => t && reportPlayer(t)}>
              Report
            </button>
            <span style={{ color: BORDER }}>·</span>
            <button
              type="button"
              style={linkBtn}
              onClick={async () => {
                if (!window.confirm(`Delete your whole conversation with ${open}?`)) return;
                await post({ action: "deleteThreads", names: [open] });
                setOpen(null);
              }}
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- The list ----
  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ display: "flex", gap: 4, alignItems: "center", marginTop: 0, flexWrap: "wrap" }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(query);
          }}
          style={{ display: "flex", gap: 4, flex: 1, minWidth: 150 }}
        >
          <input
            aria-label="Search messages"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value) setSearch("");
            }}
            placeholder="Find a conversation"
            style={{
              flex: 1,
              minWidth: 0,
              height: 24,
              padding: "0 6px",
              fontSize: 12,
              border: `1px solid ${BORDER}`,
              background: "#e8dcc0",
              color: "#100d0c"
            }}
          />
          <button type="submit" style={small}>
            Search
          </button>
        </form>
        <span style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11, color: "#c9bfa6" }}>
          Delete:
          <button type="button" style={small} onClick={deleteAll} disabled={!mail || (mail.length === 0 && sent.length === 0)}>
            All
          </button>
          <button type="button" style={{ ...small, opacity: picked.length ? 1 : 0.5 }} onClick={deleteSelected} disabled={picked.length === 0}>
            Selected
          </button>
        </span>
      </div>

      {blocked.length > 0 && (
        <div style={{ marginTop: 6, fontSize: 11, color: "#c9bfa6" }}>
          <button type="button" style={linkBtn} onClick={() => setShowBlocked((v) => !v)}>
            Blocked players ({blocked.length}) {showBlocked ? "▴" : "▾"}
          </button>
          {showBlocked && (
            <div style={{ marginTop: 4, display: "grid", gap: 3 }}>
              {blocked.map((n) => (
                <div key={n} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ overflowWrap: "anywhere" }}>{n}</span>
                  <button type="button" style={linkBtn} onClick={() => post({ action: "unblock", name: n })}>
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mail === null ? (
        <p className="flavour">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="flavour" style={{ fontSize: 12 }}>
          {search ? "Nothing matches that search." : "Your mailbox is empty."}
        </p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, marginTop: 8 }}>
          {rows.map((row) => {
            // A conversation with a player: one compact row, tap to open.
            if (row.thread) {
              const t = row.thread;
              const lastLine = t.lines[t.lines.length - 1];
              return (
                <div
                  key={row.key}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                    padding: "6px 8px",
                    border: `1px solid ${t.anyNew ? "#b0904a" : BORDER}`,
                    background: t.anyNew ? "#26322c" : "#1f2a25"
                  }}
                >
                  <input
                    type="checkbox"
                    aria-label={`Select conversation with ${t.name}`}
                    checked={picked.includes(row.key)}
                    onChange={() => toggleBox(row.key)}
                    style={{ width: 14, height: 14, margin: 0, flexShrink: 0 }}
                  />
                  <button
                    type="button"
                    onClick={() => { setOpen(t.name); setDraft(""); setNote(""); }}
                    style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: 0, padding: 0, color: "inherit", cursor: "pointer", fontFamily: "inherit" }}
                  >
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, color: "#f7efdb", overflowWrap: "anywhere" }}>
                        {t.name}
                        {t.anyNew && <span style={{ marginLeft: 6, fontSize: 9, letterSpacing: 0.6, color: "#ffe08a" }}>NEW</span>}
                      </span>
                      <span style={{ fontSize: 10, fontStyle: "italic", color: "#b7ad93", flexShrink: 0 }}>{stamp(t.last)}</span>
                    </div>
                    <div style={{ fontSize: 12, color: "#c9bfa6", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {lastLine?.mine ? "You: " : ""}
                      {lastLine?.body.replace(/\s+/g, " ")}
                    </div>
                  </button>
                  <span style={{ fontSize: 10, color: "#8f8873", flexShrink: 0 }}>{t.lines.length}</span>
                </div>
              );
            }

            // A letter from the game itself: shown as a card, as before.
            const m = row.mail as Mail;
            const lit = fresh.includes(m.id);
            const system = SYSTEM_SENDERS.includes(m.from);
            return (
              <div
                key={row.key}
                style={{
                  minWidth: 0,
                  overflow: "hidden",
                  border: `1px solid ${lit ? "#b0904a" : BORDER}`,
                  background: lit ? "#26322c" : "#1f2a25"
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 8px",
                    background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
                    borderBottom: "1px solid #b0904a"
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 13,
                      color: "#f7efdb",
                      fontWeight: 700,
                      textShadow: "0 1px 2px #000",
                      overflowWrap: "anywhere"
                    }}
                  >
                    {m.from}
                    {lit && <span style={{ marginLeft: 6, fontSize: 9, letterSpacing: 0.6, color: "#ffe08a" }}>NEW</span>}
                  </span>
                  <span style={{ fontSize: 10, fontStyle: "italic", color: "#efe3c3", flexShrink: 0 }}>{stamp(m.createdAt)}</span>
                </div>

                <div style={{ padding: "7px 8px 0", fontSize: 13, fontWeight: 700, color: "#ffe08a", overflowWrap: "anywhere" }}>
                  {renderText(m.subject, true)}
                </div>
                <p
                  style={{
                    margin: 0,
                    padding: "4px 8px 8px",
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    fontSize: 13,
                    lineHeight: 1.45,
                    color: lit ? "#fbf4de" : "#e0d7c0"
                  }}
                >
                  {renderText(m.body, system)}
                </p>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                    padding: "4px 8px",
                    borderTop: `1px solid ${BORDER}`,
                    background: "#171d1a",
                    flexWrap: "wrap"
                  }}
                >
                  <input
                    type="checkbox"
                    aria-label="Select message"
                    checked={picked.includes(row.key)}
                    onChange={() => toggleBox(row.key)}
                    style={{ width: 14, height: 14, margin: 0, flexShrink: 0 }}
                  />
                  <button type="button" style={linkBtn} onClick={() => post({ action: "delete", id: m.id })}>
                    Delete
                  </button>
                  {m.ocId && (
                    <>
                      <span style={{ color: BORDER }}>·</span>
                      <button type="button" style={linkBtn} onClick={onOpenOc}>
                        Organised Crime
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
