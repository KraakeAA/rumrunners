"use client";

import { bar, cell, GOLD_MUTED, rowBg } from "@/components/goldStyles";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

type Listing = {
  id: string;
  name: string;
  maker: string;
  year: number;
  tier: number;
  speed: number;
  boot: number;
  plate: string;
  damage: number;
  zone: string;
  city: string;
  seller: string;
  price: number;
  worth: number;
  mine: boolean;
};

type Data = {
  money: number;
  feePercent: number;
  maxListings: number;
  page: number;
  pages: number;
  listings: Listing[];
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const small: CSSProperties = { padding: "2px 8px", fontSize: 11, flexShrink: 0 };
const plateStyle: CSSProperties = {
  display: "inline-block",
  padding: "0 4px",
  background: "#141414",
  color: "#e8e4d4",
  border: "1px solid #c9c5b4",
  borderRadius: 2,
  fontFamily: "Georgia, serif",
  fontWeight: 700,
  fontSize: 10,
  letterSpacing: 1,
  lineHeight: "14px",
  whiteSpace: "nowrap"
};
const heatColour = (z: string) => (z === "red" ? "#e0584f" : z === "amber" ? "#e0a24f" : "#6fcf6f");

// Every car for sale is one line: plate, name, stats, seller and price. Cars are put up for sale from
// the Cars tab of the Character panel.
export default function CarMarketplace({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  const load = useCallback(
    async (p: number) => {
      try {
        const r = await fetch(`/api/marketplace/cars?page=${p}`, { cache: "no-store" });
        if (!r.ok) return;
        const d: Data = await r.json();
        setData(d);
        setPage(d.page);
        onCash(d.money);
      } catch {
        /* keep what is on screen */
      }
    },
    [onCash]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  async function act(payload: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/marketplace/cars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok && typeof j.money === "number") onCash(j.money);
      await load(page);
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div style={{ width: "100%", maxWidth: 640, margin: "0 auto" }}>
        <div style={bar}>Car market</div>
        <p className="flavour">Loading…</p>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", maxWidth: 640, margin: "0 auto", minWidth: 0 }}>
      <div style={{ margin: "6px 2px", fontSize: 12, color: GOLD_MUTED }}>
        Cash: <strong style={{ color: "#e4c04d" }}>{gbp(data.money)}</strong>
      </div>

      {message && (
        <p className="notice" style={{ margin: "0 0 6px", color: good ? "#7fe08f" : "#f09a8c" }}>
          {message}
        </p>
      )}

      <div style={bar}>Car market</div>
      {data.listings.length === 0 ? (
        <div style={{ ...cell, border: "1px solid #6b5d3a", borderTop: 0, background: "#17201c", textAlign: "center", color: GOLD_MUTED, padding: 14 }}>
          No cars are for sale right now.
        </div>
      ) : (
        <div style={{ border: "1px solid #6b5d3a", borderTop: 0, background: "#17201c" }}>
          {data.listings.map((l, k) => (
            <div
              key={l.id}
              style={{
                ...rowBg(k),
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 6px",
                borderTop: k ? "1px solid #2a3a30" : 0,
                opacity: l.mine ? 0.75 : 1
              }}
            >
              <span style={plateStyle}>{l.plate}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#f7efdb", lineHeight: 1.2 }}>
                  {l.name}
                  <span style={{ fontWeight: 400, color: GOLD_MUTED }}> · {l.year}</span>
                </div>
                <div style={{ fontSize: 10, color: GOLD_MUTED, lineHeight: 1.3 }}>
                  {l.speed} mph · Boot {l.boot} · {l.city} ·{" "}
                  <span style={{ color: l.damage >= 35 ? "#e0584f" : l.damage > 0 ? "#e0a24f" : GOLD_MUTED }}>{l.damage}% dmg</span> ·{" "}
                  <span style={{ color: heatColour(l.zone) }}>{l.zone === "red" ? "hot" : l.zone === "amber" ? "warm" : "cool"}</span> ·{" "}
                  {l.seller}
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#e4c04d" }}>{gbp(l.price)}</div>
                {l.mine ? (
                  <button className="button secondary" style={{ ...small, opacity: busy ? 0.55 : 1 }} disabled={busy} onClick={() => act({ action: "remove", id: l.id })}>
                    Remove
                  </button>
                ) : (
                  <button className="button" style={{ ...small, opacity: busy ? 0.55 : 1 }} disabled={busy} onClick={() => act({ action: "buy", id: l.id })}>
                    Buy
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {data.pages > 1 && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "6px 0", fontSize: 12 }}>
          <button className="button secondary" style={{ ...small, opacity: page <= 1 ? 0.45 : 1 }} disabled={page <= 1} onClick={() => load(page - 1)}>
            ‹ Previous
          </button>
          <span>
            Page {page} of {data.pages}
          </span>
          <button className="button secondary" style={{ ...small, opacity: page >= data.pages ? 0.45 : 1 }} disabled={page >= data.pages} onClick={() => load(page + 1)}>
            Next ›
          </button>
        </div>
      )}
      <p style={{ margin: "6px 0 0", fontSize: 10, color: GOLD_MUTED, textAlign: "center", lineHeight: 1.4 }}>
        Cheapest first. To sell a car, tick it on the Cars tab of your Character panel, set a price and press Market. {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} cars at once.
      </p>
    </div>
  );
}
