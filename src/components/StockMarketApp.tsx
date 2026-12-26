"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { commas } from "@/lib/commas";
import { impactAt, tradeValue } from "@/lib/stock-math";
import { useAppFit } from "@/lib/useAppFit";

// App only. The Stock Market as an app screen. A portfolio card on top, a Stocks / News switch, each stock as its own
// card, and a trade sheet that slides up when you tap one. Same /api/stocks as the website page. Your cash is not shown.

type Mark = { i: number; up: boolean };
type Stock = {
  symbol: string;
  name: string;
  blurb: string;
  price: number;
  fair: number;
  pressure: number;
  demand: number;
  change: number;
  high: number;
  low: number;
  history: number[];
  marks: Mark[];
  shares: number;
  spent: number;
};
type News = {
  at: number;
  kind: "rumour" | "news" | "denied" | "crash" | "boom" | "trouble" | "bust" | "ipo";
  symbol: string;
  name: string;
  text: string;
  up: boolean;
  settlesAt?: number;
};
type Market = {
  money: number;
  cap: number | null;
  fee: number;
  nextIn: number;
  depth: number;
  maxPush: number;
  stocks: Stock[];
  liquidated?: { symbol: string; name: string; shares: number; spent: number }[];
  news: News[];
  mood: { kind: "crash" | "boom"; pct: number } | null;
  tip: { cost: number; waiting: number };
  inside: { cost: number; risk: number };
};

const GREEN = "#6fcf6f";
const RED = "#e0584f";
const SEEN_KEY = "rr-stock-news-seen";
const gbp0 = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const gbp2 = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ago = (ms: number) => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
};

