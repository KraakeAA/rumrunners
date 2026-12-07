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
type Data = { gold: number; hostesses: Girl[] };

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
  const [x, setX] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef({ down: false, startX: 0, startOffset: 0, moved: 0 });
  const centred = useRef(false);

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
        setMsg(body.message || "");
        fetchedAt.current = Date.now();
        setData({ gold: body.gold, hostesses: body.hostesses });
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
                        background: on ? "rgba(228,192,77,0.16)" : "transparent",
                        boxShadow: on ? "0 0 14px rgba(228,192,77,0.55)" : "none",
                        cursor: "pointer"
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        left: `${spot.x}%`,
                        top: `${spot.y + 50}%`,
                        transform: "translateX(-50%)",
                        pointerEvents: "none",
                        fontFamily: "Georgia, serif",
                        fontSize: 11,
                        color: on ? "#ffe08a" : "#f7efdb",
                        opacity: resting ? 0.65 : 1,
                        textShadow: "0 1px 3px #000, 0 0 6px #000"
                      }}
                    >
                      {g.name}
                    </div>
                    {on && (
                      <div
                        style={{
                          position: "absolute",
                          left: `${spot.x}%`,
                          bottom: `${100 - spot.y + 6}%`,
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
                        <div style={{ position: "absolute", left: "50%", bottom: -6, width: 12, height: 12, background: "#fbf6ea", transform: "translateX(-50%) rotate(45deg)" }} />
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
          <div style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px" }}>
            <span style={{ color: "#c9bfa6" }}>Madame Rose&apos;s parlour. Everything here is paid for in gold.</span>
            <strong style={{ color: "#ffe08a", whiteSpace: "nowrap" }}>{data.gold.toLocaleString("en-GB")} gold</strong>
          </div>

          {!sel && (
            <div style={{ ...card, textAlign: "center", color: "#c9bfa6" }}>Tap one of the ladies to see what she offers.</div>
          )}

          {data.hostesses
            .filter((g) => g.key === sel)
            .map((g) => {
              const wait = left(g);
              const ready = wait <= 0;
              const afford = data.gold >= g.gold;
              return (
                <div key={g.key} style={{ ...card, display: "flex", gap: 8 }}>
                  <div style={{ width: 72, flexShrink: 0, alignSelf: "flex-start", borderRadius: 8, overflow: "hidden", border: "1px solid #3d4a41" }}>
                    <GameImage slot={`brothel/${g.key}`} width="100%" ratio={3 / 4} bare />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb" }}>{g.name}</div>
                    <div style={{ fontSize: 11, color: "#a89f86" }}>{g.title}</div>
                    <div style={{ marginTop: 3, fontSize: 11, lineHeight: 1.4, color: "#c9bfa6" }}>{g.blurb}</div>
                    <div style={{ marginTop: 4, fontSize: 12 }}>
                      <span style={{ color: "#c9bfa6" }}>You get: </span>
                      <strong style={{ color: "#9cd39c" }}>{g.perk}</strong>
                    </div>
                    <div style={{ marginTop: 6, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 11, color: "#7d7663" }}>
                        <span style={{ color: "#ffe08a" }}>{g.gold} gold</span>
                        {" · rests "}
                        {g.cooldownMin >= 60 ? `${g.cooldownMin / 60}h` : `${g.cooldownMin} min`}
                      </span>
                      {ready ? (
                        <button type="button" style={busy || !afford ? pillOff : pill} disabled={busy || !afford} onClick={() => book(g.key)}>
                          {afford ? g.button : "Not enough gold"}
                        </button>
                      ) : (
                        <button type="button" style={pillOff} disabled>
                          Ready in {mmss(wait)}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

          {msg && <p style={{ color: "#ddc18d", textAlign: "center", fontSize: 12 }}>{msg}</p>}
        </>
      )}
    </div>
  );
}
