"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";

type Line = { id: string; name: string; rank: string; role: string; body: string; mine: boolean; reports: number; at: string };

const BORDER = "#6b5d3a";
const POLL_MS = 3000;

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

const tiny: CSSProperties = {
  padding: "1px 7px",
  fontSize: 11,
  border: `1px solid ${BORDER}`,
  background: "#1f2a25",
  color: "#e4dac3",
  cursor: "pointer",
  fontFamily: "inherit"
};

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

// The global chat: everyone in the game, one room. Lines are fetched every few seconds while the page is open.
export default function ChatSection() {
  const [lines, setLines] = useState<Line[]>([]);
  const [canPost, setCanPost] = useState(true);
  const [staff, setStaff] = useState(0);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/chat", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setLines(d.messages ?? []);
      setCanPost(Boolean(d.canPost));
      setStaff(Number(d.staff) || 0);
    } catch {
      // Try again on the next tick.
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  // Stay at the newest line, unless the player has scrolled up to read.
  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const act = async (payload: Record<string, string>, done: string) => {
    setNote("");
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNote(d.error ?? "Something went wrong.");
      return false;
    }
    if (done) setNote(done);
    setOpen("");
    load();
    return true;
  };

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    stick.current = true;
    const ok = await act({ action: "send", body: t }, "");
    if (ok) setText("");
    setSending(false);
  };

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
      <div style={bar}>Chat</div>
      <div style={{ border: `1px solid ${BORDER}`, borderTop: 0, background: "#1f2a25", color: "#f1e8d3" }}>
        <div
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          }}
          style={{ height: "55vh", minHeight: 260, overflowY: "auto", padding: "6px 8px", fontSize: 13, lineHeight: 1.4 }}
        >
          {lines.length === 0 && <div style={{ color: "#b7ad93", textAlign: "center", paddingTop: 20 }}>Quiet in here. Say something.</div>}
          {lines.map((m) => (
            <div key={m.id} style={{ padding: "2px 0", wordBreak: "break-word" }}>
              <span style={{ color: "#8f8670", fontSize: 11 }}>{clock(m.at)} </span>
              <Link
                href={`/profile/${encodeURIComponent(m.name)}`}
                style={{ color: m.role ? "#e7c76a" : m.mine ? "#9fd0a4" : "#d9c48f", fontWeight: 700, textDecoration: "none" }}
              >
                {m.name}
              </Link>
              {m.role && <span style={{ color: "#e7c76a", fontSize: 10 }}> [{m.role}]</span>}
              <span style={{ color: "#8f8670" }}>: </span>
              <span>{m.body}</span>
              {staff >= 2 && m.reports > 0 && <span style={{ color: "#c4857d", fontSize: 11 }}> ⚑{m.reports}</span>}
              {(!m.mine || staff >= 2) && (
                <button
                  type="button"
                  aria-label="Options"
                  onClick={() => setOpen(open === m.id ? "" : m.id)}
                  style={{ ...tiny, border: 0, background: "none", color: "#8f8670", padding: "0 5px" }}
                >
                  ⋯
                </button>
              )}
              {open === m.id && (
                <div style={{ display: "flex", gap: 4, margin: "3px 0 3px 36px" }}>
                  {!m.mine && (
                    <button type="button" style={tiny} onClick={() => act({ action: "report", id: m.id }, "Reported. A moderator will look.")}>
                      Report
                    </button>
                  )}
                  {!m.mine && m.role === "" && (
                    <button type="button" style={tiny} onClick={() => act({ action: "block", name: m.name }, `${m.name} is blocked. Their chat lines and letters are hidden from you.`)}>
                      Block
                    </button>
                  )}
                  {staff >= 2 && (
                    <button type="button" style={{ ...tiny, color: "#c4857d" }} onClick={() => act({ action: "delete", id: m.id }, "Removed.")}>
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {note && <div style={{ padding: "4px 8px", fontSize: 12, color: "#d9c48f", borderTop: `1px solid ${BORDER}` }}>{note}</div>}

        <div style={{ borderTop: `1px solid ${BORDER}`, padding: 6 }}>
          {canPost ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              style={{ display: "flex", gap: 6 }}
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={300}
                placeholder="Say something..."
                aria-label="Chat message"
                style={{ flex: 1, minWidth: 0, padding: "6px 8px", fontSize: 16, background: "#151d19", border: `1px solid ${BORDER}`, color: "#f1e8d3", fontFamily: "inherit" }}
              />
              <button type="submit" disabled={sending || !text.trim()} style={{ ...tiny, padding: "6px 14px", fontSize: 13 }}>
                Send
              </button>
            </form>
          ) : (
            <div style={{ fontSize: 12, color: "#d9c48f", textAlign: "center", padding: "4px 0" }}>
              You can read the chat, but you need a verified e-mail address to post. Open the Account tab in your profile to get the link.
            </div>
          )}
          <div style={{ fontSize: 10, color: "#8f8670", textAlign: "center", marginTop: 5 }}>
            By chatting you agree to the <Link href="/termsofservice" style={{ color: "#b7ad93" }}>Terms of Service</Link>. No abuse, hate or spam. Reported lines are reviewed and offenders are banned.
          </div>
        </div>
      </div>
    </div>
  );
}