const CSS = `
.smk{position:relative;display:flex;flex-direction:column;gap:9px;box-sizing:border-box;overflow:hidden;font-family:Georgia,"Times New Roman",serif;color:#f1e8d3;transition:opacity .15s ease-out;max-width:520px;margin:0 auto}
.smk button,.smk input{font-family:inherit;-webkit-tap-highlight-color:transparent}
.smk-hd{position:relative;display:flex;align-items:center;justify-content:center;padding:7px 12px 8px;border:1.5px solid #a08340;border-radius:14px;background:linear-gradient(180deg,#34291a,#14110a);box-shadow:0 0 12px rgba(176,144,74,.25);flex:0 0 auto;min-height:34px;box-sizing:border-box}
.smk-hd:after{content:"";position:absolute;left:16px;right:16px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,#d9b95f 20%,#f3e0a0 50%,#d9b95f 80%,transparent)}
.smk-hd .t{font-size:16px;letter-spacing:5px;color:#f3e6bd;text-transform:uppercase;text-shadow:0 1px 3px #000}
.smk-hd .live{position:absolute;left:14px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:5px;font:700 9px Arial,Helvetica,sans-serif;letter-spacing:1px;color:#6fcf6f}
.smk-hd .live i{width:7px;height:7px;border-radius:50%;background:#6fcf6f;box-shadow:0 0 6px #6fcf6f;animation:smkLive 1.6s ease-in-out infinite}
.smk-hd .b{position:absolute;left:12px;top:50%;transform:translateY(-50%);background:none;border:0;padding:4px 2px;font-size:14px;color:#e4c482;cursor:pointer}
.smk-hd .c{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #8a7038;background:none;color:#e4c482;font-size:12px;cursor:pointer}
@keyframes smkLive{0%,100%{opacity:1}50%{opacity:.3}}
.smk-mood{flex:0 0 auto;padding:4px 8px;border-radius:10px;text-align:center;font:700 11px Arial,Helvetica,sans-serif;letter-spacing:.4px;color:#f7efdb}
.smk-hero{position:relative;flex:0 0 auto;border:1.5px solid #a08340;border-radius:18px;overflow:hidden;padding:12px 14px;background:linear-gradient(135deg,#1a2a20,#0b130e)}
.smk-hero:before{content:"";position:absolute;inset:0;background:url(/images/banners/stock-market.webp) center/cover;opacity:.22}
.smk-hero:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(10,16,12,.92) 35%,rgba(10,16,12,.35))}
.smk-hero>*{position:relative;z-index:1}
.smk-hero small{font-size:10px;letter-spacing:2px;color:#b0904a;text-transform:uppercase}
.smk-big{font-size:30px;color:#ffe08a;text-shadow:0 0 14px rgba(228,192,77,.3);line-height:1.15}
.smk-hr{display:flex;justify-content:space-between;align-items:flex-end;gap:8px}
.smk-pl{padding:5px 10px;border-radius:999px;font-size:13px;text-align:center;line-height:1.2;white-space:nowrap}
.smk-pl small{display:block;letter-spacing:0;font-size:10px;text-transform:none;opacity:.85;color:inherit}
.smk-seg{position:relative;display:grid;grid-template-columns:1fr 1fr;padding:3px;border:1px solid #6b5a30;border-radius:999px;background:#0b110d;flex:0 0 auto}
.smk-seg button{position:relative;border:0;background:transparent;padding:7px 0;font-size:13px;color:#b7ad93;letter-spacing:2px;text-transform:uppercase;border-radius:999px;cursor:pointer}
.smk-seg button.on{background:linear-gradient(180deg,#e0bd62,#9a7b34);color:#1a1405;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.smk-seg b{display:inline-block;min-width:16px;height:16px;margin-left:6px;border-radius:8px;background:#e0584f;color:#fff;font:700 10px/16px Arial,Helvetica,sans-serif;letter-spacing:0;vertical-align:middle}
.smk-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:6px;scrollbar-width:none}
.smk-list::-webkit-scrollbar{display:none}
.smk-row{display:flex;align-items:center;gap:9px;width:100%;padding:6px 10px;border:1px solid #2c3a31;border-radius:14px;background:linear-gradient(180deg,#16211b,#0f1813);flex:none;text-align:left;color:inherit;cursor:pointer;box-sizing:border-box}
.smk-row:active{border-color:#a08340}
.smk-bd{width:30px;height:30px;border-radius:50%;border:1.5px solid;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;background:#0b110d;flex:none}
.smk-row .l{flex:1;min-width:0;line-height:1.2}
.smk-row .l b{font-size:14px;color:#f7efdb}
.smk-row .l em{font-style:normal;margin-left:6px;padding:1px 6px;border-radius:999px;background:rgba(176,144,74,.2);border:1px solid #6b5a30;font-size:9px;color:#e4c482}
.smk-row .l small{display:block;font-size:10px;color:#8f8873;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.smk-row .r{text-align:right;flex:none}
.smk-row .p{font-size:14px;font-weight:700;margin-bottom:2px}
.smk-pill{display:inline-block;padding:1px 7px;border-radius:999px;font-size:10px}
@keyframes smkUp{0%{color:#b6ffb6;text-shadow:0 0 6px #6fcf6f}100%{color:inherit;text-shadow:none}}
@keyframes smkDown{0%{color:#ffb0aa;text-shadow:0 0 6px #e0584f}100%{color:inherit;text-shadow:none}}
.smk-n{position:relative;flex:none;padding:8px 10px 8px 14px;border:1px solid #2c3a31;border-radius:13px;background:linear-gradient(180deg,#16211b,#0f1813);font-size:12px;line-height:1.35;color:#e6dcc3;text-align:left;width:100%;box-sizing:border-box}
.smk-n:before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:2px;background:var(--c)}
.smk-n i{display:inline-block;padding:0 6px;border:1px solid var(--c);color:var(--c);border-radius:5px;font:700 9px/15px Arial,Helvetica,sans-serif;letter-spacing:.7px;font-style:normal;margin-right:6px}
.smk-n small{display:block;margin-top:2px;color:#7d7663;font-size:10px}
.smk-acts{display:grid;grid-template-columns:1fr 1fr;gap:9px;flex:0 0 auto}
.smk-ab{padding:10px 4px;border-radius:15px;text-align:center;font:700 12px Georgia,serif;letter-spacing:1px;text-transform:uppercase;line-height:1.25;cursor:pointer}
.smk-ab small{display:block;font-weight:400;font-size:11px;letter-spacing:0;opacity:.85;text-transform:none}
.smk-ab:disabled{background:#1a221e!important;border:1.5px solid #3d4a41!important;color:#7d7663!important;box-shadow:none!important;cursor:default}
.smk-tip{flex:0 0 auto;font-size:10px;color:#7d7663;text-align:center;line-height:1.35}
.smk-dim{position:absolute;inset:0;z-index:50;background:rgba(0,0,0,.66)}
.smk-sheet{position:absolute;left:0;right:0;bottom:0;max-height:92%;z-index:51;display:flex;flex-direction:column;border-top:1.5px solid #a08340;border-radius:28px 28px 0 0;background:linear-gradient(180deg,#1b2a21,#0b110d);padding:10px 16px 14px;box-shadow:0 -10px 30px rgba(0,0,0,.6)}
.smk-grab{width:44px;height:4px;border-radius:3px;background:#6b5d3a;margin:0 auto 8px;flex:0 0 auto}
.smk-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.smk-body p{margin:0 0 9px;font-size:13px;line-height:1.5;color:#d4cab2}
.smk-sh1{display:flex;justify-content:space-between;align-items:center}
.smk-sh1 h3{margin:0;font-weight:400;font-size:22px;color:#f3e6bd}
.smk-sh1 h3 small{display:block;font-size:11px;color:#8f8873;margin-top:1px}
.smk-sh1 .pr{text-align:right}
.smk-sh1 .pr b{font-size:24px;display:block;line-height:1.1}
.smk-blurb{font-size:12px;color:#b7ad93;margin:4px 0 0;line-height:1.35}
.smk-tiles{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:6px}
.smk-tile{padding:6px 8px;border-radius:11px;background:#0f1813;border:1px solid #26332b;text-align:center}
.smk-tile small{display:block;font-size:9px;letter-spacing:1px;color:#8f8873;text-transform:uppercase}
.smk-tile span{font-size:13px}
.smk-qr{display:flex;gap:6px;margin-top:9px;align-items:stretch}
.smk-qi{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px;border:1.5px solid #6b5a30;border-radius:12px;background:#0b110d;padding:0 12px;height:42px;box-sizing:border-box}
.smk-qi input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:#f7efdb;font-size:20px;padding:0}
.smk-qi small{font-size:10px;color:#8f8873;letter-spacing:1px}
.smk-chip{display:flex;align-items:center;padding:0 12px;height:42px;border-radius:12px;border:1px solid #6b5a30;background:rgba(176,144,74,.14);font-size:12px;color:#e4c482;white-space:nowrap;cursor:pointer}
.smk-chip:disabled{opacity:.4;cursor:default}
.smk-bs{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:9px}
.smk-buy,.smk-sell{padding:13px;border-radius:15px;text-align:center;font:700 15px Georgia,serif;letter-spacing:3px;text-transform:uppercase;cursor:pointer}
.smk-buy{border:1.5px solid #e4c482;background:linear-gradient(180deg,#e0bd62,#b0904a 48%,#8a6e30 52%,#6f5624);color:#1a1405;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.4)}
.smk-sell{border:1.5px solid #e0766a;background:linear-gradient(180deg,#d0564a,#9a3f33 52%,#5a211a);color:#fff;box-shadow:0 4px 0 #2a0f0b,inset 0 1px 0 rgba(255,255,255,.25)}
.smk-buy:active:not(:disabled),.smk-sell:active:not(:disabled){transform:translateY(3px);box-shadow:none}
.smk-buy:disabled,.smk-sell:disabled{background:#1a221e;border-color:#3d4a41;color:#7d7663;box-shadow:none;cursor:default}
.smk-q{font-size:11px;color:#a89f86;margin-top:8px;line-height:1.4;text-align:center}
.smk-go{display:block;width:100%;flex:0 0 auto;padding:13px;border-radius:15px;border:1.5px solid #e4c482;background:linear-gradient(180deg,#d8b45a 0,#b0904a 48%,#8a6e30 52%,#6f5624 100%);color:#1a1405;font:700 15px Georgia,serif;letter-spacing:4px;text-transform:uppercase;box-shadow:0 4px 0 #3d2f10,inset 0 1px 0 rgba(255,255,255,.45);cursor:pointer;text-align:center;box-sizing:border-box}
.smk-toast{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);z-index:70;max-width:88%;padding:9px 16px;border-radius:14px;text-align:center;font:13px/1.4 Arial,Helvetica,sans-serif;color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.65);pointer-events:none}
`;
// The price chart for the last three hours, with a soft fill. Touch or drag along it to read a price. Dots are news that moved it.
function Chart({ id, points, marks }: { id: string; points: number[]; marks: Mark[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  if (n < 2) return null;
  const W = 336;
  const H = 100;
  const padX = 6;
  const padT = 16;
  const padB = 16;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const x = (i: number) => padX + (i / (n - 1)) * (W - padX * 2);
  const y = (v: number) => padT + (1 - (v - min) / span) * (H - padT - padB);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
  const area = `M${x(0).toFixed(1)},${H - padB} L${line.split(" ").join(" L")} L${x(n - 1).toFixed(1)},${H - padB} Z`;
  const colour = points[n - 1] >= points[0] ? GREEN : RED;
  const pick = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width <= 0) return;
    const f = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((f - padX) / (W - padX * 2)) * (n - 1)))));
  };
  const hv = hover === null ? null : points[hover];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ display: "block", margin: "8px 0 6px", background: "#0b110d", border: "1px solid #26332b", borderRadius: 12, touchAction: "pan-y", userSelect: "none" }}
      onPointerDown={pick}
      onPointerMove={pick}
      onPointerLeave={() => setHover(null)}
      onPointerUp={() => setHover(null)}
      onPointerCancel={() => setHover(null)}
    >
      <defs>
        <linearGradient id={`smk-g-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colour} stopOpacity="0.35" />
          <stop offset="1" stopColor={colour} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#smk-g-${id})`} />
      <polyline points={line} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {marks.map((m) => (
        <circle key={m.i} cx={x(m.i)} cy={y(points[m.i])} r="3.4" fill={m.up ? GREEN : RED} stroke="#f7efdb" strokeWidth="0.8" />
      ))}
      <circle cx={x(n - 1)} cy={y(points[n - 1])} r="3.2" fill="#f7efdb" />
      {hover !== null && hv !== null && (
        <>
          <line x1={x(hover)} x2={x(hover)} y1={padT - 4} y2={H - padB} stroke="#b0904a" strokeWidth="0.8" />
          <circle cx={x(hover)} cy={y(hv)} r="3.4" fill="#f7efdb" stroke="#b0904a" />
        </>
      )}
      <text x={padX + 2} y="10" fontSize="9" fill="#a89f86">
        {hover !== null && hv !== null ? `£${hv.toFixed(2)}  ${hover === n - 1 ? "now" : `${(n - 1 - hover) * 5} min ago`}` : `High £${max.toFixed(2)}`}
      </text>
      <text x={padX + 2} y={H - 4} fontSize="9" fill="#a89f86">{`Low £${min.toFixed(2)}`}</text>
      <text x={W - padX - 2} y={H - 4} fontSize="9" fill="#a89f86" textAnchor="end">3 hours ago to now</text>
    </svg>
  );
}

