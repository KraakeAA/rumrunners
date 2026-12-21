"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { BanState } from "@/lib/ban";

const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 16,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};
const row: CSSProperties = { display: "grid", gridTemplateColumns: "42% 1fr", borderTop: "1px solid #6b5d3a", fontSize: 14 };
const left: CSSProperties = { padding: "5px 8px", background: "#2a382f", borderRight: "1px solid #6b5d3a", color: "#f1e8d3" };
const right: CSSProperties = { padding: "5px 8px", background: "#222e27", color: "#f1e8d3", overflowWrap: "anywhere" };

const hms = (s: number) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");

// Shown instead of the game to a banned player. A temporary ban counts down and lifts itself;
// a permanent ban has a box to appeal in.
export default function BanScreen({ ban }: { ban: BanState }) {
  const [left_, setLeft] = useState(ban.secondsLeft);
  const [appeal, setAppeal] = useState(ban.appeal);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (ban.permanent) return;
    const end = Date.now() + ban.secondsLeft * 1000;
    const t = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      // The ban is over: reload, and the game opens as normal.
      if (s <= 0) {
        window.clearInterval(t);
        window.location.reload();
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [ban.permanent, ban.secondsLeft]);

  async function send() {
    setErr("");
    setBusy(true);
    try {
      const r = await fetch("/api/ban", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(d.error || "Your appeal could not be sent.");
      } else {
        setAppeal("pending");
      }
    } catch {
      setErr("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", padding: "10px 6px", minWidth: 0 }}>
      <div style={{ ...bar, background: "linear-gradient(180deg, #7a2a22, #3d1511)", borderColor: "#b0504a" }}>You have been banned!</div>

      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px", overflow: "hidden" }}>
        <div style={row}><div style={{ ...left, borderTop: 0 }}>Username:</div><div style={right}>{ban.username}</div></div>
        <div style={row}><div style={left}>Banner:</div><div style={right}>{ban.banner}</div></div>
        <div style={row}><div style={left}>Category:</div><div style={right}>{ban.category}</div></div>
        <div style={row}><div style={left}>Additional information:</div><div style={right}>{ban.info}</div></div>
        <div style={row}>
          <div style={left}>Length:</div>
          <div style={right}>{ban.permanent ? "Permanent" : `${ban.days} day${ban.days === 1 ? "" : "s"}`}</div>
        </div>
        {!ban.permanent && (
          <div style={row}><div style={left}>Time left:</div><div style={{ ...right, fontVariantNumeric: "tabular-nums" }}>{hms(left_)}</div></div>
        )}
      </div>

      <div style={{ ...bar, marginTop: 8 }}>Appeal Ban</div>
      <div style={{ border: "1px solid #6b5d3a", borderTop: 0, borderRadius: "0 0 9px 9px", background: "#222e27", padding: "8px 10px", fontSize: 14, color: "#f1e8d3", lineHeight: 1.4 }}>
        {!ban.permanent ? (
          <p style={{ margin: 0 }}>
            Because this is not a permanent ban, you may not appeal it. Creating a temporary account for the duration of this ban is
            prohibited. If you are found doing so, both accounts will be permanently banned.
          </p>
        ) : appeal === "pending" ? (
          <p style={{ margin: 0, color: "#7fe08f" }}>Your appeal has been sent. Staff will read it and decide. Sign in again later to see the result.</p>
        ) : appeal === "denied" ? (
          <p style={{ margin: 0, color: "#f09a8c" }}>Your appeal was denied. This ban stands.</p>
        ) : (
          <>
            <p style={{ margin: "0 0 6px" }}>
              This ban is permanent. If you think it was a mistake, tell staff why. You can appeal once. Creating another account is prohibited
              and will get both accounts banned.
            </p>
            <textarea
              value={text}
              maxLength={2000}
              rows={6}
              placeholder="Write your appeal here"
              onChange={(e) => setText(e.target.value)}
              style={{
                display: "block",
                width: "100%",
                boxSizing: "border-box",
                padding: "6px 8px",
                border: "1px solid #a08340",
                background: "#0e1411",
                color: "#f7efdb",
                fontSize: 16,
                fontFamily: "inherit"
              }}
            />
            {err && <div style={{ marginTop: 6, color: "#f09a8c" }}>{err}</div>}
            <button type="button" className="button" disabled={busy || text.trim().length < 20} onClick={send} style={{ marginTop: 8, padding: "6px 14px", fontSize: 14 }}>
              {busy ? "Sending..." : "Send appeal"}
            </button>
          </>
        )}
      </div>

      <p style={{ textAlign: "center", marginTop: 12 }}>
        <a href="/logout" style={{ color: "#c9bfa6", fontSize: 13 }}>Log out</a>
      </p>
    </div>
  );
}
