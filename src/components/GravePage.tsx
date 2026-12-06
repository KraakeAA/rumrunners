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
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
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
        <div role="alert" style={{ ...box, color: "#fff", background: "#b3261e", textAlign: "center" }}>
          {error}
        </div>
      )}
      {!grave && !error && <div style={{ ...box, color: "#b7ad93" }}>Loading…</div>}