export default function StockMarketApp({ onCash, onBack }: { onCash: (cash: number) => void; onBack?: () => void }) {
  const { ref, h } = useAppFit();
  const [data, setData] = useState<Market | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"stocks" | "news">("stocks");
  const [open, setOpen] = useState("");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [seen, setSeen] = useState(0);
  // A price that has just moved flashes green or red. n restarts the flash each time.
  const [flash, setFlash] = useState<Record<string, { up: boolean; n: number }>>({});
  const lastPrices = useRef<Record<string, number>>({});

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/stocks", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "The market is closed.");
        return;
      }
      setError("");
      const moved: Record<string, { up: boolean; n: number }> = {};
      for (const s of (d.stocks ?? []) as Stock[]) {
        const before = lastPrices.current[s.symbol];
        if (before !== undefined && before !== s.price) moved[s.symbol] = { up: s.price > before, n: Date.now() };
        lastPrices.current[s.symbol] = s.price;
      }
      if (Object.keys(moved).length > 0) setFlash((f) => ({ ...f, ...moved }));
      // A company the player held has gone bust: its shares were taken off him, so tell him.
      const gone = (d.liquidated ?? []) as { name: string; shares: number; spent: number }[];
      if (gone.length > 0) {
        setMsg({
          text: gone
            .map((g) => `${g.name} has gone bust. Your ${g.shares.toLocaleString("en-GB")} shares are worthless${g.spent > 0 ? ` and the £${g.spent.toLocaleString("en-GB")} you paid is gone` : ""}.`)
            .join(" "),
          ok: false
        });
      }
      setData(d);
    } catch {
      // Try again on the next tick.
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 6000);
    return () => window.clearInterval(t);
  }, [load]);

  // Which news you have already looked at, kept on this phone only.
  useEffect(() => {
    try {
      setSeen(Number(window.localStorage.getItem(SEEN_KEY)) || 0);
    } catch {
      // storage not available
    }
  }, []);
  const newest = data && data.news.length > 0 ? Math.max(...data.news.map((n) => n.at)) : 0;
  useEffect(() => {
    if (tab !== "news" || !newest) return;
    setSeen(newest);
    try {
      window.localStorage.setItem(SEEN_KEY, String(newest));
    } catch {
      // storage not available
    }
  }, [tab, newest]);

  useEffect(() => {
    if (!msg) return;
    const id = window.setTimeout(() => setMsg(null), msg.text.length > 80 ? 7000 : 3800);
    return () => window.clearTimeout(id);
  }, [msg]);

  async function send(payload: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/stocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ text: d.error ?? "That didn't go through.", ok: false });
      } else {
        setMsg({ text: d.message, ok: !d.jailed });
        if (typeof d.money === "number") onCash(d.money);
        setQty("");
        await load();
      }
    } catch {
      setMsg({ text: "Couldn't reach the exchange. Try again.", ok: false });
    } finally {
      setBusy(false);
    }
  }
    const head = (
    <div className="smk-hd">
      {onBack ? (
        <button type="button" className="b" onClick={onBack}>
          ‹ Home
        </button>
      ) : (
        <span className="live">
          <i />
          LIVE
        </span>
      )}
      <span className="t">Stock Market</span>
      <button type="button" className="c" aria-label="How the market works" onClick={() => setInfo(true)}>
        i
      </button>
    </div>
  );

  if (!data) {
    return (
      <div ref={ref} className="smk" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
        <style>{CSS}</style>
        {head}
        <div style={{ padding: 26, textAlign: "center", fontSize: 13, color: error ? "#f09a8c" : "#9a917b" }}>{error || "Opening the exchange…"}</div>
      </div>
    );
  }

  const worth = data.stocks.reduce((n, s) => n + s.shares * s.price, 0);
  const spent = data.stocks.reduce((n, s) => n + s.spent, 0);
  const profit = worth - spent;
  const pct = spent > 0 ? (profit / spent) * 100 : 0;
  const unread = data.news.filter((n) => n.at > seen).length;

  const chip = (n: News): { label: string; colour: string } => {
    if (n.kind === "rumour") return { label: n.settlesAt ? "RUMOUR?" : "RUMOUR", colour: "#c9a24a" };
    if (n.kind === "denied") return { label: "FALSE", colour: "#8a8470" };
    if (n.kind === "crash") return { label: "CRASH", colour: RED };
    if (n.kind === "boom") return { label: "BOOM", colour: GREEN };
    if (n.kind === "trouble") return { label: "TROUBLE", colour: "#e0a040" };
    if (n.kind === "bust") return { label: "BUST", colour: RED };
    if (n.kind === "ipo") return { label: "NEW", colour: "#6fb0cf" };
    return { label: n.up ? "NEWS ▲" : "NEWS ▼", colour: n.up ? GREEN : RED };
  };

  // ---------- The trade sheet ----------
  const s = open ? data.stocks.find((x) => x.symbol === open) : undefined;
  let sheet = null;
  if (s) {
    const up = s.change >= 0;
    const value = s.shares * s.price;
    const gain = value - s.spent;
    const amount = Number(qty) || 0;
    const room = data.cap === null ? Infinity : Math.max(0, data.cap - s.shares);
    // What a trade would cost or pay now. The same sums the exchange does.
    let lo = 0;
    let hi = Math.min(room, Math.floor(data.money / Math.max(0.01, s.price)));
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (tradeValue(s.fair, s.pressure, mid).total * 1.003 <= data.money) lo = mid;
      else hi = mid - 1;
    }
    const maxBuy = lo;
    let buyQuote = { total: 0, average: s.price };
    let sellQuote = { total: 0, average: s.price };
    let pushUp = 0;
    let pushDown = 0;
    if (amount > 0) {
      buyQuote = tradeValue(s.fair, s.pressure, amount);
      sellQuote = tradeValue(s.fair, s.pressure, -Math.min(amount, Math.max(1, s.shares)));
      const here = 1 + impactAt(s.pressure);
      pushUp = ((1 + impactAt(s.pressure + amount)) / here - 1) * 100;
      pushDown = (1 - (1 + impactAt(s.pressure - Math.min(amount, s.shares))) / here) * 100;
    }
    const sellAmount = Math.min(amount, s.shares);
    const sellNet = sellQuote.total - Math.round(sellQuote.total * data.fee);
    const canBuy = !busy && amount >= 1;
    const canSell = !busy && amount >= 1 && amount <= s.shares;
    sheet = (
      <>
        <div className="smk-dim" onClick={() => setOpen("")} />
        <div className="smk-sheet" role="dialog" aria-label={s.name}>
          <div className="smk-grab" />
          <div className="smk-body">
            <div className="smk-sh1">
              <h3>
                {s.symbol}
                <small>
                  {s.name}
                  {s.shares > 0 ? ` · you hold ${s.shares.toLocaleString("en-GB")}` : ""}
                </small>
              </h3>
              <div className="pr">
                <b>{gbp2(s.price)}</b>
                <span className="smk-pill" style={{ background: up ? "rgba(111,207,111,.16)" : "rgba(224,88,79,.16)", color: up ? GREEN : RED, padding: "1px 8px", fontSize: 11 }}>
                  {up ? "▲" : "▼"} {Math.abs(s.change).toFixed(2)}%
                </span>
              </div>
            </div>
            <div className="smk-blurb">{s.blurb}</div>
            <Chart id={s.symbol} points={s.history} marks={s.marks} />
            <div className="smk-tiles">
              <div className="smk-tile">
                <small>Traders</small>
                {Math.abs(s.demand) < 0.5 ? (
                  <span style={{ color: "#a89f86" }}>Quiet</span>
                ) : (
                  <span style={{ color: s.demand > 0 ? GREEN : RED }}>
                    {s.demand > 0 ? "Buying ▲" : "Selling ▼"}
                    {Math.abs(s.demand).toFixed(1)}%
                  </span>
                )}
              </div>
              <div className="smk-tile">
                <small>Worth</small>
                <span>{s.shares > 0 ? gbp0(value) : "None held"}</span>
              </div>
              <div className="smk-tile">
                <small>Profit</small>
                {s.shares > 0 ? (
                  <span style={{ color: gain >= 0 ? GREEN : RED }}>
                    {gain >= 0 ? "+" : "-"}
                    {gbp0(Math.abs(gain))}
                  </span>
                ) : (
                  <span style={{ color: "#8f8873" }}>-</span>
                )}
              </div>
            </div>
            <div className="smk-qr">
              <div className="smk-qi">
                <input inputMode="numeric" placeholder="0" value={commas(qty)} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} aria-label="Number of shares" />
                <small>SHARES</small>
              </div>
              <button type="button" className="smk-chip" disabled={maxBuy < 1} onClick={() => setQty(String(maxBuy))}>
                Max {maxBuy.toLocaleString("en-GB")}
              </button>
              <button type="button" className="smk-chip" disabled={s.shares < 1} onClick={() => setQty(String(s.shares))}>
                All {s.shares.toLocaleString("en-GB")}
              </button>
            </div>
            <div className="smk-bs">
              <button type="button" className="smk-buy" disabled={!canBuy} onClick={() => send({ action: "buy", symbol: s.symbol, qty: amount })}>
                Buy
              </button>
              <button type="button" className="smk-sell" disabled={!canSell} onClick={() => send({ action: "sell", symbol: s.symbol, qty: amount })}>
                Sell
              </button>
            </div>
            <div className="smk-q">
              {amount > 0 ? (
                <>
                  Buy {amount.toLocaleString("en-GB")} costs {gbp0(buyQuote.total)} (average {gbp2(buyQuote.average)}) and lifts the price about {pushUp.toFixed(1)}%.
                  {s.shares > 0 && (
                    <>
                      <br />
                      Sell {sellAmount.toLocaleString("en-GB")} pays about {gbp0(sellNet)} after the fee and drops it about {Math.max(0, pushDown).toFixed(1)}%.
                    </>
                  )}
                </>
              ) : (
                <>Type how many shares, or tap Max or All.</>
              )}
            </div>
          </div>
        </div>
      </>
    );
  }
    return (
    <div ref={ref} className="smk" style={{ height: h ?? undefined, opacity: h ? 1 : 0 }}>
      <style>{CSS}</style>
      {head}

      {data.mood && (
        <div
          role="status"
          className="smk-mood"
          style={{
            background: data.mood.kind === "crash" ? "linear-gradient(180deg,#8a2f27,#5a1d18)" : "linear-gradient(180deg,#3d7a3f,#254d27)",
            border: `1px solid ${data.mood.kind === "crash" ? "#d4584c" : GREEN}`
          }}
        >
          {data.mood.kind === "crash" ? `MARKET CRASH: shares down about ${data.mood.pct}% across the board` : `MARKET BOOM: shares up about ${data.mood.pct}% across the board`}
        </div>
      )}

      <div className="smk-hero">
        <small>Your shares</small>
        <div className="smk-hr">
          <div className="smk-big">{gbp0(worth)}</div>
          {spent > 0 ? (
            <div
              className="smk-pl"
              style={{
                background: profit >= 0 ? "rgba(111,207,111,.18)" : "rgba(224,88,79,.18)",
                border: `1px solid ${profit >= 0 ? "rgba(111,207,111,.5)" : "rgba(224,88,79,.5)"}`,
                color: profit >= 0 ? GREEN : RED
              }}
            >
              {profit >= 0 ? "▲ +" : "▼ -"}
              {gbp0(Math.abs(profit))}
              <small>
                {pct >= 0 ? "+" : "-"}
                {Math.abs(pct).toFixed(1)}% overall
              </small>
            </div>
          ) : (
            <div className="smk-pl" style={{ border: "1px solid #6b5a30", color: "#b7ad93" }}>
              No shares yet
            </div>
          )}
        </div>
      </div>

      <div className="smk-seg">
        <button type="button" className={tab === "stocks" ? "on" : ""} onClick={() => setTab("stocks")}>
          Stocks
        </button>
        <button type="button" className={tab === "news" ? "on" : ""} onClick={() => setTab("news")}>
          News
          {unread > 0 && tab !== "news" && <b>{Math.min(9, unread)}</b>}
        </button>
      </div>

      {tab === "stocks" ? (
        <div className="smk-list">
          {data.stocks.map((st) => {
            const up = st.change >= 0;
            const col = up ? GREEN : RED;
            const f = flash[st.symbol];
            const min = Math.min(...st.history);
            const span = Math.max(...st.history) - min || 1;
            const spark = st.history.map((p, i) => `${((i / Math.max(1, st.history.length - 1)) * 64).toFixed(1)},${(24 - ((p - min) / span) * 22).toFixed(1)}`).join(" ");
            return (
              <button
                key={st.symbol}
                type="button"
                className="smk-row"
                onClick={() => {
                  setOpen(st.symbol);
                  setQty("");
                  setMsg(null);
                }}
              >
                <div className="smk-bd" style={{ borderColor: `${col}88`, color: col }}>
                  {st.symbol[0]}
                </div>
                <div className="l">
                  <b>{st.symbol}</b>
                  {st.shares > 0 && <em>{st.shares.toLocaleString("en-GB")} held</em>}
                  <small>{st.name}</small>
                </div>
                {st.history.length > 1 && (
                  <svg width="64" height="26" viewBox="0 0 64 26" aria-hidden="true" style={{ flexShrink: 0 }}>
                    <polyline points={spark} fill="none" stroke={col} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
                  </svg>
                )}
                <div className="r">
                  <div
                    key={`${st.symbol}-${f?.n ?? 0}`}
                    className="p"
                    style={{ animation: f ? `${f.up ? "smkUp" : "smkDown"} 1.2s ease-out` : undefined }}
                  >
                    {gbp2(st.price)}
                  </div>
                  <span className="smk-pill" style={{ background: up ? "rgba(111,207,111,.16)" : "rgba(224,88,79,.16)", color: col }}>
                    {up ? "▲" : "▼"} {Math.abs(st.change).toFixed(2)}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <div className="smk-list">
            {data.news.length === 0 && <div style={{ padding: 20, textAlign: "center", fontSize: 13, color: "#7d7663" }}>All quiet in the City.</div>}
            {data.news.map((n) => {
              const c = chip(n);
              const clickable = !!n.symbol && data.stocks.some((x) => x.symbol === n.symbol);
              return (
                <button
                  key={`${n.kind}-${n.at}-${n.symbol}`}
                  type="button"
                  className="smk-n"
                  style={{ ["--c" as string]: c.colour, cursor: clickable ? "pointer" : "default", color: n.kind === "denied" ? "#8a8470" : undefined }}
                  onClick={
                    clickable
                      ? () => {
                          setTab("stocks");
                          setOpen(n.symbol);
                          setQty("");
                          setMsg(null);
                        }
                      : undefined
                  }
                >
                  <i>{c.label}</i>
                  {n.text}
                  <small>{n.settlesAt ? `Settled in ${Math.max(1, Math.round((n.settlesAt - Date.now()) / 60000))} min` : ago(n.at)}</small>
                </button>
              );
            })}
          </div>
          <div className="smk-acts">
            <button
              type="button"
              className="smk-ab"
              disabled={busy || data.tip.waiting < 1}
              style={{ border: "1.5px solid #e4c482", background: "linear-gradient(180deg,#e0bd62,#8a6e30)", color: "#1a1405", boxShadow: "0 4px 0 #3d2f10" }}
              onClick={() => send({ action: "tip" })}
            >
              Ask a broker
              <small>{data.tip.waiting < 1 ? "No rumours now" : gbp0(data.tip.cost)}</small>
            </button>
            <button
              type="button"
              className="smk-ab"
              disabled={busy}
              style={{ border: "1.5px solid #e0766a", background: "linear-gradient(180deg,#d0564a,#5a211a)", color: "#fff", boxShadow: "0 4px 0 #2a0f0b" }}
              onClick={() => send({ action: "inside" })}
            >
              Inside word
              <small>{gbp0(data.inside.cost)}</small>
            </button>
          </div>
          <div className="smk-tip">Rumours settle 15 minutes after they are whispered, and some are false.</div>
        </>
      )}

      {sheet}

      {info && (
        <>
          <div className="smk-dim" onClick={() => setInfo(false)} />
          <div className="smk-sheet" role="dialog" aria-label="How the market works">
            <div className="smk-grab" />
            <div style={{ fontSize: 18, color: "#f3e6bd", marginBottom: 8, letterSpacing: 2 }}>How the market works</div>
            <div className="smk-body">
              <p>Prices are always moving, and what players buy and sell moves them too. Any company can go bust, and shares in one that does are worthless.</p>
              {data.cap ? <p>At your rank you can hold up to {data.cap.toLocaleString("en-GB")} shares of each stock.</p> : null}
              <p>Selling costs a {Math.round(data.fee * 100)}% broker fee.</p>
              <p>Rumours are whispered 15 minutes before they are settled, and some are false. A broker tells you which. Inside word tells you what is coming next, but {data.inside.risk}% of the time the exchange catches you and you go to jail.</p>
            </div>
            <button type="button" className="smk-go" style={{ marginTop: 8 }} onClick={() => setInfo(false)}>
              Close
            </button>
          </div>
        </>
      )}

      {msg && (
        <div className="smk-toast" style={{ background: msg.ok ? "rgba(30,90,45,.96)" : "rgba(122,40,30,.96)", border: `1px solid ${msg.ok ? "#6fcf6f" : "#e25a48"}` }}>
          {msg.text}
        </div>
      )}
    </div>
  );
}
