"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

// The icon buttons under a profile picture. Icons only, in the same greys as the image-upload icon.
const L = "#e6e6e6"; // light fill
const E = "#bdbdbd"; // edge
const M = "#9a9a9a"; // mid
const D = "#7a7a7a"; // dark
const K = "#4a4a4a"; // outline
const svgProps = { width: 30, height: 30, viewBox: "0 0 32 32", "aria-hidden": true } as const;

// A small round badge in the bottom-right corner, like the arrow on the image icon.
const Badge = ({ children }: { children: ReactNode }) => (
  <g>
    <circle cx="24.5" cy="24.5" r="7" fill="#8a8a8a" stroke={K} />
    {children}
  </g>
);
const Person = () => (
  <g>
    <circle cx="13" cy="9.5" r="5.2" fill={L} stroke={E} />
    <path d="M2.5 27c0-6 4.6-9.6 10.5-9.6S23.5 21 23.5 27z" fill={M} stroke={D} />
  </g>
);
const Lens = () => (
  <g fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round">
    <circle cx="23.6" cy="23.6" r="3.2" />
    <path d="M26 26l2.6 2.6" />
  </g>
);

const ICONS: Record<string, ReactNode> = {
  money: (
    <svg {...svgProps}>
      <rect x="5" y="5.5" width="24" height="14" rx="2" fill={E} stroke={D} />
      <rect x="2" y="10" width="25" height="15" rx="2" fill={L} stroke={E} />
      <circle cx="14.5" cy="17.5" r="5" fill={M} stroke={D} />
      <text x="14.5" y="20.6" textAnchor="middle" fontSize="8.5" fontFamily="Georgia, serif" fontWeight="700" fill="#fff">£</text>
      <circle cx="6.2" cy="14" r="1.1" fill={M} />
      <circle cx="22.8" cy="21" r="1.1" fill={M} />
    </svg>
  ),
  trade: (
    <svg {...svgProps}>
      <circle cx="16" cy="16" r="13.5" fill={L} stroke={E} />
      <path d="M7 10h12V7l7 4.5-7 4.5v-3H7z" fill={D} />
      <path d="M25 19.5H13V17l-7 4.5 7 4.5v-3.5h12z" fill={M} />
    </svg>
  ),
  friend: (
    <svg {...svgProps}>
      <Person />
      <Badge>
        <path d="M24.5 20.5v8M20.5 24.5h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      </Badge>
    </svg>
  ),
  detective: (
    <svg {...svgProps}>
      <path d="M2.5 27c0-6 4.6-9.6 10.5-9.6S23.5 21 23.5 27z" fill={M} stroke={D} />
      <circle cx="13" cy="12" r="4.6" fill={L} stroke={E} />
      <ellipse cx="13" cy="8.6" rx="9" ry="2.3" fill={D} stroke={K} />
      <path d="M7.6 8.4c0-3.6 2.3-5.8 5.4-5.8s5.4 2.2 5.4 5.8z" fill={M} stroke={K} />
      <path d="M7.7 7.2h10.6" stroke={K} strokeWidth="1.4" />
      <Badge>
        <Lens />
      </Badge>
    </svg>
  ),
  find: (
    <svg {...svgProps}>
      <Person />
      <Badge>
        <Lens />
      </Badge>
    </svg>
  ),
  edit: (
    <svg {...svgProps}>
      <path d="M5 27l1.4-6.6L21 5.8a3 3 0 014.2 0l1 1a3 3 0 010 4.2L11.6 25.6z" fill={L} stroke={E} />
      <path d="M21 5.8l5.2 5.2-2.6 2.6-5.2-5.2z" fill={D} />
      <path d="M5 27l1.4-6.6 5.2 5.2z" fill={M} />
    </svg>
  ),
  mail: (
    <svg {...svgProps}>
      <rect x="2.5" y="6.5" width="27" height="19" rx="2.4" fill={L} stroke={E} />
      <path d="M3.5 8.5L16 18l12.5-9.5" fill="none" stroke={D} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  ),
  online: (
    <svg {...svgProps}>
      <circle cx="21.5" cy="10" r="4.4" fill={E} stroke={D} />
      <path d="M13 26c0-5 3.8-8 8.5-8s8.5 3 8.5 8z" fill={E} stroke={D} />
      <circle cx="11" cy="10.5" r="5" fill={L} stroke={E} />
      <path d="M1.5 27c0-6 4.2-9.4 9.5-9.4s9.5 3.4 9.5 9.4z" fill={M} stroke={D} />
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
  borderRight: "1px solid #5a5f5c",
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
        { key: "detective", label: "Hire a detective", href: `/search?target=${enc}` }
      ];

  return (
    <>
      <div style={{ display: "flex", border: "1px solid #5a5f5c", borderTop: 0, background: "#2a2e2c" }}>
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
        <div style={{ display: "flex", justifyContent: "center", gap: 14, padding: "4px 8px", border: "1px solid #5a5f5c", borderTop: 0, background: "#232725", fontSize: 11.5 }}>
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
