"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

type Grave = {
  id: string;
  name: string;
  rank: string;
  diedAt: string;
  killedBy: string | null;
  city: string | null;
  bornAt: string | null;
  lastWords: string | null;
};
type Comment = { id: string; author: string; body: string; at: string };

const LONDON = "Europe/London";
const MAX = 300;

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
const box: CSSProperties = { border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: "8px 10px", fontSize: 13 };

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: LONDON });
}

// A grave: who lies here, their last words, and a guestbook anyone can write in.
export default function GravePage({ id, onBack }: { id: string; onBack: () => void }) {
  const [grave, setGrave] = useState<Grave | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/graveyard/${encodeURIComponent(id)}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(String(d.error ?? "The grave could not be reached."));
        return;
      }
      setGrave(d.grave);
      setComments(d.comments ?? []);
      setError("");
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function leave() {
    if (busy || !text.trim()) return;
    setBusy(true);
    setNote("");
    try {
      const r = await fetch(`/api/graveyard/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNote(String(d.error ?? "That could not be completed."));
      } else {
        setText("");
        await load();
      }
    } catch {
      setNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>{grave ? `${grave.name}'s Grave` : "Grave"}</div>

      {error && (
        <div role="alert" style={{ ...box, color: "#fff", background: "#b3261e", textAlign: "center" }}>
          {error}
        </div>
      )}
      {!grave && !error && <div style={{ ...box, color: "#b7ad93" }}>Loading…</div>}

      {grave && (
        <>
          <div style={{ position: "relative", border: "1px solid #6b5d3a", borderTop: 0, overflow: "hidden", background: "#0e1411" }}>
            <svg viewBox="0 0 560 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style={{ position: "absolute", inset: 0, display: "block" }} aria-hidden="true">
              <defs>
                <linearGradient id="gv-sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#1c2a24" />
                  <stop offset="1" stopColor="#3a4639" />
                </linearGradient>
              </defs>
              <rect width="560" height="300" fill="url(#gv-sky)" />
              <circle cx="470" cy="60" r="26" fill="#e9dfc2" opacity="0.5" />
              <path d="M0 220 Q140 170 280 205 T560 190 L560 300 L0 300 Z" fill="#17201c" />
              <g fill="#5d6a5c" stroke="#8c9886" strokeWidth="1.5">
                <path d="M60 250 V205 Q60 188 78 188 Q96 188 96 205 V250 Z" />
                <path d="M150 262 V222 Q150 208 164 208 Q178 208 178 222 V262 Z" />
                <path d="M400 255 V210 Q400 194 418 194 Q436 194 436 210 V255 Z" />
                <path d="M480 265 V228 Q480 215 493 215 Q506 215 506 228 V265 Z" />
              </g>
              <g stroke="#8c9886" strokeWidth="2">
                <path d="M78 205 v22 M69 214 h18" />
                <path d="M418 211 v22 M409 220 h18" />
              </g>
              <g fill="#0f1613" stroke="#6d7a69" strokeWidth="2">
                <path d="M215 262 V170 Q215 140 280 140 Q345 140 345 170 V262 Z" />
              </g>
              <path d="M0 262 H560 V300 H0 Z" fill="#101712" />
            </svg>
            <div style={{ position: "relative", padding: "64px 16px 54px", textAlign: "center", textShadow: "0 1px 3px #000" }}>
              <div style={{ fontSize: 13, color: "#d4cab2" }}>Here lies</div>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 28, fontWeight: 700, color: "#f7efdb", overflowWrap: "anywhere" }}>{grave.name}</div>
              <div style={{ fontSize: 13, color: "#d4cab2", marginTop: 4 }}>
                {grave.bornAt ? `${shortDate(grave.bornAt)} - ${shortDate(grave.diedAt)}` : `Died ${shortDate(grave.diedAt)}`}
              </div>
              {grave.lastWords && (
                <div style={{ fontStyle: "italic", fontSize: 15, color: "#f7efdb", marginTop: 10, overflowWrap: "anywhere" }}>
                  &ldquo;{grave.lastWords}&rdquo;
                </div>
              )}
            </div>
          </div>

          <div style={{ ...bar, fontSize: 14 }}>Comment in the guestbook</div>
          <div style={{ ...box, display: "grid", gap: 8, justifyItems: "center" }}>
            <textarea
              aria-label="Your comment"
              value={text}
              maxLength={MAX}
              rows={6}
              onChange={(e) => setText(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", padding: 8, border: "1px solid #a08340", borderRadius: 0, background: "#fff", color: "#111", fontSize: 16, fontFamily: "inherit", resize: "vertical" }}
            />
            <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden="true">
              <path d="M5 38 V15 Q5 4 17 4 Q29 4 29 15 V38 Z" fill="#5d6a5c" stroke="#8c9886" strokeWidth="1.5" />
              <text x="17" y="22" textAnchor="middle" fontSize="8" fontWeight="700" fill="#1a211c" fontFamily="Georgia, serif">RIP</text>
              <path d="M2 38 H32" stroke="#8c9886" strokeWidth="2" />
            </svg>
            <div style={{ fontSize: 11, color: "#b7ad93" }}>
              {text.length} / {MAX}
            </div>
            {note && (
              <div role="alert" style={{ fontSize: 12, color: "#fff", background: "#b3261e", padding: "4px 8px", textAlign: "center" }}>
                {note}
              </div>
            )}
            <button type="button" className="button" disabled={busy || !text.trim()} onClick={leave} style={{ padding: "4px 18px", fontSize: 13, opacity: busy || !text.trim() ? 0.6 : 1 }}>
              Leave comment!
            </button>
          </div>

          <div style={{ ...bar, fontSize: 14 }}>Comments</div>
          {comments.length === 0 && <div style={{ ...box, color: "#c9bfa6", textAlign: "center" }}>No comments yet.</div>}
          {comments.map((c) => (
            <div key={c.id} style={{ ...box, borderTop: "1px solid #2f3b34" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12 }}>
                <Link href={`/profile/${encodeURIComponent(c.author)}`} style={{ fontWeight: 700, color: "#ffe08a", textDecoration: "underline", textDecorationColor: "#6b5d3a", textUnderlineOffset: 3, overflowWrap: "anywhere" }}>
                  {c.author}
                </Link>
                <span style={{ fontStyle: "italic", color: "#b7ad93", flexShrink: 0 }}>
                  {new Date(c.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: LONDON })}
                </span>
              </div>
              <div style={{ marginTop: 4, color: "#e4dac3", whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.4 }}>{c.body}</div>
            </div>
          ))}
        </>
      )}

      <div style={{ textAlign: "center", marginTop: 10 }}>
        <button type="button" className="button" onClick={onBack} style={{ padding: "4px 18px", fontSize: 13 }}>
          Back to the graveyard
        </button>
      </div>
    </div>
  );
}
