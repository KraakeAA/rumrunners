"use client";

import { useEffect, useRef, useState } from "react";

type Need = {
  needed: boolean;
  serving?: boolean;
  seconds?: number;
  step?: 1 | 2;
  mode?: "turnstile" | "sum" | "cards";
  siteKey?: string;
  question?: string;
  id?: string;
  prompt?: string;
  count?: number;
};

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string };
  }
}

const card: React.CSSProperties = { width: "100%", aspectRatio: "300 / 420", borderRadius: 6, display: "block", background: "#0f0e0b" };

// Shown over the game when it suspects a script. Two quick steps: a security check, then a card puzzle. A person takes seconds.
export default function HumanCheck() {
  const [need, setNeed] = useState<Need>({ needed: false });
  const [answer, setAnswer] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Serving a repeat sentence in The Sewer: when it ends, and a clock that ticks so the countdown moves.
  const [endsAt, setEndsAt] = useState(0);
  const [clockNow, setClockNow] = useState(0);

  async function look() {
    try {
      const r = await fetch("/api/human", { cache: "no-store" });
      if (r.ok) {
        const d = (await r.json()) as Need;
        setNeed(d);
        if (d.serving && d.seconds) setEndsAt(Date.now() + d.seconds * 1000);
        else setEndsAt(0);
      }
    } catch {
      /* try again next time */
    }
  }

  useEffect(() => {
    void look();
    const t = setInterval(look, 20000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!endsAt) return;
    setClockNow(Date.now());
    const t = setInterval(() => {
      setClockNow(Date.now());
      if (Date.now() >= endsAt) void look();
    }, 1000);
    return () => clearInterval(t);
  }, [endsAt]);

  // A new puzzle means a fresh set of taps.
  useEffect(() => {
    setPicked([]);
  }, [need.id]);

  async function send(extra: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/human", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(extra) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setAnswer("");
        setPicked([]);
        if (d.done) {
          setNote(d.message ?? "");
          setNeed({ needed: false });
          window.setTimeout(() => setNote(""), 4000);
          void look(); // a repeat offender now sees the countdown
        } else {
          await look();
        }
      } else {
        setErr(d.error || "That was not right. Try again.");
        await look();
      }
    } catch {
      setErr("Unable to connect. Try again.");
    }
    setBusy(false);
  }

  const mode = need.mode;
  const siteKey = need.siteKey;
  useEffect(() => {
    if (!need.needed || mode !== "turnstile" || !siteKey) return;
    const draw = () => {
      if (box.current && window.turnstile && !box.current.hasChildNodes()) {
        window.turnstile.render(box.current, { sitekey: siteKey, callback: (token: string) => void send({ step: 1, token }) });
      }
    };
    if (window.turnstile) return draw();
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = draw;
    document.head.appendChild(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [need.needed, mode, siteKey]);

  if (!need.needed && need.serving && endsAt > clockNow) {
    const left = Math.max(0, Math.ceil((endsAt - clockNow) / 1000));
    const hms = [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60].map((n) => String(n).padStart(2, "0")).join(":");
    return (
      <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(0,0,0,.94)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14 }}>
        <div style={{ width: "100%", maxWidth: 330, background: "#1b1a16", border: "1px solid #6b5d3a", borderRadius: 10, padding: 16, textAlign: "center", color: "#f4ecd8", fontFamily: "Georgia, serif" }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#f1d58a", marginBottom: 6 }}>The Sewer</div>
          <div style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 10, color: "#d9cfb4" }}>
            You were caught using scripts again. You passed the checks, but you serve your time. Nothing can be done until it ends.
          </div>
          <div style={{ fontSize: 22, color: "#f1d58a", fontVariantNumeric: "tabular-nums" }}>{hms}</div>
        </div>
      </div>
    );
  }

  if (!need.needed) {
    return note ? (
      <div role="status" style={{ position: "fixed", left: 12, right: 12, top: 12, zIndex: 400, padding: "8px 12px", background: "#102616", border: "1px solid #4fae66", color: "#e8f5ea", borderRadius: 8, textAlign: "center", fontSize: 13 }}>
        {note}
      </div>
    ) : null;
  }

  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length >= 2 ? p : [...p, i]));

  return (
    <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(0,0,0,.9)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14, overflowY: "auto" }}>
      <div style={{ width: "100%", maxWidth: 330, background: "#1b1a16", border: "1px solid #6b5d3a", borderRadius: 10, padding: 14, textAlign: "center", color: "#f4ecd8", fontFamily: "Georgia, serif" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#f1d58a", marginBottom: 4 }}>Possible scripter</div>
        <div style={{ fontSize: 12, lineHeight: 1.45, marginBottom: 10, color: "#d9cfb4" }}>
          Your activity looked automatic. Pass two quick checks to prove you are a person. Step {need.step ?? 1} of 2.
        </div>

        {mode === "turnstile" && <div ref={box} style={{ display: "flex", justifyContent: "center", minHeight: 65 }} />}

        {mode === "sum" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send({ step: 1, answer });
            }}
          >
            <div style={{ fontSize: 15, marginBottom: 8 }}>{need.question}</div>
            <input
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              style={{ width: 90, textAlign: "center", fontSize: 16, padding: 6, borderRadius: 6, border: "1px solid #6b5d3a", background: "#0f0e0b", color: "#f4ecd8" }}
            />
            <div>
              <button disabled={busy || !answer.trim()} style={{ marginTop: 10, padding: "7px 18px", borderRadius: 6, border: "1px solid #f1d58a", background: "#2a2418", color: "#f1d58a", fontSize: 14, cursor: "pointer" }}>
                Continue
              </button>
            </div>
          </form>
        )}

        {mode === "cards" && need.id && (
          <div>
            <div style={{ fontSize: 15, marginBottom: 8, color: "#f1d58a" }}>{need.prompt}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {Array.from({ length: need.count ?? 6 }, (_, i) => (
                <button
                  key={`${need.id}-${i}`}
                  type="button"
                  onClick={() => toggle(i)}
                  aria-pressed={picked.includes(i)}
                  style={{ padding: 3, borderRadius: 8, cursor: "pointer", background: "transparent", border: picked.includes(i) ? "2px solid #f1d58a" : "2px solid transparent", boxShadow: picked.includes(i) ? "0 0 8px rgba(241,213,138,.6)" : "none" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/human/card?id=${encodeURIComponent(need.id ?? "")}&i=${i}`} alt="" draggable={false} style={card} />
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy || picked.length !== 2}
              onClick={() => void send({ step: 2, id: need.id, picks: picked })}
              style={{ marginTop: 10, padding: "7px 18px", borderRadius: 6, border: "1px solid #f1d58a", background: "#2a2418", color: "#f1d58a", fontSize: 14, cursor: "pointer", opacity: picked.length === 2 ? 1 : 0.5 }}
            >
              Confirm
            </button>
          </div>
        )}

        {err && <div style={{ marginTop: 8, fontSize: 12, color: "#ff9d8c" }}>{err}</div>}
      </div>
    </div>
  );
}
