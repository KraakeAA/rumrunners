"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { CONTACTS, type Line } from "@/lib/missions";

// A mission cutscene: the scene picture across the top, the speaker's portrait, and the words typed out in a
// dialogue box. Tap to finish a line, tap again for the next. Skip ends it at once.

export function Portrait({ who, size = 56, ring = true }: { who: Line["who"]; size?: number; ring?: boolean }) {
  const [broken, setBroken] = useState(false);
  const c = who === "narrator" || who === "you" ? null : CONTACTS[who];
  const colour = c?.colour ?? "#3d4a41";
  const initials = c ? c.name.replace(/^(Don|Inspector|Ma)\s+/, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("") : "YOU";
  const box: CSSProperties = {
    width: size,
    height: size,
    borderRadius: "50%",
    flexShrink: 0,
    overflow: "hidden",
    border: ring ? "2px solid #e4c04d" : "none",
    boxShadow: ring ? "0 0 0 2px rgba(0,0,0,0.6), 0 4px 14px rgba(0,0,0,0.55)" : "none",
    background: `radial-gradient(circle at 50% 30%, ${colour}, #0b0f0d 78%)`,
    display: "grid",
    placeItems: "center",
    color: "#f7efdb",
    fontFamily: "Georgia, serif",
    fontSize: size * (who === "you" ? 0.26 : 0.36),
    letterSpacing: 1,
    textShadow: "0 1px 3px #000"
  };
  if (c && !broken) {
    return (
      <span style={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.image} alt={c.name} onError={() => setBroken(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </span>
    );
  }
  return <span style={box}>{initials}</span>;
}

type Props = {
  lines: Line[];
  scene: string;
  label: string; // e.g. "Mission 5"
  title: string;
  onDone: () => void;
};

const CPS = 38; // letters a second

export default function Cutscene({ lines, scene, label, title, onDone }: Props) {
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(0);
  const [titleOn, setTitleOn] = useState(true);
  const done = useRef(false);
  const line = lines[at];
  const full = line?.text ?? "";
  const typing = shown < full.length;

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onDone();
  }, [onDone]);

  // The title card shows for a moment before the first line.
  useEffect(() => {
    const t = window.setTimeout(() => setTitleOn(false), 1800);
    return () => window.clearTimeout(t);
  }, []);

  // Type the line out.
  useEffect(() => {
    if (titleOn) return;
    setShown(0);
    const started = Date.now();
    const t = window.setInterval(() => {
      const n = Math.floor(((Date.now() - started) / 1000) * CPS);
      setShown(Math.min(n, full.length));
      if (n >= full.length) window.clearInterval(t);
    }, 30);
    return () => window.clearInterval(t);
  }, [at, full, titleOn]);

  // Stop the page behind from scrolling while the scene plays.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  function tap() {
    if (titleOn) {
      setTitleOn(false);
      return;
    }
    if (typing) {
      setShown(full.length);
      return;
    }
    if (at + 1 < lines.length) setAt(at + 1);
    else finish();
  }

  const who = line?.who ?? "narrator";
  const contact = who !== "narrator" && who !== "you" ? CONTACTS[who] : null;
  const name = who === "you" ? "You" : contact?.name ?? "";
  const plate = who === "you" ? "#4d3d1c" : contact?.colour ?? "#4d3d1c";

  return (
    <div
      onClick={tap}
      role="dialog"
      aria-label={`${label}: ${title}`}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 3000,
        background: "#050706",
        display: "flex",
        flexDirection: "column",
        cursor: "pointer",
        userSelect: "none",
        WebkitUserSelect: "none",
        animation: "rrCutIn 0.5s ease-out"
      }}
    >
      <style>{`
        @keyframes rrCutIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes rrKen { from { transform: scale(1.04) translateX(0); } to { transform: scale(1.18) translateX(-3%); } }
        @keyframes rrSlideL { from { opacity: 0; transform: translateX(-30px); } to { opacity: 1; transform: none; } }
        @keyframes rrSlideR { from { opacity: 0; transform: translateX(30px); } to { opacity: 1; transform: none; } }
        @keyframes rrFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes rrBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
        @keyframes rrTitle { 0% { opacity: 0; letter-spacing: 10px; } 25% { opacity: 1; } 100% { opacity: 1; letter-spacing: 3px; } }
      `}</style>

      {/* Letterbox bar */}
      <div style={{ height: "max(28px, env(safe-area-inset-top))", background: "#000", flexShrink: 0 }} />

      {/* The scene */}
      <div style={{ position: "relative", height: "34vh", minHeight: 170, overflow: "hidden", flexShrink: 0 }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `#111 url(${scene}) center / cover no-repeat`,
            animation: "rrKen 22s ease-in-out infinite alternate",
            filter: "sepia(0.35) contrast(1.05) brightness(0.8)"
          }}
        />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.25), rgba(5,7,6,0.15) 55%, #050706)" }} />
        {/* Film grain and vignette */}
        <div style={{ position: "absolute", inset: 0, boxShadow: "inset 0 0 120px rgba(0,0,0,0.85)" }} />
        <div style={{ position: "absolute", left: 12, top: 10, fontFamily: "Georgia, serif", fontSize: 11, letterSpacing: 3, color: "rgba(247,239,219,0.75)", textTransform: "uppercase" }}>
          {label} · {title}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            finish();
          }}
          style={{
            position: "absolute",
            right: 10,
            top: 8,
            padding: "4px 12px",
            borderRadius: 999,
            border: "1px solid rgba(228,192,77,0.6)",
            background: "rgba(0,0,0,0.55)",
            color: "#f0dfa8",
            fontSize: 12,
            letterSpacing: 1,
            cursor: "pointer"
          }}
        >
          Skip ▸▸
        </button>
      </div>

      {/* Title card */}
      {titleOn && (
        <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 20, textAlign: "center" }}>
          <div>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 13, letterSpacing: 6, color: "#e4c04d", textTransform: "uppercase", animation: "rrFade 0.8s" }}>{label}</div>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 30, color: "#f7efdb", marginTop: 8, animation: "rrTitle 1.6s ease-out", textShadow: "0 2px 12px rgba(228,192,77,0.35)" }}>
              {title}
            </div>
            <div style={{ width: 120, height: 1, margin: "14px auto 0", background: "linear-gradient(90deg, transparent, #e4c04d, transparent)" }} />
          </div>
        </div>
      )}

      {/* The speaker */}
      {!titleOn && line && (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: "0 14px 12px", minHeight: 0 }}>
          {who === "narrator" ? (
            <div key={at} style={{ flex: 1, display: "grid", placeItems: "center", padding: "10px 8px", animation: "rrFade 0.6s" }}>
              <p
                style={{
                  margin: 0,
                  maxWidth: 520,
                  textAlign: "center",
                  fontFamily: "Georgia, serif",
                  fontStyle: "italic",
                  fontSize: 18,
                  lineHeight: 1.55,
                  color: "#e9dfc6"
                }}
              >
                {full.slice(0, shown)}
                {typing && <span style={{ animation: "rrBlink 0.8s infinite" }}>▍</span>}
              </p>
            </div>
          ) : (
            <>
              <div
                key={`p-${at}`}
                style={{
                  display: "flex",
                  justifyContent: who === "you" ? "flex-end" : "flex-start",
                  marginBottom: -26,
                  position: "relative",
                  zIndex: 1,
                  padding: "0 8px",
                  animation: `${who === "you" ? "rrSlideR" : "rrSlideL"} 0.45s ease-out`
                }}
              >
                <Portrait who={who} size={112} />
              </div>
              <div
                style={{
                  position: "relative",
                  border: "1px solid #6b5d3a",
                  borderRadius: 10,
                  background: "linear-gradient(180deg, rgba(31,42,37,0.97), rgba(16,22,19,0.98))",
                  boxShadow: "0 -4px 30px rgba(0,0,0,0.6), inset 0 1px 0 rgba(240,223,168,0.12)",
                  padding: "30px 14px 14px",
                  minHeight: 120
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: -12,
                    left: who === "you" ? undefined : 128,
                    right: who === "you" ? 128 : undefined,
                    padding: "3px 12px",
                    borderRadius: 4,
                    background: `linear-gradient(180deg, ${plate}, #1a1410)`,
                    border: "1px solid #b0904a",
                    fontFamily: "Georgia, serif",
                    fontSize: 13,
                    color: "#f7efdb",
                    letterSpacing: 0.5,
                    whiteSpace: "nowrap",
                    maxWidth: "calc(100% - 150px)",
                    overflow: "hidden",
                    textOverflow: "ellipsis"
                  }}
                >
                  {name}
                </div>
                {contact && (
                  <div style={{ fontSize: 10, letterSpacing: 1, color: "#9c927a", textTransform: "uppercase", marginBottom: 6 }}>{contact.title}</div>
                )}
                <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: "#f1e8d3", fontFamily: "Georgia, serif" }}>
                  “{full.slice(0, shown)}
                  {typing ? <span style={{ animation: "rrBlink 0.8s infinite" }}>▍</span> : "”"}
                </p>
              </div>
            </>
          )}

          {/* Where we are, and the tap hint */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
            <div style={{ display: "flex", gap: 4 }}>
              {lines.map((_, n) => (
                <span key={n} style={{ width: n === at ? 16 : 6, height: 6, borderRadius: 3, background: n <= at ? "#e4c04d" : "#3d4a41", transition: "width 0.3s" }} />
              ))}
            </div>
            <span style={{ fontSize: 11, color: "#9c927a", letterSpacing: 1, animation: typing ? "none" : "rrBlink 1.4s infinite" }}>
              {typing ? "" : at + 1 < lines.length ? "TAP TO CONTINUE" : "TAP TO FINISH"}
            </span>
          </div>
        </div>
      )}

      {/* Letterbox bar */}
      <div style={{ height: "max(28px, env(safe-area-inset-bottom))", background: "#000", flexShrink: 0 }} />
    </div>
  );
}
