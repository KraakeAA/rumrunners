"use client";

import { useCallback, useEffect, useState } from "react";
import { useAppFit } from "@/lib/useAppFit";

// App only. Smuggling as an app screen: your city and cases at the top, the market as a list of rows, and a bottom
// sheet to buy, sell or dump. Same server logic as the website page (/api/game/smuggling).

type Row = {
  key: string;
  name: string;
  price: number;
  sold: boolean;
  held: number;
  sellable: number;
  stock: number;
  nextInSec: number;
};
type SpikeInfo = { city: string; key: string; name: string; endsAt: number };
type Data = {
  city: string;
  money: number;
  jailed: boolean;
  capacity: number;
  used: number;
  market: Row[];
  spike: SpikeInfo | null;
  haggle?: { level: number; max: number; waitLeft: number; chance: number };
};
type Sheet = { k: "info" } | { k: "trade"; key: string } | null;

const INFO = [
  "Buy cases of cigarettes and cigars in one city and sell them in another. Prices differ in every city, and not every city deals in every smoke.",
  "Cases can't be sold in the city where you bought them.",
  "You carry them on yourself, so they only travel by train. They can't go in a car.",
  "Negotiate prices: pick Higher (when selling) or Lower (when buying) and press Commit. A win moves the prices here your way by 4%, up to two steps. You can try again after a wait.",
  "Dumped cases are lost for good. You get no money."
];

const PIC_TYPES = ["webp", "jpg", "png"];
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const whole = (v: string | undefined) => {
  const n = parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const CSS = `
.sm{position:relative;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.sm button,.sm input{font-family:inherit;-webkit-tap-highlight-color:transparent}
.sm-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.sm-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.sm-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.sm-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.sm-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
.sm-st{display:grid;grid-template-columns:1fr 1fr;border:1px solid #2c2a1d;border-radius:13px;background:#0e1713;flex:0 0 auto}
.sm-st div{text-align:center;padding:4px 0;border-right:1px solid #2c2a1d}
.sm-st div:last-child{border:0}
.sm-st small{display:block;font-size:11px;color:#8f8873}
.sm-st span{font-size:14px}
.sm-spk{flex:0 0 auto;padding:4px 10px;border-radius:10px;font-size:12px;text-align:center;color:#1a1208;background:#ff8a5c;font-weight:700}
.sm-hag{flex:0 0 auto;display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:12px;border:1px solid #2c2a1d;background:#0e1713;font-size:12px;color:#c9bfa6}
.sm-hag em{flex:1;font-style:normal}
.sm-hag .w{padding:4px 10px;border-radius:99px;border:1px solid #3a372f;background:#101310;color:#8f8873;font-size:12px;cursor:pointer}
.sm-hag .w.on{color:#f3e6bd;border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409)}
.sm-hag .g{padding:4px 12px;border-radius:99px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d6b46a,#a8822f);color:#1a1208;font-weight:700;font-size:12px;cursor:pointer}
.sm-hag .g:disabled{opacity:.55}
.sm-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:7px}
.sm-row{display:flex;align-items:center;gap:9px;width:100%;padding:7px;border-radius:13px;border:1px solid #2c2a1d;background:#0e1713;color:inherit;text-align:left;flex:0 0 auto;cursor:pointer}
.sm-row.hot{border:1.5px solid #a08340}
.sm-row.off{opacity:.4;filter:grayscale(1);cursor:default}
.sm-pic{position:relative;width:46px;height:46px;border-radius:9px;border:1px solid #8f6f2f;overflow:hidden;background:#0a140d;flex:0 0 auto}
.sm-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sm-mid{flex:1;min-width:0}
.sm-mid b{display:block;font-weight:400;font-size:14px;color:#f7efdb;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-mid i{display:block;font-style:normal;font-size:11px;color:#a8935a}
.sm-pr{font-size:15px;color:#ffe08a;text-align:right;flex:0 0 auto}
.sm-pr small{display:block;font-size:10px;color:#8f8873}
.sm-go{display:block;width:100%;flex:0 0 auto;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:3px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer}
.sm-go:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #3d2f10}
.sm-go:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08;cursor:default}
.sm-go.green{border-color:#9fe0b0;background:linear-gradient(180deg,#3aa36b,#1f6b44);color:#fff;box-shadow:0 4px 0 #0f3a25}
.sm-go.green:disabled{background:linear-gradient(180deg,#2a281c,#1a1810);border-color:#4d4426;color:#8f8873;box-shadow:0 4px 0 #0c0b08}
.sm-hint{flex:0 0 auto;font-size:11px;color:#8f8873;text-align:center;line-height:1.35}
.sm-dim{position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.62)}
.sm-sheet{position:absolute;left:0;right:0;bottom:0;max-height:88%;z-index:6;display:flex;flex-direction:column;gap:9px;border-top:1.5px solid #a08340;border-radius:26px 26px 0 0;background:linear-gradient(180deg,#1a261f,#0c120e);padding:10px 16px 14px;box-shadow:0 -10px 30px rgba(0,0,0,.6)}
.sm-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 2px;flex:0 0 auto}
.sm-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.sm-body p{margin:0 0 9px;font-size:13px;line-height:1.5;color:#d4cab2}
.sm-lab{font-size:11px;letter-spacing:3px;color:#8f8873;text-align:center;text-transform:uppercase}
.sm-chips{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.sm-chips button{padding:7px 0;border-radius:10px;border:1px solid #3a372f;background:#101310;font-size:13px;color:#c9bfa6;cursor:pointer}
.sm-chips button.on{border:1.5px solid #b0904a;background:linear-gradient(180deg,#2b2614,#171409);color:#f3e6bd}
.sm-qty{width:100%;box-sizing:border-box;text-align:center;font-size:28px;color:#ffe08a;background:#0a110d;border:1px solid #6b5a36;border-radius:12px;padding:6px 0}
.sm-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.sm-two .sm-go{padding:12px 0;font-size:14px}
.sm-link{background:none;border:0;padding:2px;font-size:12px;color:#e08f7f;cursor:pointer;text-align:center}
.sm-toast{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);z-index:40;max-width:86%;padding:8px 16px;border-radius:14px;text-align:center;font:13px/1.35 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;

function SmokePic({ k }: { k: string }) {
  const [n, setN] = useState(0);
  const files = PIC_TYPES.map((e) => `${k}.${e}`);
  return (
    <div className="sm-pic">
      {n < files.length && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/images/${files[n]}`} alt="" draggable={false} onError={() => setN((x) => x + 1)} />
      )}
    </div>
  );
}

