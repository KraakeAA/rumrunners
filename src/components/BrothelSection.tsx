"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { GameImage } from "@/components/GameImage";
import { useGame } from "@/components/GameContext";

type Girl = {
  key: string;
  name: string;
  title: string;
  blurb: string;
  line: string;
  perk: string;
  gold: number;
  cooldownMin: number;
  button: string;
  readyInMs: number;
};
type Data = { gold: number; halfMs?: number; gymMs?: number; jailMs?: number; hostesses: Girl[] };

const bar: CSSProperties = {
  padding: "3px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontWeight: 400,
  fontSize: 13,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  textShadow: "0 1px 2px #000"
};
const card: CSSProperties = {
  marginTop: 6,
  padding: 8,
  borderRadius: 10,
  border: "1px solid #3d4a41",
  background: "linear-gradient(180deg, #1d2823, #151d19)",
  boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
  color: "#f1e8d3",
  fontSize: 12
};
const pill: CSSProperties = {
  height: 26,
  padding: "0 12px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer"
};
const chip: CSSProperties = {
  padding: "2px 9px",
  borderRadius: 999,
  border: "1px solid #6b5a30",
  background: "rgba(176,144,74,0.12)",
  color: "#d9cfae",
  fontFamily: "Georgia, serif",
  fontSize: 11
};
const pillOff: CSSProperties = { ...pill, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "default" };

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(r).padStart(2, "0")}s`;
}

// Where each lady sits in the room picture: the middle of her head, as a percentage across and down the whole picture.
// Move these if a lady in the picture isn't under her tap area.
const SPOTS: Record<string, { x: number; y: number }> = {
  dolly: { x: 13, y: 35 },
  maisie: { x: 37, y: 34 },
  vera: { x: 63, y: 34 },
  violet: { x: 85, y: 35 }
};
// Hearts for the cut scene: fixed positions and timings so they look scattered but never change between renders.
const HEARTS = Array.from({ length: 28 }, (_, i) => {
  const r = (n: number) => {
    const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  return { left: r(1) * 92, top: r(2) * 92, size: 16 + r(3) * 30, delay: r(4) * 2.6, dur: 1.8 + r(5) * 1.8, colour: r(6) > 0.5 ? "#ff4d6d" : "#ff8fab" };
});
const ROOM_RATIO = 2.4; // width / height of the room picture
const ROOM_HEIGHT_VS_WIDTH = 1.15; // how tall the room is compared with the screen width

export default function BrothelSection() {
  const { setGold } = useGame();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const fetchedAt = useRef(Date.now());
  const [sel, setSel] = useState<string | null>(null);
  const [scene, setScene] = useState<{ name: string; text: string } | null>(null);
  const [x, setX] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef({ down: false, startX: 0, startOffset: 0, moved: 0 });
  const centred = useRef(false);

  // The cut scene closes by itself after a few seconds.
  useEffect(() => {
    if (!scene) return;
    const t = window.setTimeout(() => setScene(null), 7000);
    return () => window.clearTimeout(t);
  }, [scene]);

  const limit = useCallback(() => {
    const w = wrapRef.current?.clientWidth ?? 0;
    const t = trackRef.current?.clientWidth ?? 0;
    return Math.min(0, w - t);
  }, []);
  const clampX = useCallback((v: number) => Math.max(limit(), Math.min(0, v)), [limit]);

  useEffect(() => {
    if (!data) return;
    if (!centred.current) {
      centred.current = true;
      setX(limit() / 2);
    }
    const onResize = () => setX((v) => Math.max(limit(), Math.min(0, v)));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [data, limit]);

  function down(e: RPointerEvent<HTMLDivElement>) {
    drag.current = { down: true, startX: e.clientX, startOffset: x, moved: 0 };
  }
  function move(e: RPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d.down) return;
    const dx = e.clientX - d.startX;
    d.moved = Math.max(d.moved, Math.abs(dx));
    setX(clampX(d.startOffset + dx));
  }
  function up() {
    drag.current.down = false;
  }
  function pick(key: string) {
    if (drag.current.moved > 6) return; // that was a drag, not a tap
    setSel(key);
    setMsg("");
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/brothel", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Unavailable right now.");
        return;
      }
      setError("");
      fetchedAt.current = Date.now();
      setData(body as Data);
      if (typeof body.gold === "number") setGold(body.gold);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, [setGold]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [load]);

  async function book(key: string) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/brothel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key })
      });
      const body = await res.json();
      if (res.ok) {
        const who = data?.hostesses.find((h) => h.key === key)?.name ?? "";
        setMsg("");
        setScene({ name: who, text: body.message || "" });
        setSel(null);
        fetchedAt.current = Date.now();
        setData({ gold: body.gold, halfMs: body.halfMs, gymMs: body.gymMs, jailMs: body.jailMs, hostesses: body.hostesses });
        if (typeof body.gold === "number") setGold(body.gold);
      } else {
        setMsg(body.error || "That could not be completed.");
      }
    } catch {
      setMsg("Unable to connect. Please try again.");
    }
    setBusy(false);
  }

  const left = (g: Girl) => g.readyInMs - (Date.now() - fetchedAt.current);

  // The bubble and the card are kept inside the part of the room that can be seen right now, so they are
  // never cut off at the edge. The little arrow still points at the lady.
  const seen = () => {
    const w = wrapRef.current?.clientWidth ?? 0;
    const t = trackRef.current?.clientWidth ?? 0;
    if (!w || !t) return [0, 100] as const;
    return [Math.max(0, (-x / t) * 100), Math.min(100, ((-x + w) / t) * 100)] as const;
  };
  const place = (spotX: number, width: number) => {
        const [lo, hi] = seen();
    const half = width / 2;
    const centre = Math.max(lo + half + 1, Math.min(hi - half - 1, spotX));
    const arrow = Math.max(12, Math.min(88, ((spotX - (centre - half)) / width) * 100));
    return { centre, arrow };
  };
  const halfLeft = (data?.halfMs ?? 0) - (Date.now() - fetchedAt.current);
  const gymLeft = (data?.gymMs ?? 0) - (Date.now() - fetchedAt.current);
  const jailLeft = (data?.jailMs ?? 0) - (Date.now() - fetchedAt.current);

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ ...bar, borderRadius: "10px 10px 0 0", border: "1px solid #b0904a", borderBottom: "none" }}>Brothel</div>
      <div style={{ borderRadius: "0 0 10px 10px", overflow: "hidden", border: "1px solid #3d4a41", borderTop: "none", boxShadow: "0 2px 6px rgba(0,0,0,0.45)" }}>
        <div
          ref={wrapRef}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={up}
          style={{ position: "relative", width: "100%", aspectRatio: `1 / ${ROOM_HEIGHT_VS_WIDTH}`, overflow: "hidden", touchAction: "pan-y", cursor: "grab", background: "#120d0a" }}
        >
          <div
            ref={trackRef}
            style={{ position: "absolute", top: 0, left: 0, height: "100%", aspectRatio: String(ROOM_RATIO), transform: `translateX(${x}px)`, willChange: "transform" }}
          >
            <div style={{ position: "absolute", inset: 0 }}>
              <GameImage slot="brothel/room" width="100%" height="100%" bare />
            </div>
            {data &&
              data.hostesses.map((g) => {
                const spot = SPOTS[g.key] ?? { x: 50, y: 50 };
                const on = sel === g.key;
                const resting = left(g) > 0;
                return (
                  <div key={g.key}>
                    <button
                      type="button"
                      aria-label={g.name}
                      onClick={() => pick(g.key)}
                      style={{
                        position: "absolute",
                        left: `${spot.x}%`,
                        top: `${spot.y + 22}%`,
                        width: "22%",
                        height: "62%",
                        transform: "translate(-50%, -50%)",
                        padding: 0,
                        border: "none",
                        borderRadius: 16,
                        background: "transparent",
                        outline: "none",
                        WebkitTapHighlightColor: "transparent",
                        cursor: "pointer"
                      }}
                    />
                    {on && (
                      <div
                        style={{
                          position: "absolute",
                          left: `${place(spot.x, 21).centre}%`,
                          bottom: "72%",
                          transform: "translateX(-50%)",
                          width: "21%",
                          padding: "6px 8px",
                          borderRadius: 12,
                          background: "#fbf6ea",
                          color: "#2a1f14",
                          fontSize: 11,
                          lineHeight: 1.3,
                          textAlign: "center",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.55)",
                          pointerEvents: "none"
                                                  }}
                      >
                        {g.line}
                        <div style={{ position: "absolute", left: `${place(spot.x, 21).arrow}%`, bottom: -6, width: 12, height: 12, background: "#fbf6ea", transform: "translateX(-50%) rotate(45deg)" }} />
                      </div>
                    )}
                    {on && (
                      <div
                        style={{
                          position: "absolute",
                          left: `${place(spot.x, 20).centre}%`,
                          top: "70%",
                          transform: "translateX(-50%)",
                          width: "20%",
                          padding: "6px 6px 7px",
                          borderRadius: 12,
                          background: "rgba(12,9,7,0.82)",
                          border: "1px solid #b0904a",
                          textAlign: "center",
                          boxShadow: "0 2px 10px rgba(0,0,0,0.7)"
                        }}
                      >
                        <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#ffe08a" }}>{g.name}</div>
                        <div style={{ margin: "2px 0 5px", minHeight: 26, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, lineHeight: 1.3, color: "#d9cfae" }}>{g.perk}</div>
                        {resting ? (
                          <button type="button" style={{ ...pillOff, width: "100%", padding: "0 4px" }} disabled>
                            Ready in {mmss(left(g))}
                          </button>
                        ) : data.gold < g.gold ? (
                          <button type="button" style={{ ...pillOff, width: "100%", padding: "0 4px" }} disabled>
                            Needs {g.gold} gold
                          </button>
                        ) : (
                          <button
                            type="button"
                            style={{ ...pill, width: "100%", padding: "0 4px", opacity: busy ? 0.6 : 1 }}
                            disabled={busy}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => book(g.key)}
                          >
                            {g.gold} gold
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 4, textAlign: "center", pointerEvents: "none", fontSize: 10, color: "rgba(247,239,219,0.75)", textShadow: "0 1px 3px #000" }}>
            ‹ Drag to look around · tap a lady ›
          </div>
        </div>
      </div>

      {error && !data && <p className="flavour">{error}</p>}
      {!data && !error && <p className="flavour">Loading...</p>}

      {data && (
        <>
          <div style={{ ...card, padding: "6px 10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span style={{ color: "#c9bfa6", fontSize: 11 }}>Madame Rose&apos;s parlour. All paid in gold.</span>
              <strong style={{ color: "#ffe08a", whiteSpace: "nowrap", fontSize: 12 }}>{data.gold.toLocaleString("en-GB")} gold</strong>
            </div>
            {(halfLeft > 0 || gymLeft > 0 || jailLeft > 0) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {halfLeft > 0 && (
                  <span style={chip}>
                    Crime &amp; theft waits halved <b style={{ color: "#ffe08a", fontWeight: 400 }}>{mmss(halfLeft)}</b>
                  </span>
                )}
                {gymLeft > 0 && (
                  <span style={chip}>
                    Gym energy halved <b style={{ color: "#ffe08a", fontWeight: 400 }}>{mmss(gymLeft)}</b>
                  </span>
                )}
                {jailLeft > 0 && (
                  <span style={chip}>
                    Crime &amp; theft jail time halved <b style={{ color: "#ffe08a", fontWeight: 400 }}>{mmss(jailLeft)}</b>
                  </span>
                )}
              </div>
            )}
          </div>

          {!sel && (
            <div style={{ ...card, textAlign: "center", color: "#c9bfa6" }}>Tap one of the ladies to see what she offers.</div>
          )}

          {msg && <p style={{ color: "#ddc18d", textAlign: "center", fontSize: 12 }}>{msg}</p>}
        </>
      )}
      {scene && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setScene(null)}
          style={{ position: "fixed", inset: 0, zIndex: 200, background: "#000", overflow: "hidden", animation: "bfade 0.6s ease-out both" }}
        >
          <style>{`
            @keyframes bfade { from { opacity: 0 } to { opacity: 1 } }
            @keyframes bheart { 0% { transform: scale(0) translateY(0); opacity: 0 } 25% { transform: scale(1.15) translateY(-6px); opacity: 1 } 100% { transform: scale(0.9) translateY(-46px); opacity: 0 } }
          `}</style>
          {HEARTS.map((h, i) => (
            <span
              key={i}
              style={{
                position: "absolute",
                left: `${h.left}%`,
                top: `${h.top}%`,
                fontSize: h.size,
                color: h.colour,
                opacity: 0,
                animation: `bheart ${h.dur}s ease-out ${h.delay}s infinite`,
                pointerEvents: "none"
              }}
            >
              ❤
            </span>
          ))}
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 26, color: "#ffe08a", textShadow: "0 0 12px rgba(255,77,109,0.7)" }}>{scene.name}</div>
            <div style={{ marginTop: 10, maxWidth: 300, fontSize: 14, lineHeight: 1.5, color: "#f7efdb" }}>{scene.text}</div>
            <div style={{ marginTop: 22, fontSize: 11, color: "#7d7663" }}>Tap anywhere to go back</div>
          </div>
        </div>
      )}
    </div>
  );
}
