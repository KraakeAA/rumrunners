"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

// The icon buttons under a profile picture. Icons only, to keep them small.
const S = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "#e4c04d", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const ICONS: Record<string, ReactNode> = {
  money: (
    <svg {...S}>
      <rect x="2.5" y="6" width="19" height="12" rx="1.5" />
      <circle cx="12" cy="12" r="2.8" />
      <path d="M6 9.5v.01M18 14.5v.01" />
    </svg>
  ),
  trade: (
    <svg {...S}>
      <path d="M4 8h14M14 4l4 4-4 4" />
      <path d="M20 16H6M10 12l-4 4 4 4" />
    </svg>
  ),
  friend: (
    <svg {...S}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M19 8v6M16 11h6" />
    </svg>
  ),
  find: (
    <svg {...S}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l6 6" />
    </svg>
  ),
  edit: (
    <svg {...S}>
      <path d="M4 20l1-4L16.5 4.5a2 2 0 013 3L8 19l-4 1z" />
    </svg>
  ),
  mail: (
    <svg {...S}>
      <rect x="3" y="5.5" width="18" height="13" rx="1.5" />
      <path d="M3.5 7l8.5 6 8.5-6" />
    </svg>
  ),
  online: (
    <svg {...S}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.5 19c0-3.4 2.7-5.5 6.5-5.5s6.5 2.1 6.5 5.5" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M18 13.8c2.2.3 3.5 2.1 3.5 4.7" />
    </svg>
  )
};

const cell: CSSProperties = {
  flex: 1,
  display: "grid",
  placeItems: "center",
  padding: "7px 0",
  background: "transparent",
  border: 0,
  borderRight: "1px solid #6b5d3a",
  cursor: "pointer",
  textDecoration: "none",
  WebkitTapHighlightColor: "transparent"
};

export default function ProfileActions({ username, isMe }: { username: string; isMe: boolean }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const enc = encodeURIComponent(username);

  async function addFriend() {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", username })
      });
      const j = await r.json().catch(() => ({}));
      setMsg(r.ok ? String(j.message ?? "Friend request sent.") : String(j.error ?? "That did not work."));
    } catch {
      setMsg("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const items: { key: string; label: string; href?: string; onClick?: () => void }[] = isMe
    ? [
        { key: "edit", label: "Edit profile", href: "/profile-edit" },
        { key: "mail", label: "Mailbox", href: "/?go=Mailbox" },
        { key: "find", label: "Find player", href: "/?go=Find%20Player" },
        { key: "online", label: "Users online", href: "/users-online" }
      ]
    : [
        { key: "money", label: "Send money", href: `/localbank?send=${enc}` },
        { key: "trade", label: "Start a trade", href: `/escrow?trade=${enc}` },
        { key: "friend", label: "Add friend", onClick: addFriend },
        { key: "find", label: "Find player", href: "/?go=Find%20Player" }
      ];

  return (
    <>
      <div style={{ display: "flex", border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25" }}>
        {items.map((it, i) => {
          const last = i === items.length - 1;
          const style = last ? { ...cell, borderRight: "none" } : cell;
          return it.href ? (
            <a key={it.key} href={it.href} style={style} aria-label={it.label} title={it.label}>
              {ICONS[it.key]}
            </a>
          ) : (
            <button key={it.key} type="button" onClick={it.onClick} style={{ ...style, opacity: busy ? 0.5 : 1 }} aria-label={it.label} title={it.label}>
              {ICONS[it.key]}
            </button>
          );
        })}
      </div>
      {!isMe && (
        <div style={{ display: "flex", justifyContent: "center", gap: 14, padding: "4px 8px", border: "1px solid #6b5d3a", borderTop: 0, background: "#1a221e", fontSize: 11.5 }}>
          <a href={`/?to=${enc}`} style={{ color: "#d4cab2" }}>Message</a>
          <a href={`/helpdesk?report=${enc}`} style={{ color: "#d4cab2" }}>Report</a>
        </div>
      )}
      {msg && (
        <div style={{ padding: "5px 8px", border: "1px solid #6b5d3a", borderTop: 0, background: "#232b21", fontSize: 12, textAlign: "center", color: "#f0dfa8" }}>{msg}</div>
      )}
    </>
  );
}
