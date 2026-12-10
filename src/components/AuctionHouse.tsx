"use client";

// The Auction House: players sell cars and items to each other. This one file holds the page, the
// Cars tab and the Items tab. Cars are put up from the Cars tab of the Character panel; items are
// put up from the Items tab here.

import { GameImage } from "@/components/GameImage";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

// The look shared by the Auction House tabs: the same dark-green cards and gold pills as the Bullet Factory.
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const MUTED = "#c9bfa6";
const GOLD = "#e4c04d";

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
  height: 24,
  padding: "0 12px",
  borderRadius: 999,
  border: "1px solid #b0904a",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  color: "#f7efdb",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer",
  flexShrink: 0
};
const pillQuiet: CSSProperties = { ...pill, border: "1px solid #3d4a41", background: "#1a221e", color: MUTED };
const pillOff: CSSProperties = { ...pill, border: "1px solid #3d4a41", background: "#1a221e", color: "#7d7663", cursor: "default" };

const priceBox: CSSProperties = {
  height: 24,
  width: 92,
  boxSizing: "border-box",
  padding: "0 8px",
  borderRadius: 8,
  border: "1px solid #46534a",
  background: "#18211c",
  color: "#f6eedb",
  fontSize: 16,
  fontFamily: "inherit"
};

const plateStyle: CSSProperties = {
  display: "inline-block",
  padding: "0 5px",
  background: "linear-gradient(180deg, #f1ecd8, #d9d3bb)",
  color: "#141414",
  border: "1px solid #141414",
  borderRadius: 3,
  fontFamily: "Georgia, serif",
  fontWeight: 700,
  fontSize: 10,
  letterSpacing: 1,
  lineHeight: "15px",
  whiteSpace: "nowrap",
  boxShadow: "0 1px 2px rgba(0,0,0,0.5)"
};

const pagerRow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, fontSize: 12, color: MUTED };
const footnote: CSSProperties = { margin: "8px 4px 0", fontSize: 10, color: "#7d7663", textAlign: "center", lineHeight: 1.45 };

type CarListingRow = {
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

type CarData = {
  money: number;
  feePercent: number;
  maxListings: number;
  page: number;
  pages: number;
  listings: CarListingRow[];
};

const heatColour = (z: string) => (z === "red" ? "#e0584f" : z === "amber" ? "#e0a24f" : "#6fcf6f");

// Every car for sale is one line: plate, name, stats, seller and price. Cars are put up for sale from
// the Cars tab of the Character panel.
function CarsTab({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<CarData | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  const load = useCallback(
    async (p: number) => {
      try {
        const r = await fetch(`/api/marketplace/cars?page=${p}`, { cache: "no-store" });
        if (!r.ok) return;
        const d: CarData = await r.json();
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

type ItemListingRow = {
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

type ItemSellable = { type: string; name: string; kind: string; stat: string; strength: number; condition: number };

type ItemData = {
  money: number;
  feePercent: number;
  maxListings: number;
  page: number;
  pages: number;
  listings: ItemListingRow[];
  sellable: ItemSellable[];
};

const digits = (v: string) => v.replace(/\D/g, "");
const kindLabel = (k: string) => (k === "gun" ? "Weapon" : "Protection");
const condColour = (c: number) => (c < 40 ? "#e0584f" : c < 80 ? "#e0a24f" : MUTED);

// Guns and protection for sale between players. Sell from the box at the top of this tab.
function ItemsTab({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<ItemData | null>(null);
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
        const d: ItemData = await r.json();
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

const TABS = ["Cars", "Items"] as const;
type Tab = (typeof TABS)[number];

const tabStyle = (on: boolean): CSSProperties => ({
  flex: 1,
  height: 28,
  borderRadius: 999,
  border: on ? "1px solid #e4c04d" : "1px solid #3d4a41",
  background: on ? "linear-gradient(180deg, #8a7038, #4d3d1c)" : "#1a221e",
  color: on ? "#f7efdb" : "#a89f86",
  fontFamily: "Georgia, serif",
  fontSize: 12,
  cursor: "pointer"
});

// The Auction House: players sell cars and items to each other. Cars are put up from the Cars tab of
// the Character panel; items are put up from the Items tab here.
export default function AuctionHouse({ onCash }: { onCash: (money: number) => void }) {
  const [tab, setTab] = useState<Tab>("Cars");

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
        Auction House
      </div>
      <div style={{ borderRadius: "0 0 10px 10px", overflow: "hidden", border: "1px solid #3d4a41", borderTop: "none", boxShadow: "0 2px 6px rgba(0,0,0,0.45)" }}>
        <div style={{ margin: "0 -1px -1px" }}>
          <GameImage slot="banners/auction-house" width="calc(100% + 2px)" ratio={1150 / 300} bare />
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        {TABS.map((t) => (
          <button key={t} type="button" style={tabStyle(tab === t)} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Cars" ? <CarsTab onCash={onCash} /> : <ItemsTab onCash={onCash} />}
    </div>
  );
}
