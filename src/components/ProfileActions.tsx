"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

// The icon buttons under a profile picture. Icons only, in the same greys as the image-upload icon.
const svgProps = { width: 34, height: 34, viewBox: "0 0 32 32", "aria-hidden": true } as const;

// The greys, drawn once and shared by every icon.
const Defs = () => (
  <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden="true">
    <defs>
    <linearGradient id="pa-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6f6f6"/><stop offset="1" stopColor="#b9b9b9"/></linearGradient>
    <linearGradient id="pa-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bdbdbd"/><stop offset="1" stopColor="#7c7c7c"/></linearGradient>
    <linearGradient id="pa-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8e8e8e"/><stop offset="1" stopColor="#4c4c4c"/></linearGradient>
    <linearGradient id="pa-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a4a4a4"/><stop offset="1" stopColor="#5a5a5a"/></linearGradient>
    </defs>
  </svg>
);

const ICONS: Record<string, ReactNode> = {
  money: (
    <svg {...svgProps}>
      <ellipse cx="16" cy="28.5" rx="12" ry="1.8" fill="#000" opacity="0.28"/>
      <g transform="rotate(-9 16 16)"><rect x="3.5" y="7" width="25" height="15" rx="2" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.8"/></g>
      <g transform="rotate(5 16 16)"><rect x="3.5" y="8" width="25" height="15" rx="2" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.8"/></g>
      <rect x="2.5" y="9" width="27" height="16" rx="2.2" fill="url(#pa-l)" stroke="#5c5c5c" strokeWidth="0.9"/>
      <rect x="5" y="11.5" width="22" height="11" rx="1.2" fill="none" stroke="#9a9a9a" strokeWidth="0.8"/>
      <circle cx="16" cy="17" r="5" fill="url(#pa-d)" stroke="#3c3c3c" strokeWidth="0.8"/>
      <text x="16" y="20.2" textAnchor="middle" fontSize="9" fontFamily="Georgia, serif" fontWeight="700" fill="#f4f4f4">£</text>
      <circle cx="7.3" cy="14" r="1.1" fill="#8a8a8a"/><circle cx="24.7" cy="20" r="1.1" fill="#8a8a8a"/>
    </svg>
  ),
  trade: (
    <svg {...svgProps}>
      <ellipse cx="16" cy="28.5" rx="12" ry="1.8" fill="#000" opacity="0.28"/>
      <rect x="0.8" y="10" width="7" height="12" rx="1.6" fill="url(#pa-d)" stroke="#3c3c3c" strokeWidth="0.8" transform="rotate(-8 4 16)"/>
      <rect x="24.2" y="10" width="7" height="12" rx="1.6" fill="url(#pa-d)" stroke="#3c3c3c" strokeWidth="0.8" transform="rotate(8 28 16)"/>
      <path d="M7.6 11.6 L14 9.6 Q16.2 9 18 10.2 L24 13.4 L24.2 21.4 L18 23.8 Q15 24.6 12.6 23 L7.6 19.6 Z" fill="url(#pa-l)" stroke="#4c4c4c" strokeWidth="0.9" strokeLinejoin="round"/>
      <path d="M24.4 13.4 L18.4 10.6 Q16 9.6 14 11 L11.6 13 Q10.6 14 11.8 15 Q13 15.8 14 15 L16 13.6" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.8" strokeLinejoin="round" strokeLinecap="round"/>
      <path d="M13 20.6 l2.4 -1.2 M15.4 22.2 l2.4 -1.2 M17.8 23.4 l2.2 -1.1" stroke="#6a6a6a" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M18.6 16.6 l3.4 -1.5 M18.6 19.4 l4 -1.6" stroke="#6a6a6a" strokeWidth="1.3" strokeLinecap="round"/>
    </svg>
  ),
  friend: (
    <svg {...svgProps}>
      <ellipse cx="14" cy="28.8" rx="10" ry="1.5" fill="#000" opacity="0.28"/>
      <path d="M3 28c0-7 4.7-11 11-11s11 4 11 11z" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.9" strokeLinejoin="round"/>
      <circle cx="14" cy="9.5" r="6" fill="url(#pa-l)" stroke="#5c5c5c" strokeWidth="0.9"/><circle cx="24.5" cy="24.5" r="7.2" fill="url(#pa-d)" stroke="#2f2f2f" strokeWidth="1"/>
      <circle cx="24.5" cy="24.5" r="6" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="0.7"/><path d="M24.5 20.4v8.2M20.4 24.5h8.2" stroke="#fff" strokeWidth="2.3" strokeLinecap="round"/>
    </svg>
  ),
  find: (
    <svg {...svgProps}>
      <ellipse cx="14" cy="28.8" rx="10" ry="1.5" fill="#000" opacity="0.28"/>
      <path d="M3 28c0-7 4.7-11 11-11s11 4 11 11z" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.9" strokeLinejoin="round"/>
      <circle cx="14" cy="9.5" r="6" fill="url(#pa-l)" stroke="#5c5c5c" strokeWidth="0.9"/><circle cx="24.5" cy="24.5" r="7.2" fill="url(#pa-d)" stroke="#2f2f2f" strokeWidth="1"/>
      <circle cx="24.5" cy="24.5" r="6" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="0.7"/><g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><circle cx="23.4" cy="23.4" r="3.4"/><path d="M26 26l2.8 2.8"/></g>
    </svg>
  ),
  detective: (
    <svg {...svgProps}>
      <ellipse cx="14" cy="28.8" rx="10" ry="1.5" fill="#000" opacity="0.28"/>
      <path d="M3 28c0-7 4.7-11 11-11s11 4 11 11z" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.9" strokeLinejoin="round"/>
      <path d="M10.5 17.6 L14 22.6 L17.5 17.6" fill="#e8e8e8" stroke="#4c4c4c" strokeWidth="0.8" strokeLinejoin="round"/>
      <circle cx="14" cy="12.4" r="5.2" fill="url(#pa-l)" stroke="#5c5c5c" strokeWidth="0.9"/>
      <path d="M7.6 9.4 Q14 11.6 20.4 9.4 Q21.8 9.4 21.8 8.4 Q21.8 7.4 20.4 7.4 L7.6 7.4 Q6.2 7.4 6.2 8.4 Q6.2 9.4 7.6 9.4Z" fill="url(#pa-d)" stroke="#2f2f2f" strokeWidth="0.9" strokeLinejoin="round"/>
      <path d="M8.4 7.6 Q8.6 2.6 14 2.6 Q19.4 2.6 19.6 7.6Z" fill="url(#pa-b)" stroke="#2f2f2f" strokeWidth="0.9" strokeLinejoin="round"/>
      <path d="M8.5 6.4 H19.5" stroke="#d6d6d6" strokeWidth="1.2"/>
      <circle cx="24.5" cy="24.5" r="7.2" fill="url(#pa-d)" stroke="#2f2f2f" strokeWidth="1"/>
      <circle cx="24.5" cy="24.5" r="6" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="0.7"/><g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><circle cx="23.4" cy="23.4" r="3.4"/><path d="M26 26l2.8 2.8"/></g>
    </svg>
  ),
  edit: (
    <svg {...svgProps}>
      <ellipse cx="16" cy="29" rx="11" ry="1.5" fill="#000" opacity="0.28"/>
      <path d="M4 28 L5.8 21 L22 4.8 Q23.6 3.2 25.2 4.8 L27.2 6.8 Q28.8 8.4 27.2 10 L11 26.2Z" fill="url(#pa-l)" stroke="#4c4c4c" strokeWidth="0.9" strokeLinejoin="round"/>
      <path d="M22 4.8 Q23.6 3.2 25.2 4.8 L27.2 6.8 Q28.8 8.4 27.2 10 L24.8 12.4 L19.6 7.2Z" fill="url(#pa-d)" stroke="#2f2f2f" strokeWidth="0.8" strokeLinejoin="round"/>
      <path d="M4 28 L5.8 21 L11 26.2Z" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.8" strokeLinejoin="round"/>
    </svg>
  ),
  mail: (
    <svg {...svgProps}>
      <ellipse cx="16" cy="28" rx="12" ry="1.6" fill="#000" opacity="0.28"/>
      <rect x="2.5" y="6.5" width="27" height="19" rx="2.6" fill="url(#pa-l)" stroke="#4c4c4c" strokeWidth="0.9"/>
      <path d="M3.4 8.2 L16 18 L28.6 8.2" fill="none" stroke="#6a6a6a" strokeWidth="1.6" strokeLinejoin="round"/>
      <path d="M3.4 24 L12 15.2 M28.6 24 L20 15.2" stroke="#9a9a9a" strokeWidth="1.1" strokeLinecap="round"/>
    </svg>
  ),
  online: (
    <svg {...svgProps}>
      <ellipse cx="16" cy="28.8" rx="13" ry="1.5" fill="#000" opacity="0.28"/>
      <path d="M14 28c0-6 4-9.4 9-9.4s9 3.4 9 9.4z" fill="url(#pa-m)" stroke="#4c4c4c" strokeWidth="0.9" strokeLinejoin="round"/>
      <circle cx="23" cy="11.4" r="4.8" fill="url(#pa-l)" stroke="#5c5c5c" strokeWidth="0.9"/>
      <path d="M0.8 28c0-7 4.7-11 10.4-11S21.6 21 21.6 28z" fill="url(#pa-b)" stroke="#3c3c3c" strokeWidth="0.9" strokeLinejoin="round"/>
      <circle cx="11.2" cy="9.8" r="5.6" fill="url(#pa-l)" stroke="#5c5c5c" strokeWidth="0.9"/>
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
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [reportMsg, setReportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const enc = encodeURIComponent(username);

  // Sends the report straight to the Help Desk as a "Report a Player" ticket, so staff see it in their queue.
  async function sendReport() {
    if (busy) return;
    if (!reason) {
      setReportMsg({ ok: false, text: "Choose a reason first." });
      return;
    }
    if (details.trim().length < 10) {
      setReportMsg({ ok: false, text: "Please say what happened (at least 10 characters)." });
      return;
    }
    setBusy(true);
    setReportMsg(null);
    try {
      const r = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          category: "report",
          body: `Reporting ${username}.\nReason: ${reason}\n${details.trim()}`
        })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setReportMsg({ ok: true, text: "Report sent. Staff will look into it." });
        setReporting(false);
        setReason("");
        setDetails("");
      } else {
        setReportMsg({ ok: false, text: String(j.error ?? "That did not work.") });
      }
    } catch {
      setReportMsg({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  }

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
      <Defs />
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
        <div style={{ border: "1px solid #5a5f5c", borderTop: 0, background: "#232725", fontSize: 12 }}>
          <button
            type="button"
            onClick={() => {
              setReporting((v) => !v);
              setReportMsg(null);
            }}
            style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "6px 8px", background: "transparent", border: 0, color: "#d4cab2", fontSize: 12, cursor: "pointer" }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 1.5v13" stroke="#b9b9b9" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M3.8 2.4h8.4l-2 3 2 3H3.8z" fill="#9a9a94" stroke="#5e5e58" strokeWidth="0.8" strokeLinejoin="round" />
            </svg>
            Report player
          </button>
          {reporting && (
            <div style={{ padding: "6px 8px 8px", borderTop: "1px solid #3a403d", display: "grid", gap: 6 }}>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ width: "100%", padding: "5px 6px", fontSize: 12, background: "#1a1f1c", color: "#f1e8d3", border: "1px solid #5a5f5c", borderRadius: 3 }}
              >
                <option value="">Choose a reason…</option>
                <option value="Cheating or exploiting a bug">Cheating or exploiting a bug</option>
                <option value="Multiple accounts">Multiple accounts</option>
                <option value="Harassment or abuse">Harassment or abuse</option>
                <option value="Scamming or trade fraud">Scamming or trade fraud</option>
                <option value="Offensive name or profile">Offensive name or profile</option>
                <option value="Other">Other</option>
              </select>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value.slice(0, 2000))}
                rows={3}
                placeholder="What happened? Include dates, amounts or names if you can."
                style={{ width: "100%", boxSizing: "border-box", padding: "5px 6px", fontSize: 12, background: "#1a1f1c", color: "#f1e8d3", border: "1px solid #5a5f5c", borderRadius: 3, resize: "vertical", fontFamily: "inherit" }}
              />
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={sendReport}
                  style={{ flex: 1, padding: "5px 0", fontSize: 12, color: "#fff", border: "1px solid #b9b9b0", borderRadius: 3, background: "linear-gradient(180deg, #9a9a94, #5e5e58)", textShadow: "0 1px 1px rgba(0,0,0,0.6)", cursor: "pointer", opacity: busy ? 0.55 : 1 }}
                >
                  {busy ? "Sending…" : "Send report"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReporting(false);
                    setReportMsg(null);
                  }}
                  style={{ padding: "5px 12px", fontSize: 12, color: "#d4cab2", border: "1px solid #5a5f5c", borderRadius: 3, background: "transparent", cursor: "pointer" }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {reportMsg && (
            <div style={{ padding: "5px 8px", borderTop: "1px solid #3a403d", textAlign: "center", color: reportMsg.ok ? "#9fd6a8" : "#f0988a" }}>{reportMsg.text}</div>
          )}
        </div>
      )}
      {msg && (
        <div style={{ padding: "5px 8px", border: "1px solid #6b5d3a", borderTop: 0, background: "#232b21", fontSize: 12, textAlign: "center", color: "#f0dfa8" }}>{msg}</div>
      )}
    </>
  );
}
