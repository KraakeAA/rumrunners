"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import ImagePicker from "@/components/ImagePicker";
import { withImages } from "@/lib/imgtags";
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

// [[u:Name]] becomes a bold link to that player (only the game writes these tags; a player's own are broken up when sent). In letters from the game itself, **text** becomes bold.
function renderText(text: string, system: boolean): ReactNode {
  return withImages(text, (c) => renderPlain(c, system), "mi");
}

function renderPlain(text: string, system: boolean): ReactNode {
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
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 8px", background: "linear-gradient(180deg, #8a7038, #4d3d1c)", borderBottom: "1px solid #b0904a", fontFamily: "Arial, Helvetica, sans-serif" }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 400, color: "#ffffff", textShadow: "0 1px 2px #000", overflowWrap: "anywhere" }}>
          <Link href={`/profile/${encodeURIComponent(t.name)}`} style={{ color: "#ffffff", textDecoration: "none" }}>
            {t.name}
          </Link>
          {t.anyNew && <span style={{ marginLeft: 6, fontSize: 9, letterSpacing: 0.6, color: "#ffe08a" }}>NEW</span>}
        </span>
        <span style={{ fontSize: 12, fontStyle: "italic", color: "#ffffff", flexShrink: 0 }}>{fullStamp(t.last)}</span>
      </div>

      <div style={{ maxHeight: expanded ? "none" : 330, overflowY: expanded ? "visible" : "auto", WebkitOverflowScrolling: "touch", padding: "6px 8px 10px", fontSize: 12, lineHeight: 1.55, letterSpacing: 0, fontFamily: "Arial, Helvetica, sans-serif", color: "#e0d7c0" }}>
        {newestFirst.map((l, i) => (
          <div key={l.id}>
            {i > 0 && <div style={{ margin: "12px 0 10px", width: "50%", borderTop: "1px dashed #8a7a52" }} />}
            <div style={{ fontWeight: 700, color: l.unread ? "#ffe08a" : "#f1e8d3" }}>
              On {fullStamp(l.at)} {l.mine ? "You" : t.name} wrote:
            </div>
            <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{renderText(l.body, false)}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "7px 8px", borderTop: `1px solid ${BORDER}`, background: "#171d1a", flexWrap: "wrap" }}>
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

// All game notifications in one scrollable box, newest first, like a conversation.
function NoticeBox({
  list,
  fresh,
  picked,
  onPick,
  onClear,
  onOpenOc
}: {
  list: Mail[];
  fresh: string[];
  picked: boolean;
  onPick: () => void;
  onClear: () => void;
  onOpenOc: () => void;
}) {
  const anyNew = list.some((m) => fresh.includes(m.id));
  const hasOc = list.some((m) => m.ocId);
  return (
    <div style={{ border: `1px solid ${anyNew ? "#b0904a" : BORDER}`, background: "#1f2a25", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 8px", background: "linear-gradient(180deg, #8a7038, #4d3d1c)", borderBottom: "1px solid #b0904a", fontFamily: "Arial, Helvetica, sans-serif" }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 400, color: "#ffffff", textShadow: "0 1px 2px #000" }}>
          Game Notifications
          {anyNew && <span style={{ marginLeft: 6, fontSize: 9, letterSpacing: 0.6, color: "#ffe08a" }}>NEW</span>}
        </span>
        <span style={{ fontSize: 12, fontStyle: "italic", color: "#ffffff", flexShrink: 0 }}>{fullStamp(list[0].createdAt)}</span>
      </div>
      <div style={{ maxHeight: 330, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "6px 8px 10px", fontSize: 12, lineHeight: 1.55, letterSpacing: 0, fontFamily: "Arial, Helvetica, sans-serif", color: "#e0d7c0" }}>
        {list.map((m, i) => {
          const system = SYSTEM_SENDERS.includes(m.from);
          return (
            <div key={m.id}>
              {i > 0 && <div style={{ margin: "12px 0 10px", width: "50%", borderTop: "1px dashed #8a7a52" }} />}
              <div style={{ fontWeight: 700, color: fresh.includes(m.id) ? "#ffe08a" : "#f1e8d3" }}>On {fullStamp(m.createdAt)}:</div>
              <div style={{ fontWeight: 700, overflowWrap: "anywhere" }}>{renderText(m.subject, true)}</div>
              <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{renderText(m.body, system)}</div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "7px 8px", borderTop: `1px solid ${BORDER}`, background: "#171d1a", flexWrap: "wrap" }}>
        <input type="checkbox" aria-label="Select game notifications" checked={picked} onChange={onPick} style={{ width: 14, height: 14, margin: 0, flexShrink: 0 }} />
        <button type="button" style={linkBtn} onClick={onClear}>Clear notifications</button>
        {hasOc && (
          <>
            <span style={{ color: BORDER }}>·</span>
            <button type="button" style={linkBtn} onClick={onOpenOc}>Organised Crime</button>
          </>
        )}
      </div>
    </div>
  );
}
