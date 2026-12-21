"use client";

import ImagePicker from "@/components/ImagePicker";
import { useEffect, useState, type CSSProperties } from "react";

const ARIAL = "Arial, Helvetica, sans-serif";

// Same gold bar as the mailbox.
const bar: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontFamily: ARIAL,
  fontSize: 15,
  fontWeight: 400,
  color: "#ffffff",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  borderBottom: "1px solid #b0904a",
  textShadow: "0 1px 2px #000"
};

const field: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "0 6px",
  border: 0,
  borderRadius: 8,
  background: "#fff",
  color: "#100d0c",
  fontFamily: ARIAL,
  fontSize: 16
};

const label: CSSProperties = { fontSize: 12, fontWeight: 700, fontFamily: ARIAL, color: "#e0d7c0" };

const FAST = ["Thanks!", "Sounds good.", "Not right now.", "Cheers, speak soon.", "Who is this?"];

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
            borderRadius: 8,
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

      <div style={{ border: "1px solid #6b5d3a", borderRadius: 9, overflow: "hidden", background: "#1f2a25" }}>
        <div style={bar}>Send Letter</div>

        <div style={{ padding: 8, display: "grid", gap: 6 }}>
          <div style={label}>To:</div>
          <input
            aria-label="Player name"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            style={{ ...field, height: 28 }}
          />
          <div style={label}>Message:</div>
          <select
            aria-label="Fast respond"
            value=""
            onChange={(e) => e.target.value && setText(e.target.value)}
            style={{ ...field, height: 28, padding: "0 4px" }}
          >
            <option value="">Fast respond: --</option>
            {FAST.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <textarea
            aria-label="Message"
            value={text}
            maxLength={2000}
            rows={7}
            onChange={(e) => setText(e.target.value)}
            style={{ ...field, padding: 6, resize: "vertical" }}
          />
          <ImagePicker
            onInsert={(t) => setText((cur) => `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${t}\n`)}
            right={
          <button
            type="button"
            style={{
                            padding: "4px 14px",
              fontSize: 13,
              border: "1px solid #6b5d3a",
              background: "#1f2a25",
              color: "#e4dac3",
              cursor: "pointer",
              fontFamily: "inherit",
              opacity: busy || !to.trim() || !text.trim() ? 0.55 : 1
            }}
            disabled={busy || !to.trim() || !text.trim()}
            onClick={send}
          >
            Send!
          </button>
            }
          />
        </div>

        {quote && (
          <>
            <div style={{ padding: "4px 8px", fontSize: 12, fontFamily: ARIAL, color: "#ffffff", background: "#171d1a", borderTop: "1px solid #6b5d3a", borderBottom: "1px solid #6b5d3a" }}>
              Last message:
            </div>
            <div style={{ padding: "6px 8px 10px", fontSize: 12, lineHeight: 1.55, fontFamily: ARIAL, color: "#e0d7c0", overflowWrap: "anywhere" }}>
              <div style={{ fontWeight: 700, color: "#f1e8d3" }}>
                On {quote.at} {quote.from} wrote:
              </div>
              <div style={{ whiteSpace: "pre-wrap" }}>{quote.body}</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
