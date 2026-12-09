"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";

type Line = { id: string; name: string; rank: string; role: string; body: string; mine: boolean; reports: number; at: string };

const BORDER = "#3d4a41";
const GOLD = "#d9c48f";
const POLL_MS = 3000;
const GROUP_MS = 2 * 60_000; // lines from one person this close together share a name

const header: CSSProperties = {
  padding: "7px 10px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  borderRadius: "10px 10px 0 0",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  letterSpacing: 0.3,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};

const tiny: CSSProperties = {
  padding: "2px 9px",
  fontSize: 11,
  borderRadius: 999,
  border: `1px solid ${BORDER}`,
  background: "#1d2823",
  color: "#e4dac3",
  cursor: "pointer",
  fontFamily: "inherit"
};

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

// A steady colour for each name, so people are easy to tell apart.
const HUES = [8, 28, 48, 95, 150, 185, 215, 265, 300, 335];
function hueOf(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length];
}

function Avatar({ name, role }: { name: string; role: string }) {
  const hue = hueOf(name);
  return (
    <span
      aria-hidden="true"
      style={{
        flexShrink: 0,
        width: 26,
        height: 26,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        fontSize: 12,
        fontWeight: 700,
        color: "#fff",
        background: `linear-gradient(180deg, hsl(${hue} 38% 38%), hsl(${hue} 40% 24%))`,
        border: `1px solid ${role ? "#e7c76a" : `hsl(${hue} 35% 52%)`}`,
        textShadow: "0 1px 2px #000"
      }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

// The global chat: everyone in the game, one room. Lines are fetched every few seconds while the page is open.
export default function ChatSection() {
  const [lines, setLines] = useState<Line[]>([]);
  const [canPost, setCanPost] = useState(true);
  const [staff, setStaff] = useState(0);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState("");
  const [sending, setSending] = useState(false);
  const [fresh, setFresh] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/chat", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      const next: Line[] = d.messages ?? [];
      setLines(next);
      setCanPost(Boolean(d.canPost));
      setStaff(Number(d.staff) || 0);
      if (!stick.current && next.length > lastCount.current) setFresh((n) => n + (next.length - lastCount.current));
      lastCount.current = next.length;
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

  const toBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    stick.current = true;
    setFresh(0);
  };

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
      <div style={header}>
        <span aria-hidden="true" style={{ fontSize: 13 }}>💬</span>
        Chat
        <span style={{ fontSize: 10, color: "#e8d9ae", opacity: 0.85 }}>· everyone</span>
      </div>

      <div
        style={{
          position: "relative",
          border: `1px solid ${BORDER}`,
          borderTop: 0,
          borderRadius: "0 0 10px 10px",
          background: "linear-gradient(180deg, #1d2823, #151d19)",
          color: "#f1e8d3",
          overflow: "hidden"
        }}
      >
        <div
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            if (stick.current) setFresh(0);
          }}
          style={{
            height: "calc(100dvh - 270px)",
            minHeight: 280,
            overflowY: "auto",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
            padding: "8px 8px 4px",
            fontSize: 13,
            lineHeight: 1.35
          }}
        >
          {lines.length === 0 && (
            <div style={{ color: "#8f8670", textAlign: "center", paddingTop: 40, fontStyle: "italic" }}>
              Quiet in here. Say something.
            </div>
          )}

          {lines.map((m, i) => {
            const prev = lines[i - 1];
            const grouped = !!prev && prev.name === m.name && new Date(m.at).getTime() - new Date(prev.at).getTime() < GROUP_MS;
            const showOptions = open === m.id;
            return (
              <div
                key={m.id}
                style={{
                  display: "flex",
                  gap: 6,
                  alignItems: "flex-start",
                  flexDirection: m.mine ? "row-reverse" : "row",
                  marginTop: grouped ? 2 : 9
                }}
              >
                <div style={{ width: 26, flexShrink: 0 }}>{!grouped && !m.mine && <Avatar name={m.name} role={m.role} />}</div>

                <div style={{ maxWidth: "80%", minWidth: 0, display: "flex", flexDirection: "column", alignItems: m.mine ? "flex-end" : "flex-start" }}>
                  {!grouped && !m.mine && (
                    <div style={{ display: "flex", alignItems: "baseline", gap: 5, margin: "0 4px 2px", fontSize: 11 }}>
                      <Link
                        href={`/profile/${encodeURIComponent(m.name)}`}
                        style={{ color: m.role ? "#e7c76a" : GOLD, fontWeight: 700, textDecoration: "none" }}
                      >
                        {m.name}
                      </Link>
                      {m.role && (
                        <span style={{ fontSize: 9, color: "#2a2210", background: "#e7c76a", borderRadius: 4, padding: "0 4px", fontWeight: 700 }}>
                          {m.role.toUpperCase()}
                        </span>
                      )}
                      <span style={{ color: "#7d7560", fontSize: 10 }}>{m.rank}</span>
                    </div>
                  )}

                  <div
                    onClick={() => (!m.mine || staff >= 2 ? setOpen(showOptions ? "" : m.id) : undefined)}
                    style={{
                      padding: "5px 10px",
                      wordBreak: "break-word",
                      borderRadius: m.mine ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                      background: m.mine ? "linear-gradient(180deg, #34452c, #263321)" : "#25312b",
                      border: `1px solid ${m.mine ? "#587545" : "#34423a"}`,
                      color: "#f1e8d3",
                      cursor: !m.mine || staff >= 2 ? "pointer" : "default"
                    }}
                  >
                    {m.body}
                    {staff >= 2 && m.reports > 0 && <span style={{ color: "#e08f7f", fontSize: 11 }}> ⚑{m.reports}</span>}
                  </div>

                  <div style={{ margin: "1px 5px 0", fontSize: 9, color: "#6f6853" }}>{clock(m.at)}</div>

                  {showOptions && (
                    <div style={{ display: "flex", gap: 4, margin: "3px 2px 0" }}>
                      {!m.mine && (
                        <button type="button" style={tiny} onClick={() => act({ action: "report", id: m.id }, "Reported. A moderator will look.")}>
                          Report
                        </button>
                      )}
                      {!m.mine && m.role === "" && (
                        <button
                          type="button"
                          style={tiny}
                          onClick={() => act({ action: "block", name: m.name }, `${m.name} is blocked. Their chat lines and letters are hidden from you.`)}
                        >
                          Block
                        </button>
                      )}
                      {staff >= 2 && (
                        <button type="button" style={{ ...tiny, color: "#e08f7f" }} onClick={() => act({ action: "delete", id: m.id }, "Removed.")}>
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {fresh > 0 && (
          <button
            type="button"
            onClick={toBottom}
            style={{
              ...tiny,
              position: "absolute",
              left: "50%",
              transform: "translateX(-50%)",
              bottom: 92,
              padding: "3px 12px",
              background: "#8a7038",
              border: "1px solid #b0904a",
              color: "#f7efdb",
              boxShadow: "0 2px 8px rgba(0,0,0,0.5)"
            }}
          >
            ↓ {fresh} new
          </button>
        )}

        {note && (
          <div style={{ padding: "4px 10px", fontSize: 11, color: GOLD, borderTop: `1px solid ${BORDER}`, background: "#111813" }}>{note}</div>
        )}

        <div style={{ borderTop: `1px solid ${BORDER}`, padding: "7px 8px 6px", background: "#111813" }}>
          {canPost ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              style={{ display: "flex", gap: 6, alignItems: "center" }}
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={300}
                placeholder="Say something..."
                aria-label="Chat message"
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 34,
                  padding: "0 14px",
                  fontSize: 16,
                  borderRadius: 999,
                  background: "#1a231e",
                  border: `1px solid ${BORDER}`,
                  color: "#f1e8d3",
                  fontFamily: "inherit",
                  outline: "none"
                }}
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                aria-label="Send"
                style={{
                  flexShrink: 0,
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  border: "1px solid #b0904a",
                  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
                  color: "#f7efdb",
                  fontSize: 15,
                  cursor: "pointer",
                  opacity: sending || !text.trim() ? 0.45 : 1
                }}
              >
                ➤
              </button>
            </form>
          ) : (
            <div style={{ fontSize: 12, color: GOLD, textAlign: "center", padding: "6px 0" }}>
              You can read the chat, but you need a verified e-mail address to post. Open the Account tab in your profile to get the link.
            </div>
          )}
          <div style={{ fontSize: 9, color: "#6f6853", textAlign: "center", marginTop: 5, lineHeight: 1.3 }}>
            By chatting you agree to the{" "}
            <Link href="/termsofservice" style={{ color: "#8f8670" }}>
              Terms of Service
            </Link>
            . No abuse, hate or spam. Reported lines are reviewed and offenders are banned.
          </div>
        </div>
      </div>
    </div>
  );
}
