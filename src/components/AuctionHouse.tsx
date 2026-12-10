"use client";

// The Auction House: players sell cars and items to each other. This one file holds the page, the
// Cars and Items tabs (fixed prices) and the Live Auction tab (one lot at a time, with bidding). Cars
// are put up from the Cars tab of the Character panel; items are put up from the Items tab here. Every
// lot is a small gallery card: a spotlit picture, the number plate (cars), a lot number, the details
// and the price.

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
const wide: CSSProperties = { width: "100%", height: 22, padding: 0, fontSize: 11 };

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
const grid: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, marginTop: 8 };

// A British number plate: black with raised cream letters and a pale rim.
function Plate({ text }: { text: string }) {
  return (
    <span
      style={{
        display: "inline-block",
        maxWidth: "100%",
        boxSizing: "border-box",
        padding: "0 5px 1px",
        borderRadius: 2,
        background: "linear-gradient(180deg, #1c1c1a, #0b0b0a)",
        border: "1.5px solid #d9d3bb",
        color: "#f4eed8",
        fontFamily: "Georgia, 'Times New Roman', serif",
        fontWeight: 700,
        fontSize: 10,
        letterSpacing: 1,
        lineHeight: "13px",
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
      style={{ display: "block", width: "96%", height: "100%", objectFit: "contain", filter: "drop-shadow(0 6px 5px rgba(0,0,0,0.6))" }}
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
          height: 66,
          display: "grid",
          placeItems: "center",
          background:
            "radial-gradient(ellipse at 50% 18%, rgba(255,226,150,0.30), rgba(255,226,150,0) 62%), linear-gradient(180deg, #161d19, #0b100d)"
        }}
      >
        <div style={{ position: "absolute", left: "10%", right: "10%", bottom: 7, height: 6, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(0,0,0,0.65), rgba(0,0,0,0) 70%)" }} />
        <div style={{ position: "relative", width: "100%", height: "100%", display: "grid", placeItems: "center", paddingTop: 4 }}>{stage}</div>
        <span
          style={{
            position: "absolute",
            left: 4,
            top: 4,
            padding: "0 5px",
            borderRadius: 999,
            border: "1px solid #8a7038",
            background: "rgba(10,12,9,0.8)",
            color: "#e8cf86",
            fontFamily: "Georgia, serif",
            fontSize: 8,
            letterSpacing: 1,
            textTransform: "uppercase"
          }}
        >
          Lot {lot}
        </span>
        {mine && (
          <span style={{ position: "absolute", right: 4, top: 4, padding: "0 5px", borderRadius: 999, background: "linear-gradient(180deg, #e6c460, #a98228)", color: "#1d1606", fontSize: 8, fontWeight: 700, letterSpacing: 1 }}>
            YOURS
          </span>
        )}
        {tag}
      </div>
      <div style={{ height: 1, background: "linear-gradient(90deg, transparent, #b0904a, transparent)" }} />
      <div style={{ padding: "5px 5px 6px", display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
        {children}
        <div style={{ marginTop: "auto", paddingTop: 3 }}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 13, fontWeight: 700, color: GOLD, textAlign: "center", textShadow: "0 1px 2px #000", marginBottom: 3 }}>{gbp(price)}</div>
          {action}
        </div>
      </div>
    </div>
  );
}

const lotName: CSSProperties = { fontFamily: "Georgia, serif", fontSize: 11, fontWeight: 700, color: "#f7efdb", lineHeight: 1.15, textAlign: "center" };
const lotLine: CSSProperties = { fontSize: 9, color: MUTED, lineHeight: 1.3, textAlign: "center" };
const lotBy: CSSProperties = { fontSize: 8, color: "#8f8873", fontStyle: "italic", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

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

// The result of the last action (bought, listed, removed, or why it failed).
function CashBar({ message, good }: { message: string; good: boolean }) {
  if (!message) return null;
  return <div style={{ ...card, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>;
}

// Every car for sale is a lot with its picture and its number plate. Cars are put up for sale from
// the Cars tab of the Character panel.
function CarsTab({ onCash }: { onCash: (money: number) => void }) {
  const { data, page, busy, message, good, load, act } = useAuction<CarData>("/api/marketplace/cars", onCash);

  if (!data) return <p className="flavour">Loading…</p>;

  return (
    <div>
      <CashBar message={message} good={good} />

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
                <span
                  title={`${heatWord(l.zone)} heat`}
                  style={{ position: "absolute", right: 5, bottom: 5, width: 7, height: 7, borderRadius: "50%", background: heatColour(l.zone), boxShadow: `0 0 5px ${heatColour(l.zone)}` }}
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
              <div style={{ textAlign: "center" }}>
                <Plate text={l.plate} />
              </div>
              <div style={lotName}>{l.name}</div>
              <div style={lotLine}>
                {l.year} · {l.speed} mph
                <br />
                Boot {l.boot} · {l.city}
                <br />
                <span style={{ color: l.damage >= 35 ? "#e0584f" : l.damage > 0 ? "#e0a24f" : MUTED }}>{l.damage}% damage</span>
                <br />
                <span style={{ color: heatColour(l.zone) }}>{heatWord(l.zone)}</span>
              </div>
              <div style={lotBy}>by {l.seller}</div>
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
    <div title={`${value}% condition`} style={{ margin: "1px auto 0", width: "80%" }}>
      <div style={{ height: 3, borderRadius: 2, background: "#0b100d", border: "1px solid #2a3a30", overflow: "hidden" }}>
        <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: "100%", background: condColour(value) }} />
      </div>
      <div style={{ fontSize: 8, color: MUTED, textAlign: "center", marginTop: 1 }}>{value}%</div>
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
      <CashBar message={message} good={good} />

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
                  size={52}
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
                {kindLabel(l.kind)}
                <br />
                {l.stat}
                {l.strength > 0 ? ` · Str ${l.strength}` : ""}
              </div>
              <Condition value={l.condition} />
              <div style={lotBy}>by {l.seller}</div>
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

// ---------------------------------------------------------------------------------------------
// The live auction: one lot on the block at a time, with Mr Pennington calling it.
// ---------------------------------------------------------------------------------------------

const LOT_MS = 60_000; // bidding on a fresh lot (the server decides; this only scales the timer bar)
const ONCE_MS = 15_000;
const TWICE_MS = 7_000;
const RESULT_MS = 5_000; // how long the result of the last lot is announced

type LiveLot = {
  id: string;
  kind: "car" | "item";
  name: string;
  seller: string;
  mine: boolean;
  startPrice: number;
  bid: number;
  bids: number;
  bidder: string | null;
  iAmTop: boolean;
  minBid: number;
  startsAt: number | null;
  endsAt: number | null;
  key?: string;
  year?: number;
  speed?: number;
  boot?: number;
  plate?: string;
  damage?: number;
  city?: string;
  zone?: string;
  type?: string;
  itemKind?: string;
  stat?: string;
  strength?: number;
  condition?: number;
};

type LiveResult = { id: string; kind: string; name: string; price: number; winner: string | null; seller: string; at: number };
type LiveCar = { id: string; key: string; name: string; plate: string; damage: number; city: string };

type LiveData = {
  money: number;
  now: number;
  feePercent: number;
  maxLots: number;
  current: LiveLot | null;
  queue: LiveLot[];
  queueTotal: number;
  recent: LiveResult[];
  sellableCars: LiveCar[];
  sellableItems: ItemSellable[];
};

const hashOf = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};
const pickOf = (lines: string[], seed: string) => lines[hashOf(seed) % lines.length];
const secs = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
const clockOf = (ms: number) => `${Math.floor(secs(ms) / 60)}:${String(secs(ms) % 60).padStart(2, "0")}`;

// What Mr Pennington says, worked out from where the auction stands. `t` is the server's time.
function auctioneerSays(d: LiveData, t: number): string {
  const lot = d.current;
  const last = d.recent[0];

  if (last && t - last.at < RESULT_MS) {
    if (last.winner) {
      return pickOf(
        [
          `Sold! The ${last.name} goes to ${last.winner} for ${gbp(last.price)}. A pleasure, sir.`,
          `Gone! ${gbp(last.price)} to ${last.winner} for the ${last.name}. Hammer down.`,
          `Knocked down to ${last.winner} at ${gbp(last.price)}. Splendid.`
        ],
        last.id
      );
    }
    return pickOf([`No takers for the ${last.name}. Passed. A shame.`, `Nothing doing on the ${last.name}. We move along.`], last.id);
  }

  if (!lot) return "The room is quiet. Put something on the block and I shall warm the gavel.";

  const start = lot.startsAt ?? 0;
  const end = lot.endsAt ?? 0;

  if (t < start) {
    if (lot.kind === "car") {
      const state = lot.damage === 0 ? "not a scratch on her" : `${lot.damage}% knocked about`;
      return `Gentlemen, the next lot: a ${lot.year} ${lot.name}, plate ${lot.plate}, ${state}. Consigned by ${lot.seller}. Opening at ${gbp(lot.startPrice)}.`;
    }
    return `Next, a ${lot.name}, ${lot.condition}% condition, consigned by ${lot.seller}. ${lot.stat}. Opening at ${gbp(lot.startPrice)}.`;
  }
  if (t >= end) return "The hammer is coming down...";

  const left = end - t;
  if (lot.bids === 0) {
    if (left <= TWICE_MS) return `Last chance at ${gbp(lot.startPrice)}... going twice...`;
    if (left <= ONCE_MS) return `Come now, who'll give me ${gbp(lot.startPrice)}? Going once...`;
    return pickOf([`Who'll start me at ${gbp(lot.startPrice)}? Don't be shy.`, `${gbp(lot.startPrice)} to open. Surely someone...`], lot.id);
  }
  const who = lot.iAmTop ? "you, sir" : (lot.bidder ?? "the gentleman");
  if (left <= TWICE_MS) return `Going twice... ${gbp(lot.bid)} to ${who}.`;
  if (left <= ONCE_MS) return `Going once at ${gbp(lot.bid)}, to ${who}...`;
  return pickOf(
    [`${gbp(lot.bid)} from ${who}! Do I hear ${gbp(lot.minBid)}?`, `${gbp(lot.bid)} to ${who}. Who'll go ${gbp(lot.minBid)}?`, `We have ${gbp(lot.bid)}. ${gbp(lot.minBid)}, anyone?`],
    lot.id + lot.bids
  );
}

// Mr Pennington's portrait: public/images/auction/auctioneer.webp. Until it is there he is a monogram.
function Portrait() {
  const [missing, setMissing] = useState(false);
  return (
    <div
      style={{
        width: 54,
        height: 54,
        flexShrink: 0,
        borderRadius: "50%",
        overflow: "hidden",
        border: "2px solid #b0904a",
        boxShadow: "0 0 10px rgba(228,192,77,0.3), 0 2px 6px rgba(0,0,0,0.6)",
        background: "linear-gradient(180deg, #8a7038, #3d2f14)",
        display: "grid",
        placeItems: "center"
      }}
    >
      {missing ? (
        <span style={{ fontFamily: "Georgia, serif", fontWeight: 700, fontSize: 18, color: "#f7efdb" }}>MP</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/images/auction/auctioneer.webp" alt="Mr Pennington" onError={() => setMissing(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      )}
    </div>
  );
}

// The picture for a lot: the car, or the gun or protection.
function LotArt({ lot, size }: { lot: LiveLot; size: number }) {
  if (lot.kind === "car") return <CarArt carKey={lot.key ?? ""} name={lot.name} />;
  return (
    <ItemIcon
      typeKey={lot.type ?? ""}
      size={size}
      fallback={<div style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: "#7d765f", textAlign: "center", padding: "0 6px" }}>{lot.name}</div>}
    />
  );
}

function LiveTab({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<LiveData | null>(null);
  const [skew, setSkew] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [custom, setCustom] = useState("");
  const [consign, setConsign] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const r = await fetch("/api/auction", { cache: "no-store" });
      if (!r.ok) return;
      const d: LiveData = await r.json();
      setData(d);
      setSkew(d.now - Date.now());
      onCash(d.money);
    } catch {
      /* keep what is on screen */
    }
  }, [onCash]);

  useEffect(() => {
    load();
    const i = setInterval(load, 2000);
    return () => clearInterval(i);
  }, [load]);

  useEffect(() => {
    const i = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(i);
  }, []);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 7000);
    return () => clearTimeout(t);
  }, [message]);

  async function act(payload: Record<string, unknown>) {
    if (busy) return false;
    setBusy(true);
    let ok = false;
    try {
      const r = await fetch("/api/auction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const j = await r.json().catch(() => ({}));
      ok = r.ok;
      setGood(r.ok);
      setMessage(r.ok ? String(j.message ?? "Done.") : String(j.error ?? "That did not work."));
      if (r.ok && typeof j.money === "number") onCash(j.money);
      await load();
    } catch {
      setGood(false);
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
    return ok;
  }

  if (!data) return <p className="flavour">Loading…</p>;

  const t = clock + skew;
  const cur = data.current;
  const start = cur?.startsAt ?? 0;
  const end = cur?.endsAt ?? 0;
  const introducing = !!cur && t < start;
  const open = !!cur && t >= start && t < end;
  const left = end - t;
  const phase = !cur ? "" : introducing ? "Next lot" : !open ? "Hammer down" : left <= TWICE_MS ? "Going twice" : left <= ONCE_MS ? "Going once" : "Bidding open";
  const hot = open && left <= ONCE_MS;
  const bar = open ? Math.max(0, Math.min(1, left / LOT_MS)) : 0;
  const barColour = left <= TWICE_MS ? "#e0584f" : left <= ONCE_MS ? "#e0a24f" : "#6fcf6f";
  const bidNow = (amount: number) => act({ action: "bid", id: cur?.id, amount });

  return (
    <div>
      {/* Mr Pennington */}
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 10 }}>
        <Portrait />
        <div
          style={{
            position: "relative",
            flex: 1,
            minWidth: 0,
            minHeight: 62,
            boxSizing: "border-box",
            padding: "6px 10px 8px",
            borderRadius: 10,
            border: "1px solid #8a7038",
            background: "linear-gradient(180deg, #2a2417, #1b170e)",
            boxShadow: "0 2px 6px rgba(0,0,0,0.45)"
          }}
        >
          <span style={{ position: "absolute", left: -6, top: 18, width: 10, height: 10, transform: "rotate(45deg)", background: "#2a2417", borderLeft: "1px solid #8a7038", borderBottom: "1px solid #8a7038" }} />
          <div style={{ fontSize: 8, letterSpacing: 1.5, textTransform: "uppercase", color: "#b0904a", marginBottom: 2 }}>Mr Pennington, auctioneer</div>
          <div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 12, lineHeight: 1.35, color: "#f1e3b8" }}>“{auctioneerSays(data, t)}”</div>
        </div>
      </div>

      {message && <div style={{ ...card, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>}

      {/* The block */}
      {cur ? (
        <div
          style={{
            marginTop: 8,
            overflow: "hidden",
            borderRadius: 12,
            border: hot ? "1px solid #e0a24f" : "1px solid #b0904a",
            background: "linear-gradient(180deg, #1f2b25, #121915)",
            boxShadow: hot ? "0 0 14px rgba(224,162,79,0.4), 0 2px 8px rgba(0,0,0,0.5)" : "0 2px 8px rgba(0,0,0,0.5)"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 8px", background: "linear-gradient(180deg, #8a7038, #4d3d1c)", fontFamily: "Georgia, serif", fontSize: 11, color: "#f7efdb" }}>
            <span style={{ letterSpacing: 1.5, textTransform: "uppercase", fontSize: 9 }}>On the block</span>
            <span style={{ fontWeight: 700, color: hot ? "#ffe39a" : "#f7efdb", letterSpacing: 1, textTransform: "uppercase", fontSize: 10 }}>{phase}</span>
          </div>

          <div
            style={{
              position: "relative",
              height: 128,
              display: "grid",
              placeItems: "center",
              background: "radial-gradient(ellipse at 50% 12%, rgba(255,226,150,0.38), rgba(255,226,150,0) 66%), linear-gradient(180deg, #161d19, #0b100d)"
            }}
          >
            <div style={{ position: "absolute", left: "16%", right: "16%", bottom: 10, height: 10, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(0,0,0,0.7), rgba(0,0,0,0) 70%)" }} />
            <div style={{ position: "relative", width: "100%", height: "100%", display: "grid", placeItems: "center", paddingTop: 6 }}>
              <LotArt lot={cur} size={104} />
            </div>
            {cur.mine && (
              <span style={{ position: "absolute", right: 6, top: 6, padding: "0 7px", borderRadius: 999, background: "linear-gradient(180deg, #e6c460, #a98228)", color: "#1d1606", fontSize: 9, fontWeight: 700, letterSpacing: 1 }}>YOURS</span>
            )}
          </div>
          <div style={{ height: 1, background: "linear-gradient(90deg, transparent, #b0904a, transparent)" }} />

          <div style={{ padding: "8px 10px 10px", textAlign: "center" }}>
            {cur.kind === "car" && (
              <div style={{ marginBottom: 4 }}>
                <span style={{ display: "inline-block", transform: "scale(1.25)", transformOrigin: "center" }}>
                  <Plate text={cur.plate ?? ""} />
                </span>
              </div>
            )}
            <div style={{ fontFamily: "Georgia, serif", fontSize: 15, fontWeight: 700, color: "#f7efdb", marginTop: cur.kind === "car" ? 6 : 0 }}>
              {cur.name}
              {cur.kind === "car" && <span style={{ fontWeight: 400, color: MUTED, fontSize: 11 }}> · {cur.year}</span>}
            </div>
            <div style={{ fontSize: 10, color: MUTED, lineHeight: 1.4 }}>
              {cur.kind === "car" ? (
                <>
                  {cur.speed} mph · Boot {cur.boot} · {cur.city} · <span style={{ color: (cur.damage ?? 0) >= 35 ? "#e0584f" : (cur.damage ?? 0) > 0 ? "#e0a24f" : MUTED }}>{cur.damage}% damage</span> ·{" "}
                  <span style={{ color: heatColour(cur.zone ?? "green") }}>{heatWord(cur.zone ?? "green")}</span>
                </>
              ) : (
                <>
                  {kindLabel(cur.itemKind ?? "gun")} · {cur.stat}
                  {(cur.strength ?? 0) > 0 ? ` · Str ${cur.strength}` : ""} · <span style={{ color: condColour(cur.condition ?? 100) }}>{cur.condition}% condition</span>
                </>
              )}
            </div>
            <div style={{ fontSize: 9, color: "#8f8873", fontStyle: "italic", marginTop: 2 }}>Consigned by {cur.seller}</div>

            <div style={{ marginTop: 8, fontSize: 9, letterSpacing: 1.5, textTransform: "uppercase", color: MUTED }}>
              {cur.bids === 0 ? "Opening bid" : cur.iAmTop ? "Top bid · you" : `Top bid · ${cur.bidder}`}
            </div>
            <div style={{ fontFamily: "Georgia, serif", fontSize: 26, fontWeight: 700, color: GOLD, textShadow: "0 1px 3px #000", lineHeight: 1.15 }}>{gbp(cur.bids === 0 ? cur.startPrice : cur.bid)}</div>
            <div style={{ fontSize: 9, color: "#8f8873" }}>
              {cur.bids} {cur.bids === 1 ? "bid" : "bids"}
            </div>

            <div style={{ margin: "8px auto 0", maxWidth: 300 }}>
              <div style={{ height: 6, borderRadius: 3, background: "#0b100d", border: "1px solid #2a3a30", overflow: "hidden" }}>
                <div style={{ width: `${bar * 100}%`, height: "100%", background: barColour, transition: "width 0.25s linear" }} />
              </div>
              <div style={{ marginTop: 2, fontSize: 11, color: hot ? "#ffd48a" : MUTED, fontWeight: hot ? 700 : 400 }}>
                {introducing ? `Bidding opens in ${secs(start - t)}s` : open ? clockOf(left) : "Sold or passed"}
              </div>
            </div>

            {cur.mine ? (
              <div style={{ marginTop: 8, fontSize: 11, color: MUTED }}>Your lot is on the block. Sit tight.</div>
            ) : (
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  disabled={busy || !open || cur.iAmTop}
                  onClick={() => bidNow(cur.minBid)}
                  style={{ ...(busy || !open || cur.iAmTop ? pillOff : pill), width: "100%", maxWidth: 300, height: 34, fontSize: 14, ...(cur.iAmTop ? { color: "#7fe08f" } : {}) }}
                >
                  {cur.iAmTop ? "You are leading" : !open ? "Bidding opens soon" : `Bid ${gbp(cur.minBid)}`}
                </button>
                <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 6 }}>
                  <input
                    style={{ ...priceBox, width: 120 }}
                    inputMode="numeric"
                    placeholder="Your own bid"
                    aria-label="Your own bid"
                    value={custom}
                    onChange={(e) => setCustom(digits(e.target.value))}
                  />
                  <button
                    type="button"
                    disabled={busy || !open || !custom}
                    style={busy || !open || !custom ? pillOff : pill}
                    onClick={async () => {
                      const ok = await bidNow(Number(custom));
                      if (ok) setCustom("");
                    }}
                  >
                    Raise
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div style={{ ...card, textAlign: "center", color: MUTED, padding: 16, marginTop: 8 }}>Nothing is on the block.</div>
      )}

      {/* Up next */}
      <div style={{ ...card, marginTop: 8 }}>
        <div style={{ marginBottom: 4, fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb" }}>
          Up next{data.queueTotal > 0 ? ` (${data.queueTotal})` : ""}
        </div>
        {data.queue.length === 0 ? (
          <div style={{ color: "#7d7663", fontSize: 11 }}>Nothing is waiting. Put a lot in the queue below.</div>
        ) : (
          data.queue.map((q, k) => (
            <div key={q.id} style={{ display: "flex", alignItems: "center", gap: 7, padding: "4px 0", borderTop: k ? "1px solid #2a3a30" : 0 }}>
              <div style={{ width: 44, height: 34, flexShrink: 0, borderRadius: 6, display: "grid", placeItems: "center", overflow: "hidden", background: "radial-gradient(circle at 50% 30%, rgba(255,226,150,0.2), #0b100d 75%)", border: "1px solid #2a3a30" }}>
                <LotArt lot={q} size={28} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: "#f7efdb", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{q.name}</div>
                <div style={{ fontSize: 9, color: MUTED }}>
                  Opens {gbp(q.startPrice)} · {q.seller}
                </div>
              </div>
              {q.mine && (
                <button type="button" style={{ ...(busy ? pillOff : pillQuiet), height: 20, padding: "0 9px", fontSize: 10 }} disabled={busy} onClick={() => act({ action: "remove", id: q.id })}>
                  Remove
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Results */}
      {data.recent.length > 0 && (
        <div style={card}>
          <div style={{ marginBottom: 4, fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb" }}>Recent lots</div>
          {data.recent.map((r, k) => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "3px 0", borderTop: k ? "1px solid #2a3a30" : 0, fontSize: 10 }}>
              <span style={{ color: "#f1e8d3", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</span>
              <span style={{ color: r.winner ? GOLD : "#7d7663", flexShrink: 0 }}>{r.winner ? `${gbp(r.price)} · ${r.winner}` : "Passed"}</span>
            </div>
          ))}
        </div>
      )}

      {/* Put a lot in the queue */}
      <button type="button" style={{ ...pillQuiet, width: "100%", height: 28, marginTop: 8 }} onClick={() => setConsign(!consign)}>
        {consign ? "Close" : "Put a lot in the queue"}
      </button>
      {consign && (
        <div style={card}>
          {data.sellableCars.length === 0 && data.sellableItems.length === 0 ? (
            <div style={{ color: "#7d7663", fontSize: 11, lineHeight: 1.4 }}>
              You have nothing to sell. Cars in your garage, equipped, starred or carrying booze can&apos;t be sold, and neither can guns and protection you are wearing.
            </div>
          ) : (
            <>
              <div style={{ marginBottom: 2, fontSize: 10, color: MUTED }}>Set an opening price. Bidding starts there.</div>
              {data.sellableCars.map((c, k) => {
                const id = `car:${c.id}`;
                return (
                  <div key={id} style={{ display: "flex", alignItems: "center", gap: 7, padding: "5px 0", borderTop: k ? "1px solid #2a3a30" : 0 }}>
                    <div style={{ width: 44, height: 34, flexShrink: 0, borderRadius: 6, display: "grid", placeItems: "center", overflow: "hidden", background: "radial-gradient(circle at 50% 30%, rgba(255,226,150,0.2), #0b100d 75%)", border: "1px solid #2a3a30" }}>
                      <CarArt carKey={c.key} name={c.name} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "#f7efdb", lineHeight: 1.2 }}>{c.name}</div>
                      <div style={{ fontSize: 9, color: MUTED }}>
                        {c.plate} · {c.city} · {c.damage}%
                      </div>
                    </div>
                    <input style={priceBox} inputMode="numeric" placeholder="Opening £" aria-label={`Opening price for ${c.name}`} value={prices[id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [id]: digits(e.target.value) }))} />
                    <button
                      type="button"
                      style={busy || !prices[id] ? pillOff : pill}
                      disabled={busy || !prices[id]}
                      onClick={async () => {
                        const ok = await act({ action: "list", kind: "car", carId: c.id, price: Number(prices[id]) });
                        if (ok) setPrices((p) => ({ ...p, [id]: "" }));
                      }}
                    >
                      Put up
                    </button>
                  </div>
                );
              })}
              {data.sellableItems.map((s, k) => {
                const id = `item:${s.type}`;
                return (
                  <div key={id} style={{ display: "flex", alignItems: "center", gap: 7, padding: "5px 0", borderTop: k || data.sellableCars.length ? "1px solid #2a3a30" : 0 }}>
                    <div style={{ width: 44, height: 34, flexShrink: 0, borderRadius: 6, display: "grid", placeItems: "center", background: "radial-gradient(circle at 50% 30%, rgba(255,226,150,0.2), #0b100d 75%)", border: "1px solid #2a3a30" }}>
                      <ItemIcon typeKey={s.type} size={28} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "#f7efdb", lineHeight: 1.2 }}>{s.name}</div>
                      <div style={{ fontSize: 9, color: MUTED }}>
                        {s.stat} · <span style={{ color: condColour(s.condition) }}>{s.condition}%</span>
                      </div>
                    </div>
                    <input style={priceBox} inputMode="numeric" placeholder="Opening £" aria-label={`Opening price for ${s.name}`} value={prices[id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [id]: digits(e.target.value) }))} />
                    <button
                      type="button"
                      style={busy || !prices[id] ? pillOff : pill}
                      disabled={busy || !prices[id]}
                      onClick={async () => {
                        const ok = await act({ action: "list", kind: "item", type: s.type, price: Number(prices[id]) });
                        if (ok) setPrices((p) => ({ ...p, [id]: "" }));
                      }}
                    >
                      Put up
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      <p style={footnote}>
        Lots go up one at a time, in the order they are queued. Each bid has to beat the last by 5%, and a bid in the last 20 seconds adds time. Your cash is held while you lead and comes straight back if you are outbid. {data.feePercent}% of every sale is taken as tax. A lot already on the block can&apos;t be taken back. Up to {data.maxLots} lots at once.
      </p>
    </div>
  );
}

const TABS = ["Cars", "Items", "Live Auction"] as const;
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

      {tab === "Cars" ? <CarsTab onCash={onCash} /> : tab === "Items" ? <ItemsTab onCash={onCash} /> : <LiveTab onCash={onCash} />}
    </div>
  );
}
