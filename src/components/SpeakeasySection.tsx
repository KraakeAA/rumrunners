"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { GameImage } from "@/components/GameImage";
import { useGame } from "@/components/GameContext";
import { EDDIE_GREETINGS } from "@/lib/speakeasy";

// The Speakeasy: Eddie's bar. Drag round the room, tap Eddie at the bar, then swipe through the drinks.
// Every drink boosts one part of the game for a while (see src/lib/speakeasy.ts). Open 6pm till 2am, the player's local time.

// The player's own timezone, sent with every request so Eddie keeps their local evening hours.
const zoneHeader = (): Record<string, string> => {
  try {
    return { "X-Time-Zone": Intl.DateTimeFormat().resolvedOptions().timeZone || "" };
  } catch {
    return {};
  }
};
// Pictures: public/images/speakeasy/room.webp (the room), public/images/speakeasy/eddie.webp (Eddie),
// and each drink uses its booze picture, public/images/<key>.webp.

type Drink = {
  key: string;
  name: string;
  line: string;
  note: string;
  boostMin: number;
  price: number;
  currency: "cash" | "gold";
  waitMin: number;
  waitLeft: number;
  boostLeft: number;
};
type Data = {
  open: boolean;
  closedText: string;
  hoursText: string;
  changeIn: number;
  city: string;
  money: number;
  gold: number;
  drinks: Drink[];
  tip: { price: number; waitLeft: number };
};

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
  height: 30,
  padding: "0 16px",
  borderRadius: 999,
  border: "1px solid #e4c04d",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 13,
  cursor: "pointer"
};
const pillOff: CSSProperties = { ...pill, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "default" };
const chip: CSSProperties = {
  padding: "2px 9px",
  borderRadius: 999,
  border: "1px solid #6b5a30",
  background: "rgba(176,144,74,0.12)",
  color: "#d9cfae",
  fontFamily: "Georgia, serif",
  fontSize: 11
};
const arrow: CSSProperties = {
  position: "absolute",
  top: "50%",
  transform: "translateY(-50%)",
  width: 34,
  height: 34,
  padding: 0,
  borderRadius: "50%",
  border: "1px solid #b0904a",
  background: "rgba(0,0,0,0.6)",
  color: "#f7efdb",
  fontSize: 22,
  lineHeight: "30px",
  fontFamily: "Georgia, serif",
  cursor: "pointer",
  zIndex: 2
};

