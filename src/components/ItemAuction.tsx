"use client";

import { card, footnote, GOLD, gbp, MUTED, pagerRow, pill, pillOff, pillQuiet, priceBox } from "@/components/auctionStyles";
import { useCallback, useEffect, useState } from "react";

type Listing = {
  id: string;
  name: string;
  kind: string;
  stat: string;
  strength: number;
  condition: number;
  seller: string;
  price: number;
  mine: boolean;
};

type Sellable = { type: string; name: string; kind: string; stat: string; strength: number; condition: number };

type Data = {
  money: number;
  feePercent: number;
  maxListings: number;
  page: number;
  pages: number;
  listings: Listing[];
  sellable: Sellable[];
};

const digits = (v: string) => v.replace(/\D/g, "");
const kindLabel = (k: string) => (k === "gun" ? "Weapon" : "Protection");
const condColour = (c: number) => (c < 40 ? "#e0584f" : c < 80 ? "#e0a24f" : MUTED);

// Guns and protection for sale between players. Sell from the box at the top of this tab.
export default function ItemAuction({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [page, setPage] = useState(1);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  const load = useCallback(
    async (p: number) => {
      try {
        const r = await fetch(`/api/marketplace/items?page=${p}`, { cache: "no-store" });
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
      const r = await fetch("/api/marketplace/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok && typeof j.money === "number") onCash(j.money);
      if (r.ok && payload.action === "list") setPrices((p) => ({ ...p, [String(payload.type)]: "" }));
      await load(page);
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p className="flavour">Loading…</p>;

  return (
    <div>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: MUTED }}>Cash on hand</span>
        <strong style={{ color: GOLD }}>{gbp(data.money)}</strong>
      </div>

      {message && <div style={{ ...card, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>}

      <div style={card}>
        <div style={{ marginBottom: 6, color: MUTED }}>Sell one of your items</div>
        {data.sellable.length === 0 ? (
          <div style={{ color: "#7d7663", fontSize: 11, lineHeight: 1.4 }}>
            You have nothing to sell. Guns and protection you are wearing can&apos;t be sold: take them off in the Character panel first.
          </div>
        ) : (
          data.sellable.map((s, k) => (
            <div key={s.type} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 0", borderTop: k ? "1px solid #2a3a30" : 0 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#f7efdb", lineHeight: 1.25 }}>{s.name}</div>
                <div style={{ fontSize: 10, color: MUTED, lineHeight: 1.35 }}>
                  {kindLabel(s.kind)} · {s.stat} · <span style={{ color: condColour(s.condition) }}>{s.condition}% condition</span>
                </div>
              </div>
              <input
                style={priceBox}
                inputMode="numeric"
                placeholder="Price"
                aria-label={`Price for ${s.name}`}
                value={prices[s.type] ?? ""}
                onChange={(e) => setPrices((p) => ({ ...p, [s.type]: digits(e.target.value) }))}
              />
              <button
                type="button"
                style={busy || !prices[s.type] ? pillOff : pill}
                disabled={busy || !prices[s.type]}
                onClick={() => act({ action: "list", type: s.type, price: Number(prices[s.type]) })}
              >
                List
              </button>
            </div>
          ))
        )}
      </div>

      {data.listings.length === 0 ? (
        <div style={{ ...card, textAlign: "center", color: MUTED, padding: 14 }}>No items are for sale right now.</div>
      ) : (
        data.listings.map((l) => (
          <div key={l.id} style={{ ...card, display: "flex", alignItems: "center", gap: 8, padding: "7px 8px", opacity: l.mine ? 0.85 : 1 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#f7efdb", lineHeight: 1.25 }}>{l.name}</div>
              <div style={{ fontSize: 10, color: MUTED, lineHeight: 1.35 }}>
                {kindLabel(l.kind)} · {l.stat}
                {l.strength > 0 ? ` · Str ${l.strength}` : ""} · <span style={{ color: condColour(l.condition) }}>{l.condition}% condition</span> · {l.seller}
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
        Cheapest first. Guns and protection only, one of each kind per player. {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} items at once. Guns need the buyer&apos;s Strength to match.
      </p>
    </div>
  );
}
