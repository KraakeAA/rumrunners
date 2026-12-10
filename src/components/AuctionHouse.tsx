"use client";

// The Auction House: players sell cars and items to each other. This one file holds the page, the
// Cars tab and the Items tab. Cars are put up from the Cars tab of the Character panel; items are
// put up from the Items tab here. Every lot is a small gallery card: a spotlit picture, the number
// plate (cars), a lot number, the details and the price.

import { GameImage } from "@/components/GameImage";
import ItemIcon from "@/components/ItemIcon";
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const MUTED = "#c9bfa6";
const GOLD = "#e4c04d";
const PER_PAGE = 15;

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
const wide: CSSProperties = { width: "100%", height: 28 };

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

const pagerRow: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontSize: 12, color: MUTED };
const footnote: CSSProperties = { margin: "10px 4px 0", fontSize: 10, color: "#7d7663", textAlign: "center", lineHeight: 1.45 };
const grid: CSSProperties = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 };

// A British number plate: black with raised cream letters and a pale rim.
function Plate({ text }: { text: string }) {
  return (
    <span
      style={{
        display: "inline-block",
        maxWidth: "100%",
        boxSizing: "border-box",
        padding: "1px 9px 2px",
        borderRadius: 3,
        background: "linear-gradient(180deg, #1c1c1a, #0b0b0a)",
        border: "2px solid #d9d3bb",
        color: "#f4eed8",
        fontFamily: "Georgia, 'Times New Roman', serif",
        fontWeight: 700,
        fontSize: 13,
        letterSpacing: 2,
        lineHeight: "17px",
        whiteSpace: "nowrap",
        textShadow: "0 1px 0 #000, 0 -1px 0 rgba(255,255,255,0.18)",
        boxShadow: "0 2px 5px rgba(0,0,0,0.65), inset 0 0 0 1px #000"
      }}
    >
      {text}
    </span>
  );
}

