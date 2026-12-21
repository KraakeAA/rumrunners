"use client";

import { useEffect, useRef, useState } from "react";

type Need = { needed: boolean; mode?: "turnstile" | "sum"; siteKey?: string; question?: string; proof?: string };

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string };
  }
}

// Shown over the game when it suspects a script. A person passes in one tap; a script can't.
export default function HumanCheck() {
  const [need, setNeed] = useState<Need>({ needed: false });
  const [answer, setAnswer] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  async function look() {
    try {
      const r = await fetch("/api/human", { cache: "no-store" });
      if (r.ok) setNeed((await r.json()) as Need);
    } catch {
      /* try again next time */
    }
  }

  useEffect(() => {
    void look();
    const t = setInterval(look, 20000);
    return () => clearInterval(t);
  }, []);

  async function send(extra: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/human", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(extra) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setNeed({ needed: false });
        setAnswer("");
      } else {
        setErr(d.error || "That was not right. Try again.");
        void look();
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
        window.turnstile.render(box.current, { sitekey: siteKey, callback: (token: string) => void send({ token }) });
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

  if (!need.needed) return null;

  return (
    <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(0,0,0,.88)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}>
      <div style={{ width: "100%", maxWidth: 320, background: "#1b1a16", border: "1px solid #6b5d3a", borderRadius: 10, padding: 16, textAlign: "center", color: "#f4ecd8", fontFamily: "Georgia, serif" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#f1d58a", marginBottom: 6 }}>Quick check</div>
        <div style={{ fontSize: 13, lineHeight: 1.45, marginBottom: 12 }}>Your activity looked automatic. Prove you are a person to carry on.</div>
        {mode === "turnstile" ? (
          <div ref={box} style={{ display: "flex", justifyContent: "center", minHeight: 65 }} />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send({ proof: need.proof, answer });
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
        {err && <div style={{ marginTop: 8, fontSize: 12, color: "#ff9d8c" }}>{err}</div>}
      </div>
    </div>
  );
}
