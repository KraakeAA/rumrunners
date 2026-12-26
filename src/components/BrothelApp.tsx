"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GameImage } from "@/components/GameImage";
import { GoldIcon } from "@/components/CurrencyIcons";
import { useGame } from "@/components/GameContext";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Brothel as an interactive app screen: the parlour is a room wider than the phone, so you drag to look around.
// Tap a lady and a small bubble opens above her head with what she offers and a Purchase button. Purchase starts a short
// bit of talk with her, and only when the talking is done is the gold taken (same /api/brothel as the website page).
// Then the hearts cut scene plays, as it always has.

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
type Data = { gold: number; energyFull?: boolean; halfMs?: number; gymMs?: number; jailMs?: number; hostesses: Girl[] };

// Where each lady sits in the room picture: the middle of her head, as a percentage across and down the picture.
const SPOTS: Record<string, { x: number; y: number }> = {
  dolly: { x: 13, y: 35 },
  maisie: { x: 37, y: 34 },
  vera: { x: 63, y: 34 },
  violet: { x: 85, y: 35 }
};
const ROOM_RATIO = 2.4; // width / height of the room picture

// What she says after you choose her. The first line is her own line from the server; this is the second.
const TALK: Record<string, string> = {
  dolly: "Pour us a drink and tell me everything. Nothing ever takes long when you're with me.",
  maisie: "Sit back and close your eyes, love. Those weights won't know what hit them.",
  vera: "One little word from me and the sergeant forgets your name. Cigarette?",
  violet: "Pour yourself a drink, darling. You've had a long day, and I intend to put that right."
};