export default function SmugglingApp({ onCash, onBack }: { onCash: (money: number) => void; onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Data | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [qty, setQty] = useState("");
  const [dumping, setDumping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: string; good: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [way, setWay] = useState<"up" | "down">("down");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/game/smuggling", { cache: "no-store" });
      if (!r.ok) return;
      const d: Data = await r.json();
      setData(d);
      setFetchedAt(Date.now());
      onCash(d.money);
    } catch {
      /* keep what is on screen */
    }
  }, [onCash]);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 20000);
    const c = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(c);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  async function post(body: Record<string, string>) {
    setBusy(true);
    setToast(null);
    try {
      const r = await fetch("/api/game/smuggling", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      const good = body.action === "haggle" ? r.ok && !!j.won : r.ok;
      setToast({ t: String(r.ok ? j.message ?? "Done." : j.error ?? "That did not work."), good });
      await load();
      return r.ok;
    } catch {
      setToast({ t: "Could not reach the server.", good: false });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function open(key: string) {
    setQty("");
    setDumping(false);
    setSheet({ k: "trade", key });
  }

  async function trade(action: "buy" | "sell" | "drop", key: string) {
    const n = whole(qty);
    if (n < 1) {
      setToast({ t: "Enter how many cases first.", good: false });
      return;
    }
    const ok = await post({ action, smoke: key, qty: String(n) });
    if (ok) {
      setQty("");
      setDumping(false);
    }
  }
    const head = (
    <div className="sm-hd">
      {onBack && <button type="button" className="b" onClick={onBack}>‹ Home</button>}
      <span className="t">Smuggling</span>
      <button type="button" className="c" aria-label="How smuggling works" onClick={() => setSheet({ k: "info" })}>i</button>
    </div>
  );

  if (!data) {
    return (
      <div ref={ref} className="sm" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {head}
        <div style={{ padding: 26, textAlign: "center", fontSize: 13, color: "#9a917b" }}>Loading…</div>
      </div>
    );
  }

  const sellAllCases = data.market.reduce((n, m) => n + (m.sold ? m.sellable : 0), 0);
  const sellAllValue = data.market.reduce((n, m) => n + (m.sold ? m.sellable * m.price : 0), 0);
  const picked = sheet && sheet.k === "trade" ? data.market.find((m) => m.key === sheet.key) : undefined;
  const room = Math.max(0, data.capacity - data.used);
  const haggleWait = data.haggle ? Math.max(0, data.haggle.waitLeft - Math.floor((now - fetchedAt) / 1000)) : 0;

  const tradeSheet = () => {
    if (!picked) return null;
    const n = whole(qty);
    const maxBuy = Math.max(0, Math.min(picked.stock, room, picked.price > 0 ? Math.floor(data.money / picked.price) : 0));
    const cost = n * picked.price;
    const tooMuchRoom = n > room;
    const tooMuchStock = n > picked.stock;
    const cantAfford = cost > data.money;
    return (
      <>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div className="sm-pic" style={{ width: 64, height: 64, borderRadius: 11 }}><SmokePicInner k={picked.key} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 19, color: "#f7efdb" }}>{picked.name}</div>
            <div style={{ fontSize: 12, color: "#a8935a" }}>Shelf {picked.stock} · Carrying {picked.held}</div>
          </div>
          <div className="sm-pr" style={{ fontSize: 20 }}>{gbp(picked.price)}<small>per case</small></div>
        </div>

        <div className="sm-lab">How many cases</div>
        <div className="sm-chips">
          {[1, 10, 25, 100].map((c) => (
            <button key={c} type="button" className={n === c ? "on" : ""} onClick={() => setQty(String(c))}>{c}</button>
          ))}
        </div>
        <input className="sm-qty" aria-label={`Cases of ${picked.name}`} inputMode="numeric" placeholder="0" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, "").slice(0, 5))} />
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button type="button" style={{ padding: "6px 14px", borderRadius: 10, border: "1px solid #3a372f", background: "#101310", color: "#c9bfa6", fontSize: 12, cursor: "pointer" }} onClick={() => setQty(String(maxBuy))}>
            Max buy ({maxBuy})
          </button>
          <button type="button" style={{ padding: "6px 14px", borderRadius: 10, border: "1px solid #3a372f", background: "#101310", color: "#c9bfa6", fontSize: 12, cursor: "pointer" }} onClick={() => setQty(String(picked.sellable))}>
            Sell all ({picked.sellable})
          </button>
        </div>
        <div className="sm-hint" style={{ color: n > 0 && (tooMuchRoom || tooMuchStock || cantAfford) ? "#e08f7f" : undefined }}>
          {n > 0 && cantAfford
            ? `You need ${gbp(cost)} on you.`
            : n > 0 && tooMuchStock
              ? `Only ${picked.stock} on the shelf.`
              : n > 0 && tooMuchRoom
                ? `You only have room for ${room} more.`
                : `${n > 0 ? `${gbp(cost)} · ` : ""}room for ${room} more · ${picked.sellable} can be sold here`}
        </div>

        {dumping ? (
          <>
            <div className="sm-hint" style={{ color: "#f0c2b8" }}>Dump {n > 0 ? n : "these"} cases of {picked.name}? They are lost for good and you get no money.</div>
            <div className="sm-two">
              <button type="button" className="sm-go" style={{ background: "linear-gradient(180deg,#a0443c,#5a2420)", borderColor: "#e08f7f", color: "#fff", boxShadow: "0 4px 0 #2a0f0c" }} disabled={busy || n < 1} onClick={() => trade("drop", picked.key)}>Dump</button>
              <button type="button" className="sm-go" disabled={busy} onClick={() => setDumping(false)}>Keep</button>
            </div>
          </>
        ) : (
          <>
            <div className="sm-two">
              <button type="button" className="sm-go green" disabled={busy || data.jailed || n < 1 || tooMuchRoom || tooMuchStock || cantAfford} onClick={() => trade("buy", picked.key)}>Buy</button>
              <button type="button" className="sm-go" disabled={busy || data.jailed || n < 1 || n > picked.sellable} onClick={() => trade("sell", picked.key)}>Sell</button>
            </div>
            {picked.held > 0 && <button type="button" className="sm-link" disabled={busy} onClick={() => setDumping(true)}>Dump cases</button>}
          </>
        )}
      </>
    );
  };

  return (
    <div ref={ref} className="sm" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      {head}
      <div className="sm-st">
        <div><small>City</small><span>{data.city}</span></div>
        <div><small>Carrying</small><span>{data.used} / {data.capacity}</span></div>
      </div>
      {data.spike && data.spike.endsAt > now && (
        <div className="sm-spk">{data.spike.name} is spiking in {data.spike.city}! {Math.max(1, Math.ceil((data.spike.endsAt - now) / 60000))} min left</div>
      )}
      {data.haggle && !data.jailed && (
        <div className="sm-hag">
          <em>Negotiate prices{haggleWait > 0 ? ` · ${Math.floor(haggleWait / 60)}:${String(haggleWait % 60).padStart(2, "0")}` : ""}</em>
          <button type="button" className={`w${way === "up" ? " on" : ""}`} onClick={() => setWay("up")}>Higher</button>
          <button type="button" className={`w${way === "down" ? " on" : ""}`} onClick={() => setWay("down")}>Lower</button>
          <button type="button" className="g" disabled={busy} onClick={() => post({ action: "haggle", way })}>Commit</button>
        </div>
      )}

      <div className="sm-list">
        {data.market.map((m) => {
          const left = m.nextInSec > 0 ? Math.max(0, m.nextInSec - Math.floor((now - fetchedAt) / 1000)) : 0;
          return (
            <button key={m.key} type="button" className={`sm-row${m.sold ? (m.held > 0 ? " hot" : "") : " off"}`} disabled={!m.sold || data.jailed} onClick={() => open(m.key)}>
              <SmokePic k={m.key} />
              <div className="sm-mid">
                <b>{m.name}</b>
                {m.sold ? (
                  <>
                    <i>Shelf {m.stock}{left > 0 ? ` · +1 in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : ""}</i>
                    <i style={{ color: "#b7ad93" }}>Carrying {m.held}</i>
                  </>
                ) : (
                  <i>Not sold here</i>
                )}
              </div>
              {m.sold && <div className="sm-pr">{gbp(m.price)}<small>per case</small></div>}
            </button>
          );
        })}
      </div>

      {!data.jailed && sellAllCases > 0 && (
        <button type="button" className="sm-go" disabled={busy} onClick={() => post({ action: "sellall" })}>Sell all · {gbp(sellAllValue)}</button>
      )}
      <div className="sm-hint">
        {data.jailed
          ? "You can't trade from a cell."
          : sellAllCases > 0
            ? `${sellAllCases} cases can be sold here. Cases can't be sold in the city where you bought them.`
            : "Cases can't be sold in the city where you bought them. Tap a smoke to trade."}
      </div>

      {sheet && (
        <>
          <div className="sm-dim" onClick={() => setSheet(null)} />
          <div className="sm-sheet" role="dialog" aria-label="Smuggling">
            <div className="sm-grab" />
            {sheet.k === "info" && (
              <>
                <div style={{ fontSize: 18, color: "#f3e6bd", letterSpacing: 2 }}>How smuggling works</div>
                <div className="sm-body">{INFO.map((t, i) => <p key={i}>{t}</p>)}</div>
                <button type="button" className="sm-go" onClick={() => setSheet(null)}>Close</button>
              </>
            )}
            {sheet.k === "trade" && tradeSheet()}
          </div>
        </>
      )}

      {toast && (
        <div className="sm-toast" style={{ background: toast.good ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${toast.good ? "#6fcf6f" : "#e25a48"}` }}>
          {toast.t}
        </div>
      )}
    </div>
  );
}

// The same picture as SmokePic, without its own frame, for the bigger one inside the trade sheet.
function SmokePicInner({ k }: { k: string }) {
  const [n, setN] = useState(0);
  const files = PIC_TYPES.map((e) => `${k}.${e}`);
  if (n >= files.length) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/images/${files[n]}`} alt="" draggable={false} onError={() => setN((x) => x + 1)} />;
}
