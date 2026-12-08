"use client";

import { useEffect, useState, type CSSProperties } from "react";

const bar: CSSProperties = {
  padding: "6px 8px",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4a3820)",
  borderTop: "1px solid #b0904a",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};

const field: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 8px",
  border: "1px solid #a08340",
  borderRadius: 0,
  background: "#0e0a07",
  color: "#f7efdb",
  fontSize: 16
};

export default function SendLetterSection({ initialTo = "", quote = null }: { initialTo?: string; quote?: { from: string; at: string; body: string } | null }) {
  const [to, setTo] = useState(initialTo);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  // The sent notice fades away by itself after a few seconds. Problems stay until the next try.
  useEffect(() => {
    if (!message || !good) return;
    const t = window.setTimeout(() => setMessage(""), 6000);
    return () => window.clearTimeout(t);
  }, [message, good]);

  async function send() {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", to, body: text })
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      // A reply says "Reply sent to Name." and a new letter says "Message sent to Name."
      const sent = String(j.message ?? "Message sent.");
      setMessage(r.ok ? (quote ? sent.replace(/^Message sent/, "Reply sent") : sent) : String(j.error ?? "That did not send."));
      if (r.ok) setText("");
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      {message && (
        <div
          role={good ? "status" : "alert"}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 6,
            padding: "7px 10px",
            borderRadius: 4,
            fontSize: 13,
            lineHeight: 1.3,
            color: good ? "#d6ecd9" : "#f4d3cc",
            background: good ? "linear-gradient(180deg, #25402e, #1c3023)" : "linear-gradient(180deg, #4a2622, #351a17)",
            border: `1px solid ${good ? "#4f8a62" : "#8a4a42"}`
          }}
        >
          <span
            aria-hidden="true"
            style={{
              flexShrink: 0,
              width: 18,
              height: 18,
              borderRadius: 9,
              display: "grid",
              placeItems: "center",
              fontSize: 11,
              fontWeight: 700,
              color: "#fff",
              background: good ? "#3f8f58" : "#b0463c"
            }}
          >
            {good ? "✓" : "!"}
          </span>
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{message}</span>
        </div>
      )}

      <div style={bar}>Send Letter</div>

      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#1e1610", padding: 8, display: "grid", gap: 6 }}>
        <input
          aria-label="Player name"
          placeholder="Player name"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          style={{ ...field, height: 34 }}
        />
        <textarea
          aria-label="Message"
          placeholder="Write your message…"
          value={text}
          maxLength={2000}
          rows={7}
          onChange={(e) => setText(e.target.value)}
          style={{ ...field, resize: "vertical", fontFamily: "inherit" }}
        />
        <button
          className="button"
          style={{ padding: "7px 0", fontSize: 13, opacity: busy || !to.trim() || !text.trim() ? 0.55 : 1 }}
          disabled={busy || !to.trim() || !text.trim()}
          onClick={send}
        >
          Send
        </button>
      </div>

      {quote && (
        <div style={{ marginTop: 6, border: "1px solid #6b5d3a", background: "#17110c" }}>
          <div style={{ padding: "2px 8px", fontSize: 12, color: "#c9bfa6", background: "#120d09", borderBottom: "1px solid #6b5d3a" }}>
            Last message:
          </div>
          <div style={{ padding: "5px 8px", fontSize: 12, lineHeight: 1.4, color: "#cfc6ad", overflowWrap: "anywhere" }}>
            <b style={{ color: "#f7efdb" }}>
              On {quote.at} {quote.from} wrote:
            </b>
            <div style={{ whiteSpace: "pre-wrap" }}>{quote.body}</div>
          </div>
        </div>
      )}

    </div>
  );
}
