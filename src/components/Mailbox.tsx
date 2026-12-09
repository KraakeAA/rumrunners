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
type Thread = { name: string; lines: Line[]; last: string; anyNew: boolean; lastReceived: Mail | null };

const fullStamp = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/London" });

// One conversation with a player, laid out like a quoted email thread: newest first, each
// letter headed "On <date> <name> wrote:". The box scrolls up and down; you don't open it.
function ThreadBox({
  t,
  picked,
  onPick,
  onBlock,
  onReport,
  onDelete,
  onReply
}: {
  t: Thread;
  picked: boolean;
  onPick: () => void;
  onBlock: () => void;
  onReport: () => void;
  onDelete: () => void;
  onReply: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const newestFirst = [...t.lines].reverse();

  return (
    <div style={{ border: `1px solid ${t.anyNew ? "#b0904a" : BORDER}`, background: "#1f2a25", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 8px", background: "linear-gradient(180deg, #8a7038, #4d3d1c)", borderBottom: "1px solid #b0904a" }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: "#f7efdb", textShadow: "0 1px 2px #000", overflowWrap: "anywhere" }}>
          <Link href={`/profile/${encodeURIComponent(t.name)}`} style={{ color: "#f7efdb", textDecoration: "underline", textDecorationColor: "#b0904a", textUnderlineOffset: 3 }}>
            {t.name}
          </Link>
          {t.anyNew && <span style={{ marginLeft: 6, fontSize: 9, letterSpacing: 0.6, color: "#ffe08a" }}>NEW</span>}
        </span>
        <span style={{ fontSize: 10, fontStyle: "italic", color: "#efe3c3", flexShrink: 0 }}>{fullStamp(t.last)}</span>
      </div>

      <div style={{ maxHeight: expanded ? "none" : 330, overflowY: expanded ? "visible" : "auto", WebkitOverflowScrolling: "touch", padding: "6px 8px", fontSize: 13, lineHeight: 1.4, color: "#e0d7c0" }}>
        {newestFirst.map((l, i) => (
          <div key={l.id}>
            {i > 0 && <div style={{ margin: "6px 0", color: "#6b5d3a", overflow: "hidden", whiteSpace: "nowrap" }}>--------------------------------------------------</div>}
            <div style={{ fontWeight: 700, color: l.unread ? "#ffe08a" : "#f1e8d3" }}>
              On {fullStamp(l.at)} {l.mine ? "You" : t.name} wrote:
            </div>
            <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{renderText(l.body, false)}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "4px 8px", borderTop: `1px solid ${BORDER}`, background: "#171d1a", flexWrap: "wrap" }}>
        <input type="checkbox" aria-label={`Select conversation with ${t.name}`} checked={picked} onChange={onPick} style={{ width: 14, height: 14, margin: 0, flexShrink: 0 }} />
        <button type="button" style={linkBtn} onClick={onDelete}>Delete conversation</button>
        <span style={{ color: BORDER }}>·</span>
        <button type="button" style={linkBtn} onClick={onBlock}>Block</button>
        <span style={{ color: BORDER }}>·</span>
        <button type="button" style={linkBtn} onClick={onReport}>Report</button>
        <span style={{ color: BORDER }}>·</span>
        <button type="button" style={linkBtn} onClick={onReply}>Reply</button>
        {t.lines.length > 2 && (
          <button type="button" style={{ ...linkBtn, marginLeft: "auto", textAlign: "right" }} onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Collapse conversation" : "View entire conversation"}
          </button>
        )}
      </div>
    </div>
  );
}

const FAST = ["Thanks!", "Sounds good.", "Not right now.", "Cheers, speak soon.", "Who is this?"];

// The Send Letter page: opens when you press Reply, and says so once the letter has gone.
function ComposeView({ t, onSend, onBack }: { t: Thread; onSend: (text: string) => Promise<string | null>; onBack: () => void }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const last = [...t.lines].reverse().find((l) => !l.mine);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setNote(null);
    const err = await onSend(body);
    if (err) setNote({ ok: false, text: err });
    else {
      setText("");
      setNote({ ok: true, text: `Message sent to ${t.name}.` });
    }
    setSending(false);
  }

  const bar: CSSProperties = { padding: "5px 8px", textAlign: "center", fontSize: 14, color: "#f7efdb", fontWeight: 700, textShadow: "0 1px 2px #000", background: "linear-gradient(180deg, #8a7038, #4d3d1c)", borderBottom: "1px solid #b0904a" };
  const field: CSSProperties = { width: "100%", boxSizing: "border-box", border: `1px solid ${BORDER}`, background: "#e8dcc0", color: "#100d0c", fontFamily: "inherit", fontSize: 16 };

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, border: `1px solid ${BORDER}`, background: "#1f2a25" }}>
      <div style={bar}>Send Letter</div>
      <div style={{ padding: 8, display: "grid", gap: 6 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#c9bfa6" }}>To:</div>
        <input readOnly value={t.name} aria-label="To" style={{ ...field, height: 28, padding: "0 6px" }} />
        <div style={{ fontSize: 12, fontWeight: 700, color: "#c9bfa6" }}>Reply:</div>
        <select
          aria-label="Fast respond"
          value=""
          onChange={(e) => e.target.value && setText(e.target.value)}
          style={{ ...field, height: 28, padding: "0 4px" }}
        >
          <option value="">Fast respond: --</option>
          {FAST.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
        <textarea
          aria-label="Your reply"
          value={text}
          maxLength={2000}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          style={{ ...field, height: 150, padding: 6, resize: "vertical" }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" style={linkBtn} onClick={onBack}>‹ Back to mailbox</button>
          {note && <span style={{ fontSize: 12, color: note.ok ? "#9fd39a" : "#f09a8c", flex: 1, textAlign: "center" }}>{note.text}</span>}
          <button type="button" style={{ ...small, marginLeft: "auto", padding: "4px 14px", fontSize: 13, opacity: !text.trim() || sending ? 0.55 : 1 }} disabled={!text.trim() || sending} onClick={send}>
            {sending ? "…" : "Send!"}
          </button>
        </div>
      </div>
      {last && (
        <>
          <div style={{ ...bar, fontSize: 12, fontWeight: 400, textAlign: "left", background: "#171d1a", borderBottom: `1px solid ${BORDER}`, borderTop: `1px solid ${BORDER}`, textShadow: "none" }}>Last message:</div>
          <div style={{ padding: "6px 8px", fontSize: 13, lineHeight: 1.4, color: "#e0d7c0" }}>
            <div style={{ fontWeight: 700, color: "#f1e8d3" }}>On {fullStamp(last.at)} {t.name} wrote:</div>
            <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{renderText(last.body, false)}</div>
          </div>
        </>
      )}
    </div>
  );
}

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
  // Player messages and game notifications are kept apart.
  const [tab, setTab] = useState<"messages" | "notices">("messages");
  const [composeTo, setComposeTo] = useState<Thread | null>(null);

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
  // letters to them mixed in. Letters from the game itself are notifications.
  const { threads, notices } = useMemo(() => {
    const map = new Map<string, Thread>();
    const sys: Mail[] = [];
    const get = (name: string) => {
      let t = map.get(name);
      if (!t) {
        t = { name, lines: [], last: "", anyNew: false, lastReceived: null };
        map.set(name, t);
      }
      return t;
    };
    for (const m of mail ?? []) {
      if (SYSTEM_SENDERS.includes(m.from) || !m.fromPlayer || m.ocId) {
        sys.push(m);
        continue;
      }
      const t = get(m.from);
      t.lines.push({ id: m.id, mine: false, body: m.body, at: m.createdAt, unread: fresh.includes(m.id) });
      if (fresh.includes(m.id)) t.anyNew = true;
      if (!t.lastReceived || m.createdAt > t.lastReceived.createdAt) t.lastReceived = m;
    }
    for (const s of sent) {
      get(s.to).lines.push({ id: s.id, mine: true, body: s.body, at: s.createdAt, unread: false });
    }
    const list = [...map.values()];
    for (const t of list) {
      t.lines.sort((a, b) => (a.at < b.at ? -1 : 1));
      t.last = t.lines.length ? t.lines[t.lines.length - 1].at : "";
    }
    list.sort((a, b) => (a.last < b.last ? 1 : -1));
    return { threads: list, notices: sys };
  }, [mail, sent, fresh]);

  const q = search.trim().toLowerCase();
  const shownThreads = threads.filter(
    (t) => !q || t.name.toLowerCase().includes(q) || t.lines.some((l) => l.body.toLowerCase().includes(q))
  );
  const shownNotices = notices.filter(
    (m) => !q || m.from.toLowerCase().includes(q) || m.subject.toLowerCase().includes(q) || m.body.toLowerCase().includes(q)
  );

  const newMessages = threads.filter((t) => t.anyNew).length;
  const newNotices = notices.filter((m) => fresh.includes(m.id)).length;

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

  // "All" clears only the tab you are looking at.
  async function deleteAll() {
    if (tab === "messages") {
      if (!window.confirm("Delete every conversation with other players?")) return;
      await post({ action: "deleteThreads", names: threads.map((t) => t.name) });
    } else {
      if (!window.confirm("Delete every notification?")) return;
      await post({ action: "deleteMany", ids: notices.map((m) => m.id) });
    }
    setPicked([]);
  }

  async function sendTo(name: string, text: string): Promise<string | null> {
    try {
      const r = await fetch("/api/mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", to: name, body: text })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return String(j.error ?? "That could not be sent.");
      await load();
      return null;
    } catch {
      return "Could not reach the server.";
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

  const tabBtn = (key: "messages" | "notices"): CSSProperties => ({
    flex: 1,
    padding: "6px 0",
    fontFamily: "Georgia, serif",
    fontSize: 13,
    cursor: "pointer",
    color: tab === key ? "#f7efdb" : "#b7ad93",
    background: tab === key ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
    border: "1px solid #6b5d3a"
  });

  // Keep the open reply page in step with the freshest copy of the conversation.
  const composing = composeTo ? threads.find((x) => x.name === composeTo.name) ?? composeTo : null;
  if (composing) {
    return <ComposeView t={composing} onSend={(text) => sendTo(composing.name, text)} onBack={() => setComposeTo(null)} />;
  }

  const empty = tab === "messages" ? shownThreads.length === 0 : shownNotices.length === 0;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ display: "flex" }}>
        <button type="button" style={tabBtn("messages")} onClick={() => { setTab("messages"); setPicked([]); }}>
          Messages{newMessages > 0 ? ` (${newMessages})` : ""}
        </button>
        <button type="button" style={tabBtn("notices")} onClick={() => { setTab("notices"); setPicked([]); }}>
          Notifications{newNotices > 0 ? ` (${newNotices})` : ""}
        </button>
      </div>

      <div style={{ display: "flex", gap: 4, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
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
            placeholder={tab === "messages" ? "Find a conversation" : "Find a notification"}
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
          <button type="button" style={small} onClick={deleteAll} disabled={!mail || empty}>
            All
          </button>
          <button type="button" style={{ ...small, opacity: picked.length ? 1 : 0.5 }} onClick={deleteSelected} disabled={picked.length === 0}>
            Selected
          </button>
        </span>
      </div>

      {tab === "messages" && blocked.length > 0 && (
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
      ) : empty ? (
        <p className="flavour" style={{ fontSize: 12 }}>
          {search ? "Nothing matches that search." : tab === "messages" ? "No messages from players yet." : "No notifications."}
        </p>
      ) : tab === "messages" ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, marginTop: 8 }}>
          {shownThreads.map((t) => (
            <ThreadBox
              key={t.name}
              t={t}
              picked={picked.includes(`t:${t.name}`)}
              onPick={() => toggleBox(`t:${t.name}`)}
              onBlock={() => blockPlayer(t.name)}
              onReport={() => reportPlayer(t)}
              onDelete={async () => {
                if (!window.confirm(`Delete your whole conversation with ${t.name}?`)) return;
                await post({ action: "deleteThreads", names: [t.name] });
              }}
              onReply={() => setComposeTo(t)}
            />
          ))}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, marginTop: 8 }}>
          {shownNotices.map((m) => {
            const lit = fresh.includes(m.id);
            const system = SYSTEM_SENDERS.includes(m.from);
            return (
              <div
                key={m.id}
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
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: "#f7efdb", fontWeight: 700, textShadow: "0 1px 2px #000", overflowWrap: "anywhere" }}>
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

                <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "4px 8px", borderTop: `1px solid ${BORDER}`, background: "#171d1a", flexWrap: "wrap" }}>
                  <input
                    type="checkbox"
                    aria-label="Select notification"
                    checked={picked.includes(`m:${m.id}`)}
                    onChange={() => toggleBox(`m:${m.id}`)}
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
