"use client";

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { commas } from "@/lib/commas";
import { GameImage } from "@/components/GameImage";

type Stock = {
  symbol: string;
  name: string;
  blurb: string;
  price: number;
  change: number;
  high: number;
  low: number;
  history: number[];
  shares: number;
  spent: number;
};
type Market = { money: number; cap: number | null; fee: number; nextIn: number; stocks: Stock[] };

const GREEN = "#6fcf6f";
const RED = "#e0584f";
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
      setData(d);
    } catch {
      // Try again on the next tick.
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 15000);
    return () => window.clearInterval(t);
  }, [load]);

  async function trade(action: "buy" | "sell", symbol: string, amount: number) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/stocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, symbol, qty: amount })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ text: d.error ?? "That didn't go through.", ok: false });
      } else {
        setMsg({ text: d.message, ok: true });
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

  if (error && !data) return <p className="flavour">{error}</p>;
  if (!data) return <p className="flavour">Opening the exchange...</p>;

  const worth = data.stocks.reduce((n, s) => n + s.shares * s.price, 0);
  const spent = data.stocks.reduce((n, s) => n + s.spent, 0);
  const profit = worth - spent;
  const amount = Number(qty) || 0;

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
        Stock Market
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

      <div style={card}>
        <Line label="Cash on hand">
          <strong>{gbp2(data.money)}</strong>
        </Line>
        <Line label="Shares worth">
          <strong>{gbp2(worth)}</strong>
        </Line>
        {spent > 0 && (
          <Line label="Profit or loss">
            <strong style={{ color: profit >= 0 ? GREEN : RED }}>
              {profit >= 0 ? "+" : "-"}
              {gbp2(Math.abs(profit))}
            </strong>
          </Line>
        )}
        <div style={{ marginTop: 4, color: "#7d7663", lineHeight: 1.4 }}>
          Prices change every 5 minutes. {data.cap ? `At your rank you can hold up to ${data.cap.toLocaleString("en-GB")} shares of each stock. ` : ""}
          Selling costs a {Math.round(data.fee * 100)}% broker fee.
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
        const maxBuy = Math.max(0, Math.min(room, Math.floor(data.money / s.price)));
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
                <div style={{ fontSize: 14, fontWeight: 700 }}>{gbp2(s.price)}</div>
                <div style={{ fontSize: 11, color: up ? GREEN : RED }}>
                  {up ? "▲" : "▼"} {Math.abs(s.change).toFixed(2)}%
                </div>
              </div>
            </button>

            {isOpen && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #3d4a41" }}>
                <div style={{ marginBottom: 6, color: "#b7ad93", lineHeight: 1.4 }}>{s.blurb}</div>
                <Line label="3 hour high / low">
                  {gbp2(s.high)} / {gbp2(s.low)}
                </Line>
                {s.shares > 0 && (
                  <>
                    <Line label="Your shares worth">{gbp2(value)}</Line>
                    <Line label="Profit or loss">
                      <span style={{ color: gain >= 0 ? GREEN : RED }}>
                        {gain >= 0 ? "+" : "-"}
                        {gbp2(Math.abs(gain))}
                      </span>
                    </Line>
                  </>
                )}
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
                  <div style={{ marginTop: 6, color: "#c9bfa6" }}>
                    Buying costs {gbp2(amount * s.price)}. Selling pays about {gbp2(amount * s.price * (1 - data.fee))}.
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
