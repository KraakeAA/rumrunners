"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { Smiley, withSmileys } from "@/components/Smileys";

type Grave = {
  id: string;
  name: string;
  rank: string;
  diedAt: string;
  killedBy: string | null;
  city: string | null;
  bornAt: string | null;
  lastWords: string | null;
  killer: string | null;
  revealedHow: string | null;
  revealedBy: string | null;
  canAdmit: boolean;
  canReveal: boolean;
};
type Comment = { id: string; author: string; body: string; at: string };

const LONDON = "Europe/London";
const MAX = 300;

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 14,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};
const box: CSSProperties = { border: "1px solid #6b5d3a", borderTop: 0, background: "#1f2a25", padding: "6px 8px", fontSize: 12 };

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
  const [revealNote, setRevealNote] = useState("");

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

  async function reveal() {
    if (busy || !grave) return;
    const msg = grave.canAdmit ? "Admit in public that you killed this man? This can't be undone." : "Name the killer on this grave for everyone to see? This can't be undone.";
    if (!window.confirm(msg)) return;
    setBusy(true);
    setRevealNote("");
    try {
      const r = await fetch(`/api/graveyard/${encodeURIComponent(id)}/reveal`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setRevealNote(String(d.error ?? "That could not be completed."));
      await load();
    } catch {
      setRevealNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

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
        <div role="alert" style={{ ...box, borderRadius: "0 0 9px 9px", color: "#fff", background: "#b3261e", textAlign: "center" }}>
          {error}
        </div>
      )}
      {!grave && !error && <div style={{ ...box, borderRadius: "0 0 9px 9px", color: "#b7ad93" }}>Loading…</div>}
            {grave && (
        <>
          <div style={{ position: "relative", border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px", overflow: "hidden", aspectRatio: "2 / 1", minHeight: 190, display: "grid", alignItems: "center", background: "#0e1411 url(/images/graveyard.webp) center / cover no-repeat" }}>
            <div style={{ position: "relative", padding: "14px 16px", textAlign: "center", textShadow: "0 1px 3px #000" }}>
              <div style={{ fontSize: 13, color: "#d4cab2" }}>Here lies</div>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 28, fontWeight: 700, color: "#f7efdb", overflowWrap: "anywhere" }}>
                <Link href={`/profile/${encodeURIComponent(grave.name)}`} style={{ color: "#fff", textDecoration: "underline", textDecorationColor: "#8a8a8a", textUnderlineOffset: 5 }}>
                  {grave.name}
                </Link>
              </div>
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

          <div style={{ ...bar, fontSize: 14, marginTop: 6 }}>Cause of death</div>
          <div style={{ ...box, borderRadius: "0 0 9px 9px", textAlign: "center", display: "grid", gap: 8, justifyItems: "center" }}>
            <div style={{ color: "#e4dac3", lineHeight: 1.4 }}>
              {grave.killedBy === "suicide" ? (
                "Retired."
              ) : grave.killedBy === "shot" && grave.killer ? (
                <>
                  Shot down by{" "}
                  <Link href={`/profile/${encodeURIComponent(grave.killer)}`} style={{ fontWeight: 700, color: "#fff", textDecoration: "underline", textDecorationColor: "#8a8a8a", textUnderlineOffset: 3 }}>
                    {grave.killer}
                  </Link>
                  {grave.revealedHow === "confessed" || !grave.revealedBy ? (
                    ", who admitted it."
                  ) : (
                    <>
                      , named by witness{" "}
                      <Link href={`/profile/${encodeURIComponent(grave.revealedBy)}`} style={{ fontWeight: 700, color: "#fff", textDecoration: "underline", textDecorationColor: "#8a8a8a", textUnderlineOffset: 3 }}>
                        {grave.revealedBy}
                      </Link>
                      .
                    </>
                  )}
                </>
              ) : grave.killedBy === "shot" ? (
                "Shot down. Nobody has named the killer."
              ) : (
                "Cause unknown."
              )}
            </div>
            {revealNote && (
              <div role="alert" style={{ fontSize: 12, color: "#fff", background: "#b3261e", padding: "4px 8px", textAlign: "center" }}>
                {revealNote}
              </div>
            )}
            {(grave.canAdmit || grave.canReveal) && (
              <button type="button" className="button" disabled={busy} onClick={reveal} style={{ padding: "4px 18px", fontSize: 13, opacity: busy ? 0.6 : 1 }}>
                {grave.canAdmit ? "Admit it was you" : "Reveal the killer"}
              </button>
            )}
          </div>

          <div style={{ ...bar, fontSize: 14, marginTop: 6 }}>Comment in the guestbook</div>
          <div style={{ ...box, borderRadius: "0 0 9px 9px", display: "grid", gap: 8, justifyItems: "center" }}>
            <textarea
              aria-label="Your comment"
              value={text}
              maxLength={MAX}
              rows={6}
              onChange={(e) => setText(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", padding: 8, border: "1px solid #a08340", borderRadius: 8, background: "#fff", color: "#111", fontSize: 16, fontFamily: "inherit", resize: "vertical" }}
            />
            <button
              type="button"
              aria-label="Add a gravestone to your comment"
              title="Tap to add a gravestone"
              onClick={() => setText((cur) => (cur.length + 5 <= MAX ? `${cur}:rip:` : cur))}
              style={{ background: "none", border: 0, padding: 4, cursor: "pointer", lineHeight: 0 }}
            >
              <Smiley name="rip" size={38} />
            </button>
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

          <div style={{ marginTop: 6, borderRadius: 9, overflow: "hidden" }}>
          <div style={{ ...bar, fontSize: 14 }}>Comments</div>
          {comments.length === 0 && <div style={{ ...box, color: "#c9bfa6", textAlign: "center" }}>No comments yet.</div>}
          {comments.map((c) => (
            <div key={c.id} style={{ ...box, borderTop: "1px solid #2f3b34" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12 }}>
                <Link href={`/profile/${encodeURIComponent(c.author)}`} style={{ fontWeight: 700, color: "#fff", textDecoration: "underline", textDecorationColor: "#8a8a8a", textUnderlineOffset: 3, overflowWrap: "anywhere" }}>
                  {c.author}
                </Link>
                <span style={{ fontStyle: "italic", color: "#b7ad93", flexShrink: 0 }}>
                  {new Date(c.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: LONDON })}
                </span>
              </div>
              <div style={{ marginTop: 4, color: "#e4dac3", whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.4 }}>{withSmileys(c.body, c.id)}</div>
            </div>
          ))}
          </div>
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