// The car picture: public/images/cars/<car key>.webp (or .png).
function CarArt({ carKey, name }: { carKey: string; name: string }) {
  const [attempt, setAttempt] = useState(0);
  const files = [`${carKey}.webp`, `${carKey}.png`];
  if (attempt >= files.length) {
    return <div style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: "#7d765f", textAlign: "center", padding: "0 6px" }}>{name}</div>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/cars/${files[attempt]}`}
      alt={name}
      onError={() => setAttempt((a) => a + 1)}
      style={{ display: "block", width: "92%", height: "100%", objectFit: "contain", filter: "drop-shadow(0 6px 5px rgba(0,0,0,0.6))" }}
    />
  );
}

// One lot: a spotlit stage for the picture, then the details, then the price and the button.
function Lot({
  lot,
  mine,
  tag,
  stage,
  children,
  price,
  action
}: {
  lot: number;
  mine: boolean;
  tag?: ReactNode;
  stage: ReactNode;
  children: ReactNode;
  price: number;
  action: ReactNode;
}) {
  return (
    <div
      style={{
        position: "relative",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        borderRadius: 12,
        border: mine ? "1px solid #b0904a" : "1px solid #3d4a41",
        background: "linear-gradient(180deg, #1f2b25, #121915)",
        boxShadow: mine ? "0 0 10px rgba(228,192,77,0.25), 0 2px 8px rgba(0,0,0,0.5)" : "0 2px 8px rgba(0,0,0,0.5)"
      }}
    >
      <div
        style={{
          position: "relative",
          height: 98,
          display: "grid",
          placeItems: "center",
          background:
            "radial-gradient(ellipse at 50% 18%, rgba(255,226,150,0.30), rgba(255,226,150,0) 62%), linear-gradient(180deg, #161d19, #0b100d)"
        }}
      >
        <div style={{ position: "absolute", left: "10%", right: "10%", bottom: 10, height: 8, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(0,0,0,0.65), rgba(0,0,0,0) 70%)" }} />
        <div style={{ position: "relative", width: "100%", height: "100%", display: "grid", placeItems: "center", paddingTop: 6 }}>{stage}</div>
        <span
          style={{
            position: "absolute",
            left: 6,
            top: 6,
            padding: "1px 7px",
            borderRadius: 999,
            border: "1px solid #8a7038",
            background: "rgba(10,12,9,0.8)",
            color: "#e8cf86",
            fontFamily: "Georgia, serif",
            fontSize: 9,
            letterSpacing: 1.5,
            textTransform: "uppercase"
          }}
        >
          Lot {lot}
        </span>
        {mine && (
          <span style={{ position: "absolute", right: 6, top: 6, padding: "1px 7px", borderRadius: 999, background: "linear-gradient(180deg, #e6c460, #a98228)", color: "#1d1606", fontSize: 9, fontWeight: 700, letterSpacing: 1 }}>
            YOURS
          </span>
        )}
        {tag}
      </div>
      <div style={{ height: 1, background: "linear-gradient(90deg, transparent, #b0904a, transparent)" }} />
      <div style={{ padding: "7px 8px 8px", display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
        {children}
        <div style={{ marginTop: "auto", paddingTop: 4 }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 17, fontWeight: 700, color: GOLD, textAlign: "center", textShadow: "0 1px 2px #000", marginBottom: 5 }}>{gbp(price)}</div>
          {action}
        </div>
      </div>
    </div>
  );
}

const lotName: CSSProperties = { fontFamily: "Georgia, serif", fontSize: 13, fontWeight: 700, color: "#f7efdb", lineHeight: 1.2, textAlign: "center" };
const lotLine: CSSProperties = { fontSize: 10, color: MUTED, lineHeight: 1.4, textAlign: "center" };

type CarListingRow = {
  id: string;
  key: string;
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
const heatWord = (z: string) => (z === "red" ? "Hot" : z === "amber" ? "Warm" : "Cool");

function useAuction<T extends { page: number; money: number }>(url: string, onCash: (money: number) => void) {
  const [data, setData] = useState<T | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  const load = useCallback(
    async (p: number) => {
      try {
        const r = await fetch(`${url}?page=${p}`, { cache: "no-store" });
        if (!r.ok) return;
        const d: T = await r.json();
        setData(d);
        setPage(d.page);
        onCash(d.money);
      } catch {
        /* keep what is on screen */
      }
    },
    [url, onCash]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  async function act(payload: Record<string, unknown>) {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    let ok = false;
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      ok = r.ok;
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
    return ok;
  }

  return { data, page, busy, message, good, load, act };
}

function Pager({ page, pages, load }: { page: number; pages: number; load: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div style={pagerRow}>
      <button type="button" style={page <= 1 ? pillOff : pillQuiet} disabled={page <= 1} onClick={() => load(page - 1)}>
        ‹ Previous
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button type="button" style={page >= pages ? pillOff : pillQuiet} disabled={page >= pages} onClick={() => load(page + 1)}>
        Next ›
      </button>
    </div>
  );
}

function CashBar({ money, message, good }: { money: number; message: string; good: boolean }) {
  return (
    <>
      <div style={{ ...card, display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span style={{ color: MUTED }}>Cash on hand</span>
        <strong style={{ color: GOLD }}>{gbp(money)}</strong>
      </div>
      {message && <div style={{ ...card, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>}
    </>
  );
}

// Every car for sale is a lot with its picture and its number plate. Cars are put up for sale from
// the Cars tab of the Character panel.
function CarsTab({ onCash }: { onCash: (money: number) => void }) {
  const { data, page, busy, message, good, load, act } = useAuction<CarData>("/api/marketplace/cars", onCash);

  if (!data) return <p className="flavour">Loading…</p>;

  return (
    <div>
      <CashBar money={data.money} message={message} good={good} />

      {data.listings.length === 0 ? (
        <div style={{ ...card, textAlign: "center", color: MUTED, padding: 14 }}>No cars are for sale right now.</div>
      ) : (
        <div style={grid}>
          {data.listings.map((l, k) => (
            <Lot
              key={l.id}
              lot={(page - 1) * PER_PAGE + k + 1}
              mine={l.mine}
              stage={<CarArt carKey={l.key} name={l.name} />}
              tag={
                <span style={{ position: "absolute", right: l.mine ? 52 : 6, top: 6, padding: "1px 6px", borderRadius: 999, background: "rgba(10,12,9,0.8)", border: `1px solid ${heatColour(l.zone)}`, color: heatColour(l.zone), fontSize: 9, letterSpacing: 1, textTransform: "uppercase" }}>
                  {heatWord(l.zone)}
                </span>
              }
              price={l.price}
              action={
                l.mine ? (
                  <button type="button" style={{ ...(busy ? pillOff : pillQuiet), ...wide }} disabled={busy} onClick={() => act({ action: "remove", id: l.id })}>
                    Remove
                  </button>
                ) : (
                  <button type="button" style={{ ...(busy ? pillOff : pill), ...wide }} disabled={busy} onClick={() => act({ action: "buy", id: l.id })}>
                    Buy now
                  </button>
                )
              }
            >
              <div style={{ textAlign: "center" }}>
                <Plate text={l.plate} />
              </div>
              <div style={lotName}>
                {l.name}
                <span style={{ fontWeight: 400, color: MUTED, fontSize: 10 }}> · {l.year}</span>
              </div>
              <div style={lotLine}>
                {l.speed} mph · Boot {l.boot}
                <br />
                {l.city} · <span style={{ color: l.damage >= 35 ? "#e0584f" : l.damage > 0 ? "#e0a24f" : MUTED }}>{l.damage}% damage</span>
              </div>
              <div style={{ ...lotLine, color: "#8f8873", fontStyle: "italic" }}>Consigned by {l.seller}</div>
            </Lot>
          ))}
        </div>
      )}

      <Pager page={page} pages={data.pages} load={load} />

      <p style={footnote}>
        Cheapest first. To sell a car, tick it on the Cars tab of your Character panel, set a price and press Market. {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} cars at once.
      </p>
    </div>
  );
}

type ItemListingRow = {
  id: string;
  type: string;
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
const condColour = (c: number) => (c < 40 ? "#e0584f" : c < 80 ? "#e0a24f" : "#6fcf6f");

function Condition({ value }: { value: number }) {
  return (
    <div title={`${value}% condition`} style={{ margin: "2px auto 0", width: "70%" }}>
      <div style={{ height: 4, borderRadius: 2, background: "#0b100d", border: "1px solid #2a3a30", overflow: "hidden" }}>
        <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: "100%", background: condColour(value) }} />
      </div>
      <div style={{ fontSize: 9, color: MUTED, textAlign: "center", marginTop: 1 }}>{value}% condition</div>
    </div>
  );
}

// Guns and protection for sale between players. Sell from the box at the top of this tab.
function ItemsTab({ onCash }: { onCash: (money: number) => void }) {
  const { data, page, busy, message, good, load, act } = useAuction<ItemData>("/api/marketplace/items", onCash);
  const [prices, setPrices] = useState<Record<string, string>>({});

  if (!data) return <p className="flavour">Loading…</p>;

  return (
    <div>
      <CashBar money={data.money} message={message} good={good} />

      <div style={card}>
        <div style={{ marginBottom: 4, fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb" }}>Consign an item</div>
        {data.sellable.length === 0 ? (
          <div style={{ color: "#7d7663", fontSize: 11, lineHeight: 1.4 }}>
            You have nothing to sell. Guns and protection you are wearing can&apos;t be sold: take them off in the Character panel first.
          </div>
        ) : (
          data.sellable.map((s, k) => (
            <div key={s.type} style={{ display: "flex", alignItems: "center", gap: 7, padding: "5px 0", borderTop: k ? "1px solid #2a3a30" : 0 }}>
              <div style={{ width: 38, height: 38, borderRadius: 8, display: "grid", placeItems: "center", background: "radial-gradient(circle at 50% 30%, rgba(255,226,150,0.22), #0b100d 75%)", border: "1px solid #2a3a30", flexShrink: 0 }}>
                <ItemIcon typeKey={s.type} size={32} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#f7efdb", lineHeight: 1.25 }}>{s.name}</div>
                <div style={{ fontSize: 10, color: MUTED, lineHeight: 1.35 }}>
                  {s.stat} · <span style={{ color: condColour(s.condition) }}>{s.condition}%</span>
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
                onClick={async () => {
                  const ok = await act({ action: "list", type: s.type, price: Number(prices[s.type]) });
                  if (ok) setPrices((p) => ({ ...p, [s.type]: "" }));
                }}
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
        <div style={grid}>
          {data.listings.map((l, k) => (
            <Lot
              key={l.id}
              lot={(page - 1) * PER_PAGE + k + 1}
              mine={l.mine}
              stage={
                <ItemIcon
                  typeKey={l.type}
                  size={84}
                  fallback={<div style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: "#7d765f", textAlign: "center", padding: "0 6px" }}>{l.name}</div>}
                />
              }
              price={l.price}
              action={
                l.mine ? (
                  <button type="button" style={{ ...(busy ? pillOff : pillQuiet), ...wide }} disabled={busy} onClick={() => act({ action: "remove", id: l.id })}>
                    Remove
                  </button>
                ) : (
                  <button type="button" style={{ ...(busy ? pillOff : pill), ...wide }} disabled={busy} onClick={() => act({ action: "buy", id: l.id })}>
                    Buy now
                  </button>
                )
              }
            >
              <div style={lotName}>{l.name}</div>
              <div style={lotLine}>
                {kindLabel(l.kind)} · {l.stat}
                {l.strength > 0 ? ` · Str ${l.strength}` : ""}
              </div>
              <Condition value={l.condition} />
              <div style={{ ...lotLine, color: "#8f8873", fontStyle: "italic" }}>Consigned by {l.seller}</div>
            </Lot>
          ))}
        </div>
      )}

      <Pager page={page} pages={data.pages} load={load} />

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