// Hearts for the cut scene: fixed positions and timings so they look scattered but never change between renders.
const HEARTS = Array.from({ length: 28 }, (_, i) => {
  const r = (n: number) => {
    const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  return { left: r(1) * 92, top: r(2) * 92, size: 16 + r(3) * 30, delay: r(4) * 2.6, dur: 1.8 + r(5) * 1.8, colour: r(6) > 0.5 ? "#ff4d6d" : "#ff8fab" };
});

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(r).padStart(2, "0")}s`;
}
const rest = (min: number) => (min >= 60 ? `${Math.round(min / 60)} hours` : `${min} minutes`);

const CSS = `
.bra{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.bra button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.bra-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.bra-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.bra-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.bra-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.bra-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.bra-scene{position:relative;flex:1;min-height:0;border:1.5px solid #a08340;border-radius:18px;overflow:hidden;background:#120d0a}
.bra-pan{position:absolute;inset:0;overflow-x:auto;overflow-y:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.bra-pan::-webkit-scrollbar{display:none}
.bra-room{position:relative;height:100%;aspect-ratio:${ROOM_RATIO};flex:none}
.bra-tap{position:absolute;display:block;padding:0;margin:0;border:0;background:transparent;cursor:pointer;transform:translate(-50%,0)}
.bra-tag{position:absolute;transform:translate(-50%,0);padding:3px 10px;border-radius:999px;background:rgba(10,14,11,.85);border:1px solid #a08340;text-align:center;white-space:nowrap;line-height:1.2;pointer-events:none;display:flex;align-items:center;gap:5px;flex-direction:column}
.bra-tag b{display:block;font-weight:400;font-size:13px;color:#f3e6bd}
.bra-tag span{display:flex;align-items:center;gap:3px;font-size:10px;color:#ffe08a}
.bra-tag.rest{border-color:#4a4a3a}
.bra-tag.rest span{color:#8f8873}
.bra-bub{position:absolute;z-index:5;width:210px;padding:8px 10px 9px;border-radius:14px;background:rgba(14,19,15,.96);border:1.5px solid #a08340;text-align:center;box-shadow:0 4px 16px rgba(0,0,0,.6);transform:translateX(-50%)}
.bra-bub:after{content:"";position:absolute;left:50%;bottom:-7px;width:12px;height:12px;background:#0e130f;border-right:1.5px solid #a08340;border-bottom:1.5px solid #a08340;transform:translateX(-50%) rotate(45deg)}
.bra-bub h4{margin:0;font-weight:400;font-size:16px;color:#f3e6bd}
.bra-bub small{display:block;font-size:9px;letter-spacing:1px;color:#b0904a;text-transform:uppercase;margin-bottom:4px}
.bra-bub .pk{font-size:11px;color:#ffe08a;line-height:1.3;margin-bottom:7px}
.bra-buy{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:7px 0;border-radius:11px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 12px Georgia,serif;letter-spacing:1px;white-space:nowrap;text-transform:uppercase;box-shadow:0 3px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.4);cursor:pointer}
.bra-buy:active:not(:disabled){transform:translateY(2px);box-shadow:0 1px 0 #3d2f10}
.bra-buy:disabled{background:#1a221e;border-color:#3d4a41;color:#8f8873;box-shadow:none;cursor:default;font-weight:400;letter-spacing:0;text-transform:none;font-size:12px}
.bra-arrow{position:absolute;top:50%;transform:translateY(-50%);z-index:3;width:28px;height:54px;display:flex;align-items:center;justify-content:center;font-size:26px;color:rgba(243,226,170,.85);pointer-events:none;text-shadow:0 1px 4px #000}
.bra-arrow.l{left:0;background:linear-gradient(90deg,rgba(0,0,0,.5),transparent)}
.bra-arrow.r{right:0;background:linear-gradient(270deg,rgba(0,0,0,.5),transparent)}
.bra-low{position:absolute;left:0;right:0;bottom:0;padding:22px 0 7px;text-align:center;font-size:11px;color:#d4cab2;background:linear-gradient(180deg,transparent,rgba(5,4,2,.9));pointer-events:none;z-index:3}
.bra-chips{position:absolute;left:6px;right:6px;top:6px;z-index:3;display:flex;flex-wrap:wrap;gap:4px;pointer-events:none}
.bra-chip{padding:2px 8px;border-radius:999px;border:1px solid #6b5a30;background:rgba(10,14,11,.85);font-size:10px;color:#d9cfae}
.bra-chip b{font-weight:400;color:#ffe08a}
.bra-st{display:grid;grid-template-columns:1fr 1fr;border:1px solid #2c2a1d;border-radius:13px;background:#0e1713;flex:0 0 auto}
.bra-st div{text-align:center;padding:4px 0;border-right:1px solid #2c2a1d}
.bra-st div:last-child{border:0}
.bra-st small{display:block;font-size:11px;color:#8f8873}
.bra-st span{display:inline-flex;align-items:center;gap:5px;font-size:14px}
.bra-talk{position:absolute;inset:0;z-index:20;background:rgba(0,0,0,.35);cursor:pointer}
.bra-dlg{position:absolute;left:8px;right:8px;bottom:8px;padding:11px 12px 8px;border-radius:16px;background:rgba(10,14,11,.95);border:1.5px solid #a08340;box-shadow:0 4px 16px rgba(0,0,0,.7);animation:braIn .25s ease-out both}
.bra-dlg .nm{position:absolute;left:12px;top:-12px;padding:2px 12px;border-radius:999px;background:linear-gradient(180deg,#d8b45a,#8a6e30);border:1px solid #e4c482;font-size:13px;color:#1a1405}
.bra-dlg p{margin:6px 0 4px;font-size:14px;line-height:1.4;color:#f3e6bd}
.bra-dlg .nx{text-align:right;font-size:11px;color:#b0904a}
@keyframes braIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.bra-dim{position:absolute;inset:0;z-index:50;background:rgba(0,0,0,.62)}
.bra-sheet{position:absolute;left:0;right:0;bottom:0;max-height:82%;z-index:51;display:flex;flex-direction:column;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 16px 14px;box-shadow:0 -10px 30px rgba(0,0,0,.6)}
.bra-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 10px;flex:0 0 auto}
.bra-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.bra-body p{margin:0 0 9px;font-size:13px;line-height:1.5;color:#d4cab2}
.bra-body b{font-weight:400;color:#f3e6bd}
.bra-go{display:block;width:100%;flex:0 0 auto;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:4px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;text-align:center;box-sizing:border-box}
.bra-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:60;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;background:rgba(122,40,30,.96);border:1px solid #e25a48;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;
export default function BrothelApp({ onBack }: { onBack?: () => void }) {
  const { setGold } = useGame();
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [toast, setToast] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  // The talk: which lady, and which of her two lines you're on.
  const [talk, setTalk] = useState<{ key: string; i: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [scene, setScene] = useState<{ name: string; text: string } | null>(null);
  const [info, setInfo] = useState(false);
  const [, setTick] = useState(0);
  const fetchedAt = useRef(Date.now());
  const panRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const centred = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/brothel", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) {
        setToast(body.error || "Unavailable right now.");
        return;
      }
      fetchedAt.current = Date.now();
      setData(body as Data);
      if (typeof body.gold === "number") setGold(body.gold);
    } catch {
      setToast("Unable to connect. Please try again.");
    }
  }, [setGold]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // The cut scene closes by itself after a few seconds.
  useEffect(() => {
    if (!scene) return;
    const t = window.setTimeout(() => setScene(null), 7000);
    return () => window.clearTimeout(t);
  }, [scene]);

  // Start by looking at the middle of the room.
  const ready = !!data;
  useEffect(() => {
    if (!ready || centred.current) return;
    const centre = () => {
      const el = panRef.current;
      if (el && el.scrollWidth > el.clientWidth) {
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
        centred.current = true;
      }
    };
    centre();
    const t = window.setTimeout(centre, 80);
    return () => window.clearTimeout(t);
  }, [ready, h]);

  const left = (g: Girl) => g.readyInMs - (Date.now() - fetchedAt.current);

  // Tapping a lady brings her into the middle of the screen and opens her bubble.
  function pick(key: string) {
    if (busy) return;
    if (sel === key) {
      setSel(null);
      return;
    }
    setSel(key);
    const pan = panRef.current;
    const room = roomRef.current;
    const spot = SPOTS[key];
    if (pan && room && spot) {
      pan.scrollTo({ left: (spot.x / 100) * room.clientWidth - pan.clientWidth / 2, behavior: "smooth" });
    }
  }

  async function book(key: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/brothel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key })
      });
      const body = await res.json();
      setTalk(null);
      if (res.ok) {
        const who = data?.hostesses.find((g) => g.key === key)?.name ?? "";
        setScene({ name: who, text: body.message || "" });
        fetchedAt.current = Date.now();
        setData({ gold: body.gold, energyFull: body.energyFull, halfMs: body.halfMs, gymMs: body.gymMs, jailMs: body.jailMs, hostesses: body.hostesses });
        if (typeof body.gold === "number") setGold(body.gold);
      } else {
        setToast(body.error || "That could not be completed.");
        load();
      }
    } catch {
      setTalk(null);
      setToast("Unable to connect. Please try again.");
    }
    setBusy(false);
  }

  // Purchase: look again first, and only start the talk if she can actually be booked. Nobody sits through her lines and is
  // then turned away. (The server checks again when the gold is taken.)
  async function start(g: Girl) {
    if (busy) return;
    setBusy(true);
    let d: Data | null = data;
    try {
      const res = await fetch("/api/brothel", { cache: "no-store" });
      const b = await res.json();
      if (res.ok) {
        fetchedAt.current = Date.now();
        setData(b as Data);
        if (typeof b.gold === "number") setGold(b.gold);
        d = b as Data;
      }
    } catch {
      // keep what we had; the server still checks at the end
    }
    setBusy(false);
    const fresh = d?.hostesses.find((x) => x.key === g.key) ?? g;
    if (fresh.readyInMs > 0) setToast(`${g.name} is resting. Come back later.`);
    else if (d && d.gold < fresh.gold) setToast("You don't have enough gold.");
    else if (g.key === "violet" && d?.energyFull) setToast("Your energy is already full.");
    else {
      setSel(null);
      setTalk({ key: g.key, i: 0 });
    }
  }

  // Each tap on the dialogue moves on a line. After her last line the gold is taken and the cut scene starts.
  function advance() {
    if (!talk || busy) return;
    if (talk.i < 1) setTalk({ key: talk.key, i: talk.i + 1 });
    else book(talk.key);
  }

  const halfLeft = (data?.halfMs ?? 0) - (Date.now() - fetchedAt.current);
  const gymLeft = (data?.gymMs ?? 0) - (Date.now() - fetchedAt.current);
  const jailLeft = (data?.jailMs ?? 0) - (Date.now() - fetchedAt.current);
  const perks = (halfLeft > 0 ? 1 : 0) + (gymLeft > 0 ? 1 : 0) + (jailLeft > 0 ? 1 : 0);

  const head = (
    <div className="bra-hd">
      {onBack && (
        <button type="button" className="b" onClick={onBack}>
          ‹ Home
        </button>
      )}
      <span className="t">Brothel</span>
      <button type="button" className="c" aria-label="About the parlour" onClick={() => setInfo(true)}>
        i
      </button>
    </div>
  );

  if (!data) {
    return (
      <div ref={ref} className="bra" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {head}
        <div style={{ padding: 26, textAlign: "center", fontSize: 13, color: "#9a917b" }}>{toast || "Knocking at Madame Rose's door…"}</div>
      </div>
    );
  }

  const girl = sel ? data.hostesses.find((g) => g.key === sel) : undefined;
  const talker = talk ? data.hostesses.find((g) => g.key === talk.key) : undefined;
    return (
    <div ref={ref} className="bra" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      {head}

      <div className="bra-scene">
        <div className="bra-pan" ref={panRef}>
          <div
            className="bra-room"
            ref={roomRef}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSel(null);
            }}
          >
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
              <GameImage slot="brothel/room" width="100%" height="100%" bare />
            </div>
            {data.hostesses.map((g) => {
              const spot = SPOTS[g.key] ?? { x: 50, y: 50 };
              const resting = left(g) > 0;
              return (
                <div key={g.key}>
                  <button
                    type="button"
                    className="bra-tap"
                    aria-label={g.name}
                    style={{ left: `${spot.x}%`, top: `${spot.y - 9}%`, width: "22%", height: "62%" }}
                    onClick={() => pick(g.key)}
                  />
                  {sel !== g.key && (
                    <div className={`bra-tag${resting ? " rest" : ""}`} style={{ left: `${spot.x}%`, top: "20%" }}>
                      <b>{g.name}</b>
                      <span>
                        {resting ? (
                          `Rests ${mmss(left(g))}`
                        ) : (
                          <>
                            <GoldIcon size={11} />
                            {g.gold}
                          </>
                        )}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
            {girl && (
              <div className="bra-bub" style={{ left: `${(SPOTS[girl.key] ?? { x: 50 }).x}%`, top: "8%" }} onClick={(e) => e.stopPropagation()}>
                <h4>{girl.name}</h4>
                <small>{girl.title}</small>
                <div className="pk">{girl.perk}</div>
                {left(girl) > 0 ? (
                  <button type="button" className="bra-buy" disabled>
                    Resting · back in {mmss(left(girl))}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="bra-buy"
                    disabled={busy}
                    onClick={() => start(girl)}
                  >
                    Purchase · {girl.gold}
                    <GoldIcon size={13} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="bra-arrow l" aria-hidden="true">
          ‹
        </div>
        <div className="bra-arrow r" aria-hidden="true">
          ›
        </div>
        {perks > 0 && (
          <div className="bra-chips">
            {halfLeft > 0 && (
              <span className="bra-chip">
                Crime &amp; theft waits halved <b>{mmss(halfLeft)}</b>
              </span>
            )}
            {gymLeft > 0 && (
              <span className="bra-chip">
                Gym energy halved <b>{mmss(gymLeft)}</b>
              </span>
            )}
            {jailLeft > 0 && (
              <span className="bra-chip">
                Jail time halved <b>{mmss(jailLeft)}</b>
              </span>
            )}
          </div>
        )}
        {!talk && <div className="bra-low">Drag to look around · tap a lady</div>}

        {talk && talker && (
          <div className="bra-talk" onClick={advance}>
            <div className="bra-dlg" key={`${talk.key}${talk.i}`}>
              <div className="nm">{talker.name}</div>
              <p>&ldquo;{talk.i === 0 ? talker.line : TALK[talk.key] ?? ""}&rdquo;</p>
              <div className="nx">{busy ? "…" : "Tap to continue ▸"}</div>
            </div>
          </div>
        )}
      </div>

      <div className="bra-st">
        <div>
          <small>Your gold</small>
          <span style={{ color: "#ffe08a" }}>
            <GoldIcon size={14} />
            {data.gold.toLocaleString("en-GB")}
          </span>
        </div>
        <div>
          <small>Active perks</small>
          <span style={{ color: perks ? "#7fe08f" : "#8f8873" }}>{perks ? `${perks} running` : "None"}</span>
        </div>
      </div>

      {info && (
        <>
          <div className="bra-dim" onClick={() => setInfo(false)} />
          <div className="bra-sheet" role="dialog" aria-label="About the parlour">
            <div className="bra-grab" />
            <div style={{ fontSize: 18, color: "#f3e6bd", marginBottom: 8, letterSpacing: 2 }}>Madame Rose&apos;s parlour</div>
            <div className="bra-body">
              <p>Everything here is paid in gold. You&apos;re only charged when the talking is done.</p>
              {data.hostesses.map((g) => (
                <p key={g.key}>
                  <b>{g.name}.</b> {g.perk}. She needs {rest(g.cooldownMin)} before you can book her again.
                </p>
              ))}
              <p>Violet&apos;s price goes up as you rank up, because your energy tank gets bigger.</p>
            </div>
            <button type="button" className="bra-go" style={{ marginTop: 8 }} onClick={() => setInfo(false)}>
              Close
            </button>
          </div>
        </>
      )}

      {toast && <div className="bra-toast">{toast}</div>}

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
          {HEARTS.map((hh, i) => (
            <span
              key={i}
              style={{
                position: "absolute",
                left: `${hh.left}%`,
                top: `${hh.top}%`,
                fontSize: hh.size,
                color: hh.colour,
                opacity: 0,
                animation: `bheart ${hh.dur}s ease-out ${hh.delay}s infinite`,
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
