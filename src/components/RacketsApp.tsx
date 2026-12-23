"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GameImage } from "@/components/GameImage";
import { useAppFit } from "@/lib/useAppFit";

// App only. Rackets: the money waiting and your influence in a banner, Active / Available tabs, a card for each racket,
// and Collect all pinned at the bottom. The list scrolls inside the screen. The logic is the same as the website page.

type Racket = { key: string; name: string; note: string; rate: number; influence: number; locked: boolean; unlockRank: string };
type Active = { id: string; key: string; name: string; rate: number; influence: number; city: string; profit: number; full: boolean; nextInMs: number };
type Data = {
  money: number;
  city: string;
  capacity: number;
  used: number;
  rackets: Racket[];
  active: Active[];
  cityProfit: number;
  totalProfit: number;
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const clock = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

const CSS = `
.rk{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.rk button{font-family:inherit;-webkit-tap-highlight-color:transparent}
.rk-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.rk-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.rk-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.rk-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.rk-hero{position:relative;flex:0 0 auto;height:104px;border-radius:16px;overflow:hidden;border:1px solid #2c2a1d;background:#0b100d url(/images/banners/rackets.webp) center/cover}
.rk-hero:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(6,9,7,.88),rgba(6,9,7,.35) 70%,rgba(6,9,7,.1)),linear-gradient(0deg,rgba(6,9,7,.7),transparent 60%)}
.rk-in{position:absolute;inset:0;padding:11px 14px;display:flex;flex-direction:column;justify-content:space-between}
.rk-in small{font:700 9px Arial;letter-spacing:2px;color:#e4c04d;text-transform:uppercase}
.rk-big{font-size:30px;color:#f7efdb;text-shadow:0 2px 6px #000;line-height:1}
.rk-big span{font-size:12px;color:#c9bfa6;margin-left:6px}
.rk-pips{display:flex;gap:3px;align-items:center}
.rk-pips i{flex:0 1 15px;height:20px;border-radius:4px;display:grid;place-items:center;font-size:10px;font-style:normal;background:linear-gradient(180deg,#5b8fd6,#2d5a9e);color:#fff;box-shadow:0 0 6px rgba(127,178,255,.55)}
.rk-pips i.u{background:#12191a;color:#3b4a56;box-shadow:none;border:1px solid #26333c}
.rk-pips em{margin-left:6px;font:11px Arial;color:#9cc3ff;font-style:normal;white-space:nowrap}
.rk-seg{display:flex;gap:6px;flex:0 0 auto}
.rk-seg button{flex:1;padding:7px 0;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:13px;cursor:pointer}
.rk-seg button.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.rk-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:8px}
.rk-c{display:flex;gap:11px;align-items:stretch;padding:12px 10px;min-height:92px;border-radius:16px;border:1px solid #2c2a1d;background:linear-gradient(180deg,#16231c,#0d1511);flex:0 0 auto}
.rk-pic{width:66px;flex:0 0 auto;align-self:flex-start;border-radius:13px;overflow:hidden;border:1.5px solid #b0904a;box-shadow:inset 0 0 12px rgba(0,0,0,.5)}
.rk-m{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}
.rk-n{font-size:15.5px;color:#f7efdb}
.rk-s{font-size:11.5px;color:#b7ad93;margin-top:1px}
.rk-pr{height:6px;border-radius:3px;background:#070b09;border:1px solid #2a342d;margin-top:7px;overflow:hidden}
.rk-pr i{display:block;height:100%;background:linear-gradient(90deg,#3d6fb8,#7fb2ff);transition:width 1s linear}
.rk-pr.f i{background:linear-gradient(90deg,#b0742e,#f3c05a)}
.rk-nx{font-size:10.5px;color:#9cc3ff;margin-top:3px}
.rk-nx.f{color:#f3c05a}
.rk-r{width:98px;flex:0 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;border-left:1px solid #26332b;padding-left:8px}
.rk-v{font-size:17px;color:#f6e3a1;white-space:nowrap}
.rk-l{font:8.5px Arial;letter-spacing:1.3px;color:#b8944a;text-transform:uppercase;margin-bottom:5px}
.rk-btn{display:inline-block;padding:7px 18px;border-radius:99px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a,#8a6e30);color:#1a1405;font:700 12px Georgia,serif;letter-spacing:1px;box-shadow:0 2px 0 #3d2f10;cursor:pointer;white-space:nowrap}
.rk-btn:active:not(:disabled){transform:translateY(2px);box-shadow:none}
.rk-btn:disabled{background:#1a221e;border-color:#3d4a41;color:#6f6a5c;box-shadow:none;font-weight:400;cursor:default}
.rk-sh{margin-top:5px;padding:0;background:none;border:0;font-size:10px;color:#7d7663;text-decoration:underline;cursor:pointer}
.rk-be{font-size:9px;color:#7d7663;margin-top:3px;text-align:center}
.rk-info{font-size:10.5px;color:#7d7663;text-align:center;line-height:1.35;padding:2px 6px 6px}
.rk-av{display:flex;gap:11px;padding:10px;border-radius:16px;border:1px solid #2c2a1d;background:linear-gradient(180deg,#16231c,#0d1511);flex:0 0 auto}
.rk-av .rk-nt{font-size:11.5px;color:#b7ad93;font-style:italic;line-height:1.3;margin-top:2px}
.rk-row{display:flex;align-items:center;justify-content:space-between;margin-top:7px}
.rk-rt{font-size:15px;color:#f6e3a1}
.rk-rt small{font-size:11px;color:#9c927a}
.rk-bolt{font:700 11px Arial;color:#7fb2ff;background:rgba(61,111,184,.18);border:1px solid #2d5a9e;border-radius:99px;padding:2px 8px;white-space:nowrap}
.rk-lk .rk-pic{filter:grayscale(.8) brightness(.6)}
.rk-lk .rk-n{color:#9a917b}
.rk-lock{margin-top:6px;padding:5px 8px;border-radius:8px;background:#0a0f0c;border:1px dashed #3d4a41;font-size:11.5px;color:#b7ad93;text-align:center}
.rk-foot{flex:0 0 auto;padding:8px 2px 10px;text-align:center}
.rk-ft{font-size:11.5px;color:#9c927a;margin-bottom:7px}
.rk-ft b{color:#f6e3a1;font-weight:400}
.rk-go{display:block;width:100%;padding:12px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 14px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.rk-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.rk-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.rk-empty{padding:24px 14px;text-align:center;font-size:13px;color:#9a917b;line-height:1.45}
.rk-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;

export default function RacketsApp({ onCash, onBack }: { onCash?: (money: number) => void; onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"active" | "available">("active");
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const fetchedAt = useRef(Date.now());
  const reloadedAt = useRef(0);

  const say = useCallback((t: string, good: boolean) => {
    if (!t) return;
    setToast({ t, good });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/rackets", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        say(String(d.error ?? "Could not load your rackets."), false);
        return;
      }
      fetchedAt.current = Date.now();
      reloadedAt.current = Date.now();
      setData(d);
    } catch {
      say("Unable to connect. Please try again.", false);
    }
  }, [say]);

  useEffect(() => {
    load();
    const poll = window.setInterval(load, 60000);
    const tick = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [load]);

  async function act(body: Record<string, string>) {
    setBusy(true);
    try {
      const res = await fetch("/api/rackets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        say(String(d.error ?? "That could not be completed."), false);
        load();
      } else {
        fetchedAt.current = Date.now();
        setData(d);
        say(String(d.message ?? ""), true);
        if (typeof d.money === "number") onCash?.(d.money);
        if (body.action === "start") setTab("active");
      }
    } catch {
      say("Unable to connect. Please try again.", false);
    }
    setBusy(false);
  }
    // When a racket's countdown reaches zero, fetch the new takings.
  const left = (a: Active) => a.nextInMs - (Date.now() - fetchedAt.current);
  if (data && data.active.some((a) => !a.full && left(a) <= 0) && Date.now() - reloadedAt.current > 4000) {
    reloadedAt.current = Date.now();
    window.setTimeout(load, 0);
  }

  const free = data ? data.capacity - data.used : 0;
  const cap = data?.capacity ?? 0;

  return (
    <div ref={ref} className="rk" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      <div className="rk-hd">
        {onBack && (
          <button type="button" className="b" onClick={onBack}>
            ‹ Home
          </button>
        )}
        <span className="t">Rackets</span>
      </div>

      <div className="rk-hero">
        <div className="rk-in">
          <div>
            <small>Criminal influence</small>
          </div>
          <div className="rk-big">
            {data ? gbp(data.cityProfit) : "–"}
            <span>{data ? `waiting in ${data.city}` : ""}</span>
          </div>
          <div className="rk-pips">
            {Array.from({ length: cap }).map((_, i) => (
              <i key={i} className={i < free ? "" : "u"}>
                ⚡
              </i>
            ))}
            <em>{data ? `${free} of ${cap} free` : ""}</em>
          </div>
        </div>
      </div>

      <div className="rk-seg">
        <button type="button" className={tab === "active" ? "on" : ""} onClick={() => setTab("active")}>
          Active{data ? ` · ${data.active.length}` : ""}
        </button>
        <button type="button" className={tab === "available" ? "on" : ""} onClick={() => setTab("available")}>
          Available
        </button>
      </div>

      <div className="rk-list">
        {!data && <div className="rk-empty">Loading…</div>}

        {data && tab === "active" && (
          <>
            {data.active.length === 0 && <div className="rk-empty">You aren&apos;t running any rackets. Start one from the Available tab.</div>}
            {data.active.map((a) => {
              const l = left(a);
              const pct = a.full ? 100 : Math.max(0, Math.min(100, (1 - l / 3600000) * 100));
              const here = a.city === data.city;
              const can = !busy && a.profit > 0 && here;
              return (
                <div key={a.id} className="rk-c">
                  <div className="rk-pic">
                    <GameImage slot={`rackets/${a.key}`} width="100%" ratio={1} bare />
                  </div>
                  <div className="rk-m">
                    <div className="rk-n">{a.name}</div>
                    <div className="rk-s">
                      {gbp(a.rate)} an hour · {a.city}
                    </div>
                    <div className={`rk-pr${a.full ? " f" : ""}`}>
                      <i style={{ width: `${pct}%` }} />
                    </div>
                    <div className={`rk-nx${a.full ? " f" : ""}`}>{a.full ? "Full. Collect to start it again" : `Next ${gbp(a.rate)} in ${clock(l)}`}</div>
                  </div>
                  <div className="rk-r">
                    <div className="rk-v">{gbp(a.profit)}</div>
                    <div className="rk-l">{a.full ? "Full" : "Uncollected"}</div>
                    <button type="button" className="rk-btn" disabled={!can} onClick={() => act({ action: "collect", id: a.id })}>
                      Collect
                    </button>
                    {!here && <div className="rk-be">Be in {a.city}</div>}
                    <button type="button" className="rk-sh" disabled={busy} onClick={() => act({ action: "stop", id: a.id })}>
                      Shut down
                    </button>
                  </div>
                </div>
              );
            })}
            {data.active.length > 0 && <div className="rk-info">Takings build every full hour, up to 72 hours&apos; worth, and are collected in the city where the racket runs.</div>}
          </>
        )}

        {data && tab === "available" && (
          <>
            {data.rackets.map((r) =>
              r.locked ? (
                <div key={r.key} className="rk-av rk-lk">
                  <div className="rk-pic">
                    <GameImage slot={`rackets/${r.key}`} width="100%" ratio={1} bare />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="rk-n">{r.name}</div>
                    <div className="rk-lock">🔒 Unlocks at {r.unlockRank}</div>
                  </div>
                </div>
              ) : (
                <div key={r.key} className="rk-av">
                  <div className="rk-pic">
                    <GameImage slot={`rackets/${r.key}`} width="100%" ratio={1} bare />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <span className="rk-n">{r.name}</span>
                      <span className="rk-bolt">⚡ {r.influence}</span>
                    </div>
                    <div className="rk-nt">{r.note}</div>
                    <div className="rk-row">
                      <span className="rk-rt">
                        {gbp(r.rate)} <small>an hour</small>
                      </span>
                      <button type="button" className="rk-btn" disabled={busy || free < r.influence} onClick={() => act({ action: "start", key: r.key })}>
                        {free < r.influence ? "No influence" : "Start"}
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}
            <div className="rk-info">You start with 2 influence and gain more with every rank, up to 20. Better rackets cost more, so choose.</div>
          </>
        )}
      </div>

      {data && tab === "active" && data.active.length > 0 && (
        <div className="rk-foot">
          <div className="rk-ft">
            Nationwide <b>{gbp(data.totalProfit)}</b>
          </div>
          <button type="button" className="rk-go" disabled={busy || data.cityProfit <= 0} onClick={() => act({ action: "collectAll" })}>
            Collect all in {data.city}
          </button>
        </div>
      )}

      {toast && (
        <div className="rk-toast" style={{ background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.t}
        </div>
      )}
    </div>
  );
}
