"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { commas } from "@/lib/commas";
import { impactAt, tradeValue } from "@/lib/stock-math";
import { GameImage } from "@/components/GameImage";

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
const gbp0 = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;
const gbp2 = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
const sellPill: CSSProperties = { ...pill, border: "1px solid #b3584c", background: "linear-gradient(180deg, #8a3a30, #4d1d17)" };
const qtyInput: CSSProperties = {
  height: 26,
  padding: "0 8px",
  border: "1px solid #5b4d3a",
  borderRadius: 8,
  background: "#0e1411",
  color: "#f7efdb",
  fontSize: 12,
  width: 90,
  boxSizing: "border-box"
};

// A tiny line chart of the last three hours.
function Spark({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const w = 90;
  const h = 26;
  const d = points
    .map((p, i) => `${((i / (points.length - 1)) * w).toFixed(1)},${(h - 2 - ((p - min) / span) * (h - 4)).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true" style={{ flexShrink: 0 }}>
      <polyline points={d} fill="none" stroke={up ? GREEN : RED} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const smallPill: CSSProperties = { ...pill, height: 24, padding: "0 10px", fontSize: 11 };
const smallPillOff: CSSProperties = { ...pillOff, height: 24, padding: "0 10px", fontSize: 11 };

const ago = (ms: number) => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
};

// The ticker tape: every price running along in one slim strip.
function Ticker({ stocks }: { stocks: Stock[] }) {
  const run = (tag: string) =>
    stocks.map((s) => (
      <span key={tag + s.symbol} style={{ paddingRight: 22 }}>
        <strong style={{ color: "#f7efdb" }}>{s.symbol}</strong> {s.price.toFixed(2)}{" "}
        <span style={{ color: s.change >= 0 ? GREEN : RED }}>
          {s.change >= 0 ? "▲" : "▼"}
          {Math.abs(s.change).toFixed(1)}
        </span>
      </span>
    ));
  return (
    <div style={{ overflow: "hidden", whiteSpace: "nowrap", marginTop: 6, padding: "3px 0", borderTop: "1px solid #3d4a41", borderBottom: "1px solid #3d4a41", background: "#0e1411", fontSize: 11, color: "#c9bfa6" }}>
      <style>{`@keyframes rrTicker{from{transform:translateX(0)}to{transform:translateX(-50%)}}@media (prefers-reduced-motion: reduce){.rrTicker{animation:none!important}}`}</style>
      <div className="rrTicker" style={{ display: "inline-block", animation: "rrTicker 45s linear infinite" }}>
        {run("a")}
        {run("b")}
      </div>
    </div>
  );
}

// The price chart for the last three hours. Touch or drag along it to read a price. Dots are news that moved it.
function Chart({ points, marks }: { points: number[]; marks: Mark[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  if (n < 2) return null;
  const W = 320;
  const H = 118;
  const padX = 6;
  const padT = 12;
  const padB = 16;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const x = (i: number) => padX + (i / (n - 1)) * (W - padX * 2);
  const y = (v: number) => padT + (1 - (v - min) / span) * (H - padT - padB);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
  const area = `M${x(0).toFixed(1)},${H - padB} L${line.split(" ").join(" L")} L${x(n - 1).toFixed(1)},${H - padB} Z`;
  const up = points[n - 1] >= points[0];
  const colour = up ? GREEN : RED;
  const pick = (e: ReactPointerEvent<SVGSVGElement>) => {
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
      style={{ display: "block", marginTop: 6, background: "#0e1411", border: "1px solid #2c3a31", borderRadius: 6, touchAction: "pan-y", userSelect: "none" }}
      onPointerDown={pick}
      onPointerMove={pick}
      onPointerLeave={() => setHover(null)}
      onPointerUp={() => setHover(null)}
      onPointerCancel={() => setHover(null)}
    >
      <line x1={padX} x2={W - padX} y1={y(max)} y2={y(max)} stroke="#2c3a31" strokeDasharray="3 3" />
      <line x1={padX} x2={W - padX} y1={y(min)} y2={y(min)} stroke="#2c3a31" strokeDasharray="3 3" />
      <path d={area} fill={colour} opacity="0.12" />
      <polyline points={line} fill="none" stroke={colour} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      {marks.map((m) => (
        <circle key={m.i} cx={x(m.i)} cy={y(points[m.i])} r="3.2" fill={m.up ? GREEN : RED} stroke="#f7efdb" strokeWidth="0.8" />
      ))}
      <circle cx={x(n - 1)} cy={y(points[n - 1])} r="2.6" fill="#f7efdb" />
      {hover !== null && hv !== null && (
        <>
          <line x1={x(hover)} x2={x(hover)} y1={padT - 4} y2={H - padB} stroke="#b0904a" strokeWidth="0.8" />
          <circle cx={x(hover)} cy={y(hv)} r="3" fill="#f7efdb" stroke="#b0904a" />
        </>
      )}
      <text x={padX + 2} y="9" fontSize="8" fill="#a89f86">
        {hover !== null && hv !== null ? `£${hv.toFixed(2)}  ${hover === n - 1 ? "now" : `${(n - 1 - hover) * 5} min ago`}` : `High £${max.toFixed(2)}`}
      </text>
      <text x={padX + 2} y={H - 4} fontSize="8" fill="#a89f86">{`Low £${min.toFixed(2)}`}</text>
      <text x={W - padX - 2} y={H - 4} fontSize="8" fill="#a89f86" textAnchor="end">3 hours ago to now</text>
    </svg>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "2px 0" }}>
      <span style={{ color: "#c9bfa6" }}>{label}</span>
      <span>{children}</span>
    </div>
  );
}

export default function StockMarketSection({ onCash }: { onCash: (cash: number) => void }) {
  const [data, setData] = useState<Market | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);
  const [moreNews, setMoreNews] = useState(false);
  // A price that has just moved flashes green or red. n restarts the flash each time.
  const [flash, setFlash] = useState<Record<string, { up: boolean; n: number }>>({});
  const lastPrices = useRef<Record<string, number>>({});
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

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

  const trade = (action: "buy" | "sell", symbol: string, amount: number) => send({ action, symbol, qty: amount });

  if (error && !data) return <p className="flavour">{error}</p>;
  if (!data) return <p className="flavour">Opening the exchange...</p>;

  const worth = data.stocks.reduce((n, s) => n + s.shares * s.price, 0);
  const spent = data.stocks.reduce((n, s) => n + s.spent, 0);
  const profit = worth - spent;
  const amount = Number(qty) || 0;
  const shownNews = moreNews ? data.news : data.news.slice(0, 5);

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

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0, color: "#f1e8d3" }}>
      <div
        style={{
          padding: "3px 8px",
          textAlign: "center",
          fontFamily: "Georgia, serif",
          fontWeight: 400,
          fontSize: 13,
          textShadow: "0 1px 2px #000",
          color: "#f7efdb",
          background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
          borderRadius: "10px 10px 0 0",
          border: "1px solid #b0904a",
          borderBottom: "none"
        }}
      >
        <style>{`@keyframes rrLive{0%,100%{opacity:1}50%{opacity:0.25}}@keyframes rrFlashUp{0%{color:#b6ffb6;text-shadow:0 0 6px #6fcf6f}100%{color:inherit;text-shadow:none}}@keyframes rrFlashDown{0%{color:#ffb3ac;text-shadow:0 0 6px #e0584f}100%{color:inherit;text-shadow:none}}@media (prefers-reduced-motion: reduce){.rrLive,.rrFlash{animation:none!important}}`}</style>
        Stock Market{" "}
        <span className="rrLive" title="Live prices" style={{ display: "inline-block", width: 6, height: 6, marginLeft: 4, borderRadius: "50%", background: "#6fcf6f", verticalAlign: "middle", animation: "rrLive 1.6s ease-in-out infinite" }} />
      </div>
      <div
        style={{
          borderRadius: "0 0 10px 10px",
          overflow: "hidden",
          border: "1px solid #3d4a41",
          borderTop: "none",
          boxShadow: "0 2px 6px rgba(0,0,0,0.45)"
        }}
      >
        <div style={{ margin: "0 -1px -1px" }}>
          <GameImage slot="banners/stock-market" width="calc(100% + 2px)" ratio={1150 / 300} bare />
        </div>
      </div>

      <Ticker stocks={data.stocks} />

      {data.mood && (
        <div
          role="status"
          style={{
            marginTop: 6,
            padding: "5px 8px",
            textAlign: "center",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 0.5,
            color: "#f7efdb",
            background: data.mood.kind === "crash" ? "linear-gradient(180deg, #8a2f27, #5a1d18)" : "linear-gradient(180deg, #3d7a3f, #254d27)",
            border: `1px solid ${data.mood.kind === "crash" ? "#d4584c" : "#6fcf6f"}`,
            borderRadius: 8
          }}
        >
          {data.mood.kind === "crash"
            ? `MARKET CRASH: shares are down about ${data.mood.pct}% across the board`
            : `MARKET BOOM: shares are up about ${data.mood.pct}% across the board`}
        </div>
      )}

      <div style={card}>
        <Line label="Cash on hand">
          <strong>{gbp0(data.money)}</strong>
        </Line>
        <Line label="Shares worth">
          <strong>{gbp0(worth)}</strong>
        </Line>
        {spent > 0 && (
          <Line label="Profit or loss">
            <strong style={{ color: profit >= 0 ? GREEN : RED }}>
              {profit >= 0 ? "+" : "-"}
              {gbp0(Math.abs(profit))}
            </strong>
          </Line>
        )}
        <div style={{ marginTop: 4, color: "#7d7663", lineHeight: 1.4 }}>
          Prices are always moving, and what players buy and sell moves them too. Any company can go bust, and shares in one that does are worthless. {data.cap ? `At your rank you can hold up to ${data.cap.toLocaleString("en-GB")} shares of each stock. ` : ""}
          Selling costs a {Math.round(data.fee * 100)}% broker fee.
        </div>
      </div>

      <div style={card}>
        <div style={{ fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb", marginBottom: 4 }}>The City News</div>
        {shownNews.length === 0 && <div style={{ color: "#7d7663" }}>All quiet in the City.</div>}
        {shownNews.map((n) => {
          const c = chip(n);
          const clickable = !!n.symbol;
          return (
            <div
              key={`${n.kind}-${n.at}-${n.symbol}`}
              onClick={clickable ? () => { setOpen(n.symbol); setQty(""); } : undefined}
              style={{ display: "flex", gap: 6, alignItems: "flex-start", padding: "3px 0", borderTop: "1px solid #26332b", cursor: clickable ? "pointer" : "default" }}
            >
              <span style={{ flexShrink: 0, minWidth: 62, padding: "1px 4px", textAlign: "center", fontSize: 9, fontWeight: 700, letterSpacing: 0.5, color: c.colour, border: `1px solid ${c.colour}`, borderRadius: 4 }}>
                {c.label}
              </span>
              <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35, color: n.kind === "denied" ? "#8a8470" : "#e6dcc3" }}>
                {n.text}
                <span style={{ color: "#7d7663", fontSize: 10 }}>
                  {" "}
                  {n.settlesAt ? `· settled in ${Math.max(1, Math.round((n.settlesAt - Date.now()) / 60000))} min` : `· ${ago(n.at)}`}
                </span>
              </span>
            </div>
          );
        })}
        {data.news.length > 5 && (
          <button type="button" onClick={() => setMoreNews(!moreNews)} style={{ marginTop: 4, padding: 0, border: 0, background: "transparent", color: "#b0904a", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>
            {moreNews ? "Show less" : "Older news"}
          </button>
        )}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          <button
            type="button"
            disabled={busy || data.tip.waiting < 1}
            style={busy || data.tip.waiting < 1 ? smallPillOff : smallPill}
            onClick={() => send({ action: "tip" })}
          >
            {data.tip.waiting < 1 ? "Ask a broker (no rumours now)" : `Ask a broker (${gbp0(data.tip.cost)})`}
          </button>
          <button
            type="button"
            disabled={busy}
            style={busy ? smallPillOff : { ...smallPill, border: "1px solid #b3584c", background: "linear-gradient(180deg, #8a3a30, #4d1d17)" }}
            onClick={() => send({ action: "inside" })}
          >
            Inside word ({gbp0(data.inside.cost)})
          </button>
        </div>
        <div style={{ marginTop: 4, color: "#7d7663", fontSize: 10, lineHeight: 1.4 }}>
          Rumours are whispered 15 minutes before they are settled, and some are false. A broker tells you which. Inside word tells you what is coming next, but {data.inside.risk}% of the time the exchange catches you and you go to jail.
        </div>
      </div>

      {msg && (
        <div
          role="status"
          style={{
            margin: "6px 0 0",
            padding: "8px 10px",
            textAlign: "center",
            fontSize: 13,
            lineHeight: 1.35,
            color: "#f7efdb",
            background: msg.ok ? "#2a3a2c" : "#3d2420",
            border: `1px solid ${msg.ok ? "#6b8f55" : "#a8473b"}`
          }}
        >
          {msg.text}
        </div>
      )}

      {data.stocks.map((s) => {
        const up = s.change >= 0;
        const isOpen = open === s.symbol;
        const value = s.shares * s.price;
        const gain = value - s.spent;
        const room = data.cap === null ? Infinity : Math.max(0, data.cap - s.shares);

        // What a trade would cost or pay now. The same sums the exchange does.
        let maxBuy = 0;
        let buyQuote = { total: 0, average: s.price };
        let sellQuote = { total: 0, average: s.price };
        let pushUp = 0;
        let pushDown = 0;
        if (isOpen) {
          let lo = 0;
          let hi = Math.min(room, Math.floor(data.money / Math.max(0.01, s.price)));
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (tradeValue(s.fair, s.pressure, mid).total * 1.003 <= data.money) lo = mid;
            else hi = mid - 1;
          }
          maxBuy = lo;
          if (amount > 0) {
            buyQuote = tradeValue(s.fair, s.pressure, amount);
            sellQuote = tradeValue(s.fair, s.pressure, -Math.min(amount, Math.max(1, s.shares)));
            const here = 1 + impactAt(s.pressure);
            pushUp = ((1 + impactAt(s.pressure + amount)) / here - 1) * 100;
            pushDown = (1 - (1 + impactAt(s.pressure - Math.min(amount, s.shares))) / here) * 100;
          }
        }
        const sellAmount = Math.min(amount, s.shares);
        const sellNet = sellQuote.total - Math.round(sellQuote.total * data.fee);
        return (
          <div key={s.symbol} style={card}>
            <button
              type="button"
              onClick={() => {
                setOpen(isOpen ? "" : s.symbol);
                setQty("");
                setMsg(null);
              }}
              style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", padding: 0, border: 0, background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontFamily: "Georgia, serif", fontSize: 14, color: "#f7efdb" }}>
                  <strong>{s.symbol}</strong> <span style={{ fontSize: 11, color: "#b7ad93" }}>{s.name}</span>
                </div>
                <div style={{ fontSize: 11, color: "#a89f86" }}>{s.shares > 0 ? `You hold ${s.shares.toLocaleString("en-GB")}` : "None held"}</div>
              </div>
              <Spark points={s.history} up={up} />
              <div style={{ textAlign: "right", minWidth: 70 }}>
                <div
                  key={`${s.symbol}-${flash[s.symbol]?.n ?? 0}`}
                  className="rrFlash"
                  style={{ fontSize: 14, fontWeight: 700, animation: flash[s.symbol] ? `${flash[s.symbol].up ? "rrFlashUp" : "rrFlashDown"} 1.2s ease-out` : undefined }}
                >
                  {gbp2(s.price)}
                </div>
                <div style={{ fontSize: 11, color: up ? GREEN : RED }}>
                  {up ? "▲" : "▼"} {Math.abs(s.change).toFixed(2)}%
                </div>
              </div>
            </button>

            {isOpen && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #3d4a41" }}>
                <div style={{ marginBottom: 2, color: "#b7ad93", lineHeight: 1.4 }}>{s.blurb}</div>
                <Chart points={s.history} marks={s.marks} />
                <div style={{ marginTop: 6 }}>
                  <Line label="Traders">
                    {Math.abs(s.demand) < 0.5 ? (
                      <span style={{ color: "#a89f86" }}>Quiet</span>
                    ) : (
                      <span style={{ color: s.demand > 0 ? GREEN : RED }}>
                        {s.demand > 0 ? `Buying is pushing it up ${s.demand.toFixed(1)}%` : `Selling is pushing it down ${Math.abs(s.demand).toFixed(1)}%`}
                      </span>
                    )}
                  </Line>
                  {s.shares > 0 && (
                    <>
                      <Line label="Your shares worth">{gbp0(value)}</Line>
                      <Line label="Profit or loss">
                        <span style={{ color: gain >= 0 ? GREEN : RED }}>
                          {gain >= 0 ? "+" : "-"}
                          {gbp0(Math.abs(gain))}
                        </span>
                      </Line>
                    </>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
                  <input
                    style={qtyInput}
                    inputMode="numeric"
                    placeholder="Shares"
                    value={commas(qty)}
                    onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))}
                  />
                  <button type="button" style={busy || amount < 1 ? pillOff : pill} disabled={busy || amount < 1} onClick={() => trade("buy", s.symbol, amount)}>
                    Buy
                  </button>
                  <button type="button" style={busy || amount < 1 || amount > s.shares ? pillOff : sellPill} disabled={busy || amount < 1 || amount > s.shares} onClick={() => trade("sell", s.symbol, amount)}>
                    Sell
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                  <button type="button" style={maxBuy > 0 ? pill : pillOff} disabled={maxBuy < 1} onClick={() => setQty(String(maxBuy))}>
                    Max buy ({maxBuy.toLocaleString("en-GB")})
                  </button>
                  <button type="button" style={s.shares > 0 ? pill : pillOff} disabled={s.shares < 1} onClick={() => setQty(String(s.shares))}>
                    All mine ({s.shares.toLocaleString("en-GB")})
                  </button>
                </div>
                {amount > 0 && (
                  <div style={{ marginTop: 6, color: "#c9bfa6", lineHeight: 1.4 }}>
                    Buying {amount.toLocaleString("en-GB")} costs {gbp0(buyQuote.total)} (average {gbp2(buyQuote.average)}) and pushes the price up about {pushUp.toFixed(1)}%.
                    {s.shares > 0 && (
                      <>
                        {" "}
                        Selling {sellAmount.toLocaleString("en-GB")} pays about {gbp0(sellNet)} after the fee and pushes it down about {Math.max(0, pushDown).toFixed(1)}%.
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