const money = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
function mmss(secs: number) {
  const s = Math.max(0, Math.ceil(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(r).padStart(2, "0")}s`;
}
const waitText = (min: number) => (min >= 60 ? `${min / 60} hour${min === 60 ? "" : "s"}` : `${min} minutes`);
const priceText = (d: { price: number; currency: "cash" | "gold" }) => (d.currency === "gold" ? `${d.price} gold` : money(d.price));

// Where Eddie stands in the room picture, as a percentage across and down. Move these if he isn't under his tap area.
const EDDIE = { x: 87, y: 30 };
const ROOM_RATIO = 3; // width / height of the room picture
const ROOM_HEIGHT_VS_WIDTH = 0.72; // how tall the room view is compared with the screen width

export default function SpeakeasySection() {
  const { setMoney, setGold } = useGame();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [atBar, setAtBar] = useState(false);
  const [says, setSays] = useState(EDDIE_GREETINGS[0]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [i, setI] = useState(0);
  const [, setTick] = useState(0);
  const fetchedAt = useRef(Date.now());
  const counterRef = useRef<HTMLDivElement | null>(null);

  // The room: drag left and right to look around, like the Brothel.
  const [x, setX] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef({ down: false, startX: 0, startOffset: 0, moved: 0 });
  const placed = useRef(false);
  const limit = useCallback(() => {
    const w = wrapRef.current?.clientWidth ?? 0;
    const t = trackRef.current?.clientWidth ?? 0;
    return Math.min(0, w - t);
  }, []);
  const clampX = useCallback((v: number) => Math.max(limit(), Math.min(0, v)), [limit]);

  useEffect(() => {
    if (!data) return;
    if (!placed.current) {
      placed.current = true;
      // Start looking towards the bar, with Eddie in view.
      const w = wrapRef.current?.clientWidth ?? 0;
      const t = trackRef.current?.clientWidth ?? 0;
      setX(Math.max(Math.min(0, w - t), Math.min(0, w * 0.6 - (t * EDDIE.x) / 100)));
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
  function talkToEddie() {
    if (drag.current.moved > 6) return; // that was a drag, not a tap
    setAtBar(true);
    setSays(data && !data.open ? data.closedText : EDDIE_GREETINGS[Math.floor(Math.random() * EDDIE_GREETINGS.length)]);
    setNote(null);
    window.setTimeout(() => counterRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/speakeasy", { cache: "no-store", headers: zoneHeader() });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "The bar is shut right now.");
        return;
      }
      setError("");
      fetchedAt.current = Date.now();
      setData(body as Data);
      if (typeof body.money === "number") setMoney(body.money);
      if (typeof body.gold === "number") setGold(body.gold);
    } catch {
      setError("Unable to connect. Please try again.");
    }
  }, [setMoney, setGold]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [load]);

  const since = () => (Date.now() - fetchedAt.current) / 1000;

  async function order(body: Record<string, string>) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/speakeasy", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...zoneHeader() },
        body: JSON.stringify(body)
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        setSays(j.message || "There you go, pal.");
        setNote(null);
        fetchedAt.current = Date.now();
        setData({
          open: j.open,
          closedText: j.closedText,
          hoursText: j.hoursText,
          changeIn: j.changeIn,
          city: j.city,
          money: j.money,
          gold: j.gold,
          drinks: j.drinks,
          tip: j.tip
        });
        if (typeof j.money === "number") setMoney(j.money);
        if (typeof j.gold === "number") setGold(j.gold);
      } else {
        setNote({ ok: false, text: j.error || "That could not be done." });
      }
    } catch {
      setNote({ ok: false, text: "Unable to connect. Please try again." });
    }
    setBusy(false);
  }

  const drinks = data?.drinks ?? [];
  const n = drinks.length;
  const drink = n ? drinks[((i % n) + n) % n] : null;
  const prev = () => setI((v) => v - 1);
  const next = () => setI((v) => v + 1);
  const startX = useRef<number | null>(null);
  function swipeEnd(clientX: number) {
    if (startX.current === null) return;
    const dx = clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) < 40) return;
    if (dx < 0) next();
    else prev();
  }

  const running = (data?.drinks ?? []).filter((d) => d.boostLeft - since() > 0);
  const changeLeft = (data?.changeIn ?? 0) - since();
  // When the clock passes opening or closing time, ask the server again.
  const reloaded = useRef(false);
  useEffect(() => {
    if (!data || data.changeIn <= 0) return;
    if (changeLeft <= 0 && !reloaded.current) {
      reloaded.current = true;
      load().finally(() => {
        reloaded.current = false;
      });
    }
  });
  const tipLeft = (data?.tip.waitLeft ?? 0) - since();
  const drinkLeft = drink ? drink.waitLeft - since() : 0;

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={{ ...bar, borderRadius: "10px 10px 0 0", border: "1px solid #b0904a", borderBottom: "none" }}>
        Eddie&apos;s Speakeasy{data ? ` · ${data.city}` : ""}
      </div>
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
          <style>{`@keyframes rrEddieGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(228,192,77,0.0); } 50% { box-shadow: 0 0 0 6px rgba(228,192,77,0.35); } }`}</style>
          <div
            ref={trackRef}
            style={{ position: "absolute", top: 0, left: 0, height: "100%", aspectRatio: String(ROOM_RATIO), transform: `translateX(${x}px)`, willChange: "transform" }}
          >
            <div style={{ position: "absolute", inset: 0 }}>
              <GameImage slot="speakeasy/room" width="100%" height="100%" bare />
            </div>
            {/* Eddie behind the bar: tap him to be served */}
            <button
              type="button"
              aria-label="Talk to Eddie"
              onClick={talkToEddie}
              style={{
                position: "absolute",
                left: `${EDDIE.x}%`,
                top: `${EDDIE.y + 12}%`,
                width: "9%",
                height: "52%",
                transform: "translate(-50%, -50%)",
                padding: 0,
                border: atBar ? "none" : "1px solid rgba(228,192,77,0.6)",
                borderRadius: 16,
                background: "transparent",
                outline: "none",
                WebkitTapHighlightColor: "transparent",
                animation: atBar ? undefined : "rrEddieGlow 1.6s ease-in-out infinite",
                cursor: "pointer"
              }}
            />
            {!atBar && (
              <div
                style={{
                  position: "absolute",
                  left: `${EDDIE.x}%`,
                  top: "4%",
                  transform: "translateX(-50%)",
                  padding: "4px 9px",
                  borderRadius: 12,
                  background: "#fbf6ea",
                  color: "#2a1f14",
                  fontSize: 11,
                  whiteSpace: "nowrap",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.55)",
                  pointerEvents: "none"
                }}
              >
                Psst. Over here.
              </div>
            )}
          </div>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 4, textAlign: "center", pointerEvents: "none", fontSize: 10, color: "rgba(247,239,219,0.8)", textShadow: "0 1px 3px #000" }}>
            ‹ Drag to look around · tap Eddie at the bar ›
          </div>
        </div>
      </div>

      {error && !data && <p className="flavour">{error}</p>}
      {!data && !error && <p className="flavour">Loading...</p>}

      {data && (
        <div style={{ ...card, padding: "6px 10px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span style={{ color: "#c9bfa6", fontSize: 11 }}>
              {data.hoursText}
              {data.open && changeLeft > 0 ? ` Last orders in ${mmss(changeLeft)}.` : ""}
            </span>
            <span style={{ whiteSpace: "nowrap", fontSize: 12 }}>
              <strong style={{ color: "#8fdf9a" }}>{money(data.money)}</strong>
              <strong style={{ color: "#f2cf5a", marginLeft: 8 }}>{data.gold.toLocaleString("en-GB")} gold</strong>
            </span>
          </div>
          {running.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {running.map((d) => (
                <span key={d.key} style={chip}>
                  {d.name}: {d.note} <b style={{ color: "#ffe08a", fontWeight: 400 }}>{mmss(d.boostLeft - since())}</b>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {data && !data.open && (
        <div style={{ ...card, textAlign: "center", border: "1px solid #a0443c", background: "linear-gradient(180deg, #3a1f1c, #22110f)", color: "#f3d2c8" }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#ffb4a8" }}>Closed</div>
          <div style={{ marginTop: 3, fontSize: 12 }}>{data.closedText}</div>
          {data.changeIn > 0 && changeLeft > 0 && <div style={{ marginTop: 4, fontSize: 11, color: "#ffe08a" }}>Doors open in {mmss(changeLeft)}</div>}
        </div>
      )}

      {data && !atBar && (
        <div style={{ ...card, textAlign: "center", color: "#c9bfa6" }}>Walk up to the bar and tap Eddie to order a drink.</div>
      )}

      {data && atBar && drink && (
        <div ref={counterRef} style={{ scrollMarginTop: 8 }}>
          {/* Eddie, with what he's saying */}
          <div style={{ ...card, display: "flex", gap: 10, alignItems: "flex-start" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/speakeasy/eddie.webp"
              alt="Eddie the barman"
              style={{ width: 92, height: 123, flex: "0 0 92px", objectFit: "cover", borderRadius: 8, border: "1px solid #b0904a" }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#ffe08a" }}>Eddie</div>
              <div style={{ fontSize: 10, color: "#9a937d", marginBottom: 5 }}>The barman. Hears everything.</div>
              <div
                style={{
                  position: "relative",
                  padding: "7px 10px",
                  borderRadius: 12,
                  background: "#fbf6ea",
                  color: "#2a1f14",
                  fontSize: 12,
                  lineHeight: 1.4
                }}
              >
                {says}
                <div style={{ position: "absolute", left: -5, top: 12, width: 10, height: 10, background: "#fbf6ea", transform: "rotate(45deg)" }} />
              </div>
              <div style={{ marginTop: 7 }}>
                {!data.open ? (
                  <button type="button" style={{ ...pillOff, height: 26, fontSize: 11, padding: "0 10px" }} disabled>
                    Eddie's shut for the night
                  </button>
                ) : tipLeft > 0 ? (
                  <button type="button" style={{ ...pillOff, height: 26, fontSize: 11, padding: "0 10px" }} disabled>
                    More gossip in {mmss(tipLeft)}
                  </button>
                ) : (
                  <button
                    type="button"
                    style={{ ...pill, height: 26, fontSize: 11, padding: "0 10px", opacity: busy ? 0.6 : 1 }}
                    disabled={busy || data.money < data.tip.price}
                    onClick={() => order({ action: "tip" })}
                  >
                    What&apos;s the word, Eddie? ({money(data.tip.price)})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* The drinks: swipe or use the arrows */}
          <div
            style={{
              marginTop: 6,
              border: "1px solid #3d4a41",
              borderRadius: 10,
              overflow: "hidden",
              boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
              background: "radial-gradient(ellipse at 50% -10%, rgba(228,192,77,0.25), transparent 62%), linear-gradient(180deg, #2a1a10, #120b06)"
            }}
          >
            <style>{`@keyframes rrDrinkIn { from { opacity: 0; transform: translateX(14px) scale(0.95); } to { opacity: 1; transform: none; } }`}</style>
            <div
              style={{ position: "relative", height: 190, touchAction: "pan-y" }}
              onTouchStart={(e) => {
                startX.current = e.touches[0].clientX;
              }}
              onTouchEnd={(e) => swipeEnd(e.changedTouches[0].clientX)}
            >
              {/* The bar top the glass sits on */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 34,
                  background: "linear-gradient(180deg, #6b3a1c, #3a1d0c)",
                  borderTop: "2px solid #b0904a",
                  boxShadow: "inset 0 6px 10px rgba(255,210,140,0.15)"
                }}
              />
              <div
                key={drink.key}
                style={{ position: "absolute", left: 0, right: 0, top: 10, display: "flex", justifyContent: "center", animation: "rrDrinkIn 0.28s ease-out" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/images/${drink.key}.webp`}
                  alt={drink.name}
                  style={{ width: 150, height: 150, objectFit: "cover", borderRadius: 8, border: "2px solid #b0904a", boxShadow: "0 8px 14px rgba(0,0,0,0.7)" }}
                />
              </div>
              <button type="button" aria-label="Previous drink" style={{ ...arrow, left: 8 }} onClick={prev}>
                ‹
              </button>
              <button type="button" aria-label="Next drink" style={{ ...arrow, right: 8 }} onClick={next}>
                ›
              </button>
              <div style={{ position: "absolute", top: 6, right: 10, fontSize: 10, color: "#d9cfae" }}>
                {((i % n) + n) % n + 1} / {n}
              </div>
            </div>
            <div style={{ padding: "8px 10px 10px", textAlign: "center", background: "#151d19", borderTop: "1px solid #3d4a41" }}>
              <div style={{ fontFamily: "Georgia, serif", fontSize: 17, color: "#ffe08a" }}>{drink.name}</div>
              <div style={{ marginTop: 3, fontSize: 12, color: "#f1e8d3" }}>{drink.note}</div>
              <div style={{ marginTop: 2, fontSize: 10, color: "#9a937d" }}>
                Lasts {waitText(drink.boostMin)} · {priceText(drink)} · one every {waitText(drink.waitMin)}
              </div>
              <div style={{ marginTop: 8 }}>
                {!data.open ? (
                  <button type="button" style={pillOff} disabled>
                    Not serving right now
                  </button>
                ) : drinkLeft > 0 ? (
                  <button type="button" style={pillOff} disabled>
                    Another in {mmss(drinkLeft)}
                  </button>
                ) : (drink.currency === "gold" ? data.gold : data.money) < drink.price ? (
                  <button type="button" style={pillOff} disabled>
                    Needs {priceText(drink)}
                  </button>
                ) : (
                  <button type="button" style={{ ...pill, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => order({ action: "drink", key: drink.key })}>
                    Order for {priceText(drink)}
                  </button>
                )}
              </div>
              <div style={{ display: "flex", justifyContent: "center", gap: 5, marginTop: 9 }}>
                {drinks.map((d, k) => (
                  <button
                    key={d.key}
                    type="button"
                    aria-label={d.name}
                    onClick={() => setI(k)}
                    style={{
                      width: 8,
                      height: 8,
                      padding: 0,
                      borderRadius: "50%",
                      border: "none",
                      background: k === ((i % n) + n) % n ? "#e4c04d" : "#4d4535",
                      cursor: "pointer"
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {note && <p style={{ color: note.ok ? "#9fd39a" : "#f09a8c", textAlign: "center", fontSize: 12, margin: "8px 0" }}>{note.text}</p>}
        </div>
      )}
    </div>
  );
}
