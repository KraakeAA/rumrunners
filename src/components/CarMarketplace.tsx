"use client";

import { card, footnote, GOLD, gbp, MUTED, pagerRow, pill, pillOff, pillQuiet, plateStyle } from "@/components/auctionStyles";
import { useCallback, useEffect, useState } from "react";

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
      <p className="flavour">Loading…</p>
    );
  }

  return (
    <div>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: MUTED }}>Cash on hand</span>
        <strong style={{ color: GOLD }}>{gbp(data.money)}</strong>
      </div>

      {message && (
        <div style={{ ...card, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>
      )}

      {data.listings.length === 0 ? (
        <div style={{ ...card, textAlign: "center", color: MUTED, padding: 14 }}>No cars are for sale right now.</div>
      ) : (
        data.listings.map((l) => (
          <div
            key={l.id}
            style={{ ...card, display: "flex", alignItems: "center", gap: 8, padding: "7px 8px", opacity: l.mine ? 0.85 : 1 }}
          >
            <span style={plateStyle}>{l.plate}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#f7efdb", lineHeight: 1.25 }}>
                {l.name}
                <span style={{ fontWeight: 400, color: MUTED }}> · {l.year}</span>
              </div>
              <div style={{ fontSize: 10, color: MUTED, lineHeight: 1.35 }}>
                {l.speed} mph · Boot {l.boot} · {l.city} ·{" "}
                <span style={{ color: l.damage >= 35 ? "#e0584f" : l.damage > 0 ? "#e0a24f" : MUTED }}>{l.damage}% dmg</span> ·{" "}
                <span style={{ color: heatColour(l.zone) }}>{l.zone === "red" ? "hot" : l.zone === "amber" ? "warm" : "cool"}</span> ·{" "}
                {l.seller}
              </div>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0, display: "grid", gap: 3, justifyItems: "end" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: GOLD }}>{gbp(l.price)}</div>
              {l.mine ? (
                <button type="button" style={busy ? pillOff : pillQuiet} disabled={busy} onClick={() => act({ action: "remove", id: l.id })}>
                  Remove
                </button>
              ) : (
                <button type="button" style={busy ? pillOff : pill} disabled={busy} onClick={() => act({ action: "buy", id: l.id })}>
                  Buy
                </button>
              )}
            </div>
          </div>
        ))
      )}

      {data.pages > 1 && (
        <div style={pagerRow}>
          <button type="button" style={page <= 1 ? pillOff : pillQuiet} disabled={page <= 1} onClick={() => load(page - 1)}>
            ‹ Previous
          </button>
          <span>
            Page {page} of {data.pages}
          </span>
          <button type="button" style={page >= data.pages ? pillOff : pillQuiet} disabled={page >= data.pages} onClick={() => load(page + 1)}>
            Next ›
          </button>
        </div>
      )}

      <p style={footnote}>
        Cheapest first. To sell a car, tick it on the Cars tab of your Character panel, set a price and press Market. {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} cars at once.
      </p>
    </div>
  );
}
