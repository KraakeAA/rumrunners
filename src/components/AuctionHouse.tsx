"use client";

// The Auction House: players sell cars and found items (witness statements, and later rings and the like) to each other.
// Guns, protection and garage space come from the Store and can't be traded. This one file holds the page, the Cars and
// Items tabs (fixed prices) and the Live Auction tab (one lot at a time, with bidding). Cars are put up from the Cars tab
// of the Character panel; found items from the Items tab there. Every lot is a small gallery card: a spotlit picture, the number
// plate (cars), a lot number, the details and the price.

import { GameImage } from "@/components/GameImage";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { commas } from "@/lib/commas";

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
// Cash or gold: the seller picks which when they list, and the whole sale is in it.
const money = (n: number, c?: string) => (c === "gold" ? `${n.toLocaleString("en-GB")} gold` : gbp(n));

// A small Cash / Gold switch for the sell boxes.
function CurrencyPick({ value, onChange }: { value: "cash" | "gold"; onChange: (c: "cash" | "gold") => void }) {
  return (
    <span style={{ display: "inline-flex", gap: 3, flexShrink: 0 }}>
      {(["cash", "gold"] as const).map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          style={{ height: 24, padding: "0 8px", borderRadius: 999, border: value === c ? "1px solid #e4c04d" : "1px solid #3d4a41", background: value === c ? "rgba(138,112,56,0.55)" : "#1a221e", color: value === c ? "#f7efdb" : "#8f8873", fontFamily: "Georgia, serif", fontSize: 11, cursor: "pointer" }}
        >
          {c === "cash" ? "£ Cash" : "Gold"}
        </button>
      ))}
    </span>
  );
}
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
        borderRadius: 8,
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
    currency,
  action
}: {
  lot: number;
  mine: boolean;
  tag?: ReactNode;
  stage: ReactNode;
  children: ReactNode;
  price: number;
  currency?: string;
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
          height: 84,
          display: "grid",
          placeItems: "center",
          background:
            "radial-gradient(ellipse at 50% 18%, rgba(255,226,150,0.30), rgba(255,226,150,0) 62%), linear-gradient(180deg, #161d19, #0b100d)"
        }}
      >
        <div style={{ position: "absolute", left: "10%", right: "10%", bottom: 7, height: 6, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(0,0,0,0.65), rgba(0,0,0,0) 70%)" }} />
        {/* The car sits below the strip that holds the Lot number and tags, so nothing is written over it. */}
        <div style={{ position: "absolute", left: 0, right: 0, top: 17, bottom: 8, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>{stage}</div>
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
          <div style={{ fontFamily: "Georgia, serif", fontSize: 13, fontWeight: 700, color: GOLD, textAlign: "center", textShadow: "0 1px 2px #000", marginBottom: 3 }}>{money(price, currency)}</div>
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
  currency: string;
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

function useAuction<T extends { page: number; money: number }>(url: string, onCash: (money: number) => void, extra = "") {
  const [data, setData] = useState<T | null>(null);
  const [page, setPage] = useState(1);
    const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);

  const load = useCallback(
    async (p: number) => {
      try {
        const r = await fetch(`${url}?page=${p}${extra}`, { cache: "no-store" });
        if (!r.ok) return;
        const d: T = await r.json();
        setData(d);
        setPage(d.page);
        onCash(d.money);
      } catch {
        /* keep what is on screen */
      }
    },
    [url, onCash, extra]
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

function CashBar({ message, good }: { message: string; good: boolean }) {
  return (
    <>
      {message && <div style={{ ...card, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>}
    </>
  );
}

// Every car for sale is a lot with its picture and its number plate. Cars are put up for sale from
// the Cars tab of the Character panel.
// The search box and the sort buttons on the Cars tab (used by the app version too).
function useCarFilter() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"low" | "high" | "new">("low");
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);
  const query = `${q ? `&q=${encodeURIComponent(q)}` : ""}${sort !== "low" ? `&sort=${sort}` : ""}`;
  return { text, setText, sort, setSort, query, searching: q !== "" };
}

function CarsTab({ onCash }: { onCash: (money: number) => void }) {
  const filter = useCarFilter();
  const { data, page, busy, message, good, load, act } = useAuction<CarData>("/api/marketplace/cars", onCash, filter.query);

  if (!data) return <p className="flavour">Loading…</p>;

  return (
    <div>
      <CashBar message={message} good={good} />

        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8, alignItems: "center" }}>
        <input
          style={{ ...priceBox, flex: "1 1 100%", minWidth: 0, width: "100%", height: 30, textAlign: "left", padding: "0 10px" }}
          placeholder="Find a car: make, model, plate, city, seller"
          aria-label="Find a car"
          value={filter.text}
          onChange={(e) => filter.setText(e.target.value)}
        />
        {(["low", "high", "new"] as const).map((o) => (
            <button key={o} type="button" style={{ ...(filter.sort === o ? pill : pillQuiet), height: 26, flex: 1, padding: 0 }} onClick={() => filter.setSort(o)}>
            {o === "low" ? "Cheapest" : o === "high" ? "Dearest" : "Newest"}
          </button>
        ))}
      </div>

      {data.listings.length === 0 ? (
        <div style={{ ...card, textAlign: "center", color: MUTED, padding: 14 }}>{filter.searching ? "No cars match that." : "No cars are for sale right now."}</div>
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
                  style={{ position: "absolute", left: "50%", top: 7, marginLeft: -3.5, width: 7, height: 7, borderRadius: "50%", background: heatColour(l.zone), boxShadow: `0 0 5px ${heatColour(l.zone)}` }}
                />
              }
              price={l.price}
              currency={l.currency}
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
        To sell a car, open the Cars page, choose the car and press List. {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} cars at once. Listing costs 1% (at least £50). Only green (cool) cars can be listed, and a car you buy arrives amber, so fit a new plate.
      </p>
    </div>
  );
}

const digits = (v: string) => v.replace(/\D/g, "");


type ItemListingRow = {
  id: string;
  kind: string;
  name: string;
  line: string;
  state: string;
  seller: string;
  price: number;
  currency: string;
  mine: boolean;
};

type ItemData = {
  money: number;
  feePercent: number;
  maxListings: number;
  page: number;
  pages: number;
  listings: ItemListingRow[];
};
// A roulette wheel drawn in code (there is no roulette emoji).
function RouletteArt({ size }: { size: number }) {
  const slots = 12;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.6))" }}>
      <circle cx="50" cy="50" r="48" fill="#5a3a1a" stroke="#b0904a" strokeWidth="2" />
      <circle cx="50" cy="50" r="40" fill="#1b1209" />
      {Array.from({ length: slots }).map((_, i) => {
        const a0 = ((i * 360) / slots - 90) * (Math.PI / 180);
        const a1 = (((i + 1) * 360) / slots - 90) * (Math.PI / 180);
        const pt = (r: number, a: number) => `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`;
        return <path key={i} d={`M${pt(18, a0)} L${pt(38, a0)} A38 38 0 0 1 ${pt(38, a1)} L${pt(18, a1)} A18 18 0 0 0 ${pt(18, a0)} Z`} fill={i === 0 ? "#2e8b4a" : i % 2 ? "#b3342a" : "#15110c"} stroke="#d9c58a" strokeWidth="0.6" />;
      })}
      <circle cx="50" cy="50" r="16" fill="#8a7038" stroke="#e4c04d" strokeWidth="1" />
      <circle cx="50" cy="50" r="4" fill="#f1e3b8" />
      <circle cx="68" cy="30" r="2.6" fill="#f7efdb" />
    </svg>
  );
}

// Which casino game a lot is, worked out from its name, for the picture file public/images/auction/casino-<game>.webp.
const casinoGameOf = (name: string) => {
  const n = name.toLowerCase();
  return n.includes("roulette") ? "roulette" : n.includes("blackjack") ? "blackjack" : n.includes("keno") ? "keno" : n.includes("race") ? "racetrack" : n.includes("poker") || n.includes("jacks") ? "poker" : n.includes("slot") ? "slots" : "";
};

// The picture for a found item or property. A casino uses its own picture, and a bullet factory uses bullet-factory.webp; until it is uploaded, a drawn or emoji stand-in shows.
function ItemArt({ size, kind, name }: { size: number; kind?: string; name?: string }) {
  const [bad, setBad] = useState(false);
  const game = kind === "casino" ? casinoGameOf(name ?? "") : kind === "factory" ? "factory" : "";
  if (game && !bad) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={game === "factory" ? "/images/auction/bullet-factory.webp" : `/images/auction/casino-${game}.webp`}
        alt={name ?? "Property"}
        onError={() => setBad(true)}
        style={{ display: "block", width: "96%", height: "100%", maxHeight: size * 1.6, objectFit: "contain", filter: "drop-shadow(0 6px 5px rgba(0,0,0,0.6))" }}
      />
    );
  }
  if (game === "roulette") return <RouletteArt size={size} />;
  const icon = kind === "casino" ? (game === "blackjack" || game === "poker" ? "🃏" : game === "keno" ? "🎱" : game === "racetrack" ? "🏇" : "🎰") : kind === "factory" ? "🏭" : "📜";
  return <span style={{ fontSize: size, lineHeight: 1, filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.6))" }}>{icon}</span>;
}

// Found items for sale between players (witness statements for now). They are put up from the Items tab of your Character panel.
function ItemsTab({ onCash }: { onCash: (money: number) => void }) {
  const { data, page, busy, message, good, load, act } = useAuction<ItemData>("/api/marketplace/items", onCash);
  if (!data) return <p className="flavour">Loading…</p>;

  return (
    <div>
      <CashBar message={message} good={good} />

      {data.listings.length === 0 ? (
        <div style={{ ...card, textAlign: "center", color: MUTED, padding: 14 }}>No items are for sale right now.</div>
      ) : (
        <div style={grid}>
          {data.listings.map((l, k) => (
            <Lot
              key={l.id}
              lot={(page - 1) * PER_PAGE + k + 1}
              mine={l.mine}
              stage={<ItemArt size={34} />}
              price={l.price}
              currency={l.currency}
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
                {l.line}
                <br />
                <span style={{ color: l.state === "Opened" ? "#e0a24f" : "#6fcf6f" }}>{l.state}</span>
              </div>
              <div style={lotBy}>by {l.seller}</div>
            </Lot>
          ))}
        </div>
      )}

      <Pager page={page} pages={data.pages} load={load} />

      <p style={footnote}>
        Cheapest first. To sell an item, pick it in the Items tab of your Character panel, set a price and press Market (or Auction). {data.feePercent}% of every sale is taken as tax. Up to {data.maxListings} items at once. Listing costs 1% (at least £50). A closed statement hides who did it until the buyer opens it.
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
const INTRO_MS = 9_000; // matches the server: the result is announced, then the next lot is introduced
const SLIDE_AT = 5_000; // the next lot starts to slide in this long after the introduction begins
const SLIDE_MS = 4_000; // and takes this long to cross the room

type LiveLot = {
  id: string;
  number?: number;
  kind: "car" | "item";
  name: string;
  seller: string;
  mine: boolean;
  currency?: string;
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
  line?: string;
  state?: string;
};

type LiveResult = { id: string; kind: string; name: string; price: number; currency?: string; winner: string | null; seller: string; at: number };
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
  sellableProperties?: { kind: string; id: string; name: string; line: string; state: string }[];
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
          `Sold! The ${last.name} goes to ${last.winner} for ${money(last.price, last.currency)}. A pleasure, sir.`,
          `Gone! ${money(last.price, last.currency)} to ${last.winner} for the ${last.name}. Hammer down.`,
          `Knocked down to ${last.winner} at ${money(last.price, last.currency)}. Splendid.`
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
      return `Lot ${lot.number}, gentlemen: a ${lot.year} ${lot.name}, plate ${lot.plate}, ${state}. Consigned by ${lot.seller}. Opening at ${money(lot.startPrice, lot.currency)}.`;
    }
    if (lot.type === "casino" || lot.type === "factory") {
      return `Lot ${lot.number}, gentlemen, a property: the ${lot.name.toLowerCase()} in ${lot.line}. ${lot.state}. It changes hands empty, and it is yours to fill. Consigned by ${lot.seller}. Opening at ${money(lot.startPrice, lot.currency)}.`;
    }
    return `Lot ${lot.number}: a ${lot.name.toLowerCase()}, ${lot.state?.toLowerCase()}, taken at the scene: ${lot.line}. Consigned by ${lot.seller}. Opening at ${money(lot.startPrice, lot.currency)}.`;
  }
  if (t >= end) return "The hammer is coming down...";

  const left = end - t;
  if (lot.bids === 0) {
    if (left <= TWICE_MS) return `Last chance at ${money(lot.startPrice, lot.currency)}... going twice...`;
    if (left <= ONCE_MS) return `Come now, who'll give me ${money(lot.startPrice, lot.currency)}? Going once...`;
    return pickOf([`Who'll start me at ${money(lot.startPrice, lot.currency)}? Don't be shy.`, `${money(lot.startPrice, lot.currency)} to open. Surely someone...`], lot.id);
  }
  const who = lot.iAmTop ? "you, sir" : (lot.bidder ?? "the gentleman");
  if (left <= TWICE_MS) return `Going twice... ${money(lot.bid, lot.currency)} to ${who}.`;
  if (left <= ONCE_MS) return `Going once at ${money(lot.bid, lot.currency)}, to ${who}...`;
  return pickOf(
    [`${money(lot.bid, lot.currency)} from ${who}! Do I hear ${money(lot.minBid, lot.currency)}?`, `${money(lot.bid, lot.currency)} to ${who}. Who'll go ${money(lot.minBid, lot.currency)}?`, `We have ${money(lot.bid, lot.currency)}. ${money(lot.minBid, lot.currency)}, anyone?`],
    lot.id + lot.bids
  );
}
// Mr Pennington's portrait, used only when there is no picture of the room yet.
function Portrait() {
  return (
    <div
      style={{
        width: 54,
        height: 54,
        borderRadius: "50%",
        border: "2px solid #b0904a",
        boxShadow: "0 0 10px rgba(228,192,77,0.3), 0 2px 6px rgba(0,0,0,0.6)",
        background: "linear-gradient(180deg, #8a7038, #3d2f14)",
        display: "grid",
        placeItems: "center"
      }}
    >
      <span style={{ fontFamily: "Georgia, serif", fontWeight: 700, fontSize: 18, color: "#f7efdb" }}>MP</span>
    </div>
  );
}

// A plain showroom, drawn in code, until the picture of the real one is added: panelled walls,
// a polished floor, a pool of light in the middle and the auctioneer's rostrum.
function PlainRoom() {
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(255,226,160,0.42), rgba(0,0,0,0) 46%), linear-gradient(180deg, #2b2016 0%, #3b2c1d 38%, #1b130d 39%, #3a2a1b 62%, #120c07 100%)"
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: "38%", background: "repeating-linear-gradient(90deg, rgba(0,0,0,0.0) 0, rgba(0,0,0,0.0) 22px, rgba(0,0,0,0.28) 23px, rgba(0,0,0,0) 25px)" }} />
      <div style={{ position: "absolute", left: "8%", width: "20%", top: "6%", height: "26%", border: "2px solid #6b4a2a", background: "linear-gradient(180deg, rgba(180,200,210,0.22), rgba(60,70,80,0.1))" }} />
      <div style={{ position: "absolute", right: "8%", width: "20%", top: "6%", height: "26%", border: "2px solid #6b4a2a", background: "linear-gradient(180deg, rgba(180,200,210,0.22), rgba(60,70,80,0.1))" }} />
      <div style={{ position: "absolute", left: "42%", width: "16%", top: "30%", height: "11%", borderRadius: 3, background: "linear-gradient(180deg, #7a5a34, #2c1c0e)", border: "1px solid #8a7038" }} />
      <div style={{ position: "absolute", left: "calc(50% - 27px)", top: "17%" }}>
        <Portrait />
      </div>
      <div style={{ position: "absolute", left: "26%", width: "48%", top: "56%", height: "6%", borderRadius: "50%", background: "radial-gradient(ellipse, rgba(255,226,160,0.55), rgba(255,226,160,0) 72%)" }} />
    </>
  );
}

// The lot glides in from the right while it is being introduced, and stays put once it is there.
// If you arrive part-way through it is simply already in place.
function Slide({ enter, children }: { enter: boolean; children: ReactNode }) {
  const born = useRef(enter);
  const [on, setOn] = useState(enter);
  useEffect(() => {
    if (enter) setOn(true);
  }, [enter]);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        transform: on ? "translateX(0)" : "translateX(140%)",
        opacity: on ? 1 : 0,
        transition: born.current ? "none" : `transform ${SLIDE_MS}ms cubic-bezier(0.22, 0.7, 0.25, 1), opacity 1400ms ease-out`
      }}
    >
      {children}
    </div>
  );
}

// The auction showroom, filling the screen: Mr Pennington at his rostrum, the pool of light in the middle where
// each lot appears, his patter in a speech bubble at the top, and the controls laid over the bottom.
// The picture is public/images/auction/room.webp, a tall one (4:5). Nothing on the page needs scrolling.
const SCENE_OFFSET = 170; // how much of the screen the game's own header, the title and the tabs take up

function Scene({ speech, cur, enter, children }: { speech: string; cur: LiveLot | null; enter: boolean; children: ReactNode }) {
  const [noRoom, setNoRoom] = useState(false);
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: `clamp(460px, calc(100dvh - ${SCENE_OFFSET}px), 780px)`,
        minHeight: 460,
        marginTop: 8,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        borderRadius: 12,
        border: "1px solid #b0904a",
        boxShadow: "0 2px 10px rgba(0,0,0,0.6)",
        background: "#0b0805"
              }}
    >
      {noRoom ? (
        <PlainRoom />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/images/auction/room.webp"
          alt="The auction room"
          onError={() => setNoRoom(true)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 35%" }}
        />
      )}

      {/* The stage: whatever room is left above the controls. The lot stands at the foot of it, clear of the writing. */}
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <div style={{ position: "absolute", left: "12%", right: "12%", bottom: 4, height: "clamp(96px, 46%, 190px)" }}>
          <div style={{ position: "absolute", left: "6%", right: "6%", bottom: 0, height: "46%", borderRadius: "50%", background: "radial-gradient(ellipse, rgba(255,226,160,0.5), rgba(255,226,160,0) 70%)" }} />
          {cur && (
                  <Slide key={cur.id} enter={enter}>
              <LotArt lot={cur} size={104} />
            </Slide>
          )}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 8,
          right: 8,
          top: 8,
          padding: "5px 9px 6px",
          borderRadius: 10,
          border: "1px solid #8a7038",
          background: "rgba(20,15,8,0.86)",
          boxShadow: "0 2px 8px rgba(0,0,0,0.6)"
        }}
      >
        <span style={{ position: "absolute", left: "48%", bottom: -6, width: 10, height: 10, transform: "rotate(45deg)", background: "rgba(20,15,8,0.95)", borderRight: "1px solid #8a7038", borderBottom: "1px solid #8a7038" }} />
        <div style={{ fontSize: 8, letterSpacing: 1.5, textTransform: "uppercase", color: "#b0904a", marginBottom: 1 }}>Mr Pennington, auctioneer</div>
        <div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 12, lineHeight: 1.3, color: "#f1e3b8" }}>“{speech}”</div>
      </div>

      {children}
    </div>
  );
}

// The picture for a lot: the car, or the gun or protection.
function LotArt({ lot, size }: { lot: LiveLot; size: number }) {
  if (lot.kind === "car") return <CarArt carKey={lot.key ?? ""} name={lot.name} />;
  return <ItemArt size={size} kind={lot.type} name={lot.name} />;
}

// Money for a small button: £1.2k, £3.4m.
const shortGbp = (n: number, c?: string) => {
  const short = n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(2)}m` : n >= 10_000 ? `${+(n / 1000).toFixed(1)}k` : n.toLocaleString("en-GB");
    return c === "gold" ? `${short} gold` : n >= 10_000 ? `£${short}` : gbp(n);
};
// Round a quick-bid amount up so it reads as a tidy number.
const niceUp = (n: number) => {
  const step = n >= 1_000_000 ? 10_000 : n >= 100_000 ? 1000 : n >= 10_000 ? 100 : n >= 1000 ? 10 : 1;
  return Math.ceil(n / step) * step;
};

// The big gold bid button, and the small row of quick-bid buttons under it.
const mainBtn = (on: boolean, leading: boolean): CSSProperties => ({
  width: "100%",
  height: 38,
  marginTop: 6,
  borderRadius: 10,
  border: on ? "1px solid #f0d27a" : "1px solid #3d4a41",
  background: on ? "linear-gradient(180deg, #e8c85c, #a98228)" : "#1a221e",
  color: on ? "#1d1606" : leading ? "#7fe08f" : "#7d7663",
  fontFamily: "Georgia, serif",
  fontSize: 16,
  fontWeight: 700,
  letterSpacing: 0.3,
  boxShadow: on ? "0 2px 8px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.35)" : "none",
  cursor: on ? "pointer" : "default"
});
const chipBtn = (on: boolean, active: boolean): CSSProperties => ({
  height: 32,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 0,
  padding: 0,
  borderRadius: 8,
  border: active ? "1px solid #e4c04d" : on ? "1px solid #8a7038" : "1px solid #2f3a33",
  background: active ? "rgba(138,112,56,0.45)" : on ? "rgba(20,15,8,0.75)" : "#141b17",
  color: on ? "#f1e3b8" : "#6b6553",
  fontFamily: "Georgia, serif",
  fontSize: 11,
  fontWeight: 700,
  lineHeight: 1.15,
  cursor: on ? "pointer" : "default"
});
function LiveTab({ onCash }: { onCash: (money: number) => void }) {
  const [data, setData] = useState<LiveData | null>(null);
  const [skew, setSkew] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [good, setGood] = useState(false);
  const [custom, setCustom] = useState("");
  const [sheet, setSheet] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [lotCur, setLotCur] = useState<"cash" | "gold">("cash");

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
  const enter = !!cur && t >= start - INTRO_MS + SLIDE_AT;
  const hot = open && left <= ONCE_MS;
  const bar = open ? Math.max(0, Math.min(1, left / LOT_MS)) : 0;
  const barColour = left <= TWICE_MS ? "#e0584f" : left <= ONCE_MS ? "#e0a24f" : "#6fcf6f";
  const bidNow = (amount: number) => act({ action: "bid", id: cur?.id, amount });
  const canBid = !busy && open && !!cur && !cur.iAmTop;
  const basePrice = cur ? (cur.bids === 0 ? cur.startPrice : cur.bid) : 0;
  const quick = cur
    ? [10, 25, 50].map((p) => ({ label: `+${p}%`, amount: Math.max(cur.minBid, niceUp(basePrice * (1 + p / 100))) }))
    : [];
    const details =
    !cur ? null : cur.kind === "car" ? (
      <>
        {cur.year} · {cur.speed} mph · Boot {cur.boot} · {cur.city} ·{" "}
        <span style={{ color: (cur.damage ?? 0) >= 35 ? "#e0584f" : (cur.damage ?? 0) > 0 ? "#e0a24f" : MUTED }}>{cur.damage}% damage</span> ·{" "}
        <span style={{ color: heatColour(cur.zone ?? "green") }}>{heatWord(cur.zone ?? "green")}</span>
      </>
    ) : (
      <>
        {cur.line} · <span style={{ color: cur.type === "casino" || cur.type === "factory" ? "#e4c04d" : cur.state === "Opened" ? "#e0a24f" : "#6fcf6f" }}>{cur.state}</span>
      </>
    );

  const rowTop = (i: number): CSSProperties => ({ display: "flex", alignItems: "center", gap: 7, padding: "5px 0", borderTop: i ? "1px solid #2a3a30" : 0 });
  const thumb: CSSProperties = { width: 44, height: 34, flexShrink: 0, borderRadius: 6, display: "grid", placeItems: "center", overflow: "hidden", background: "radial-gradient(circle at 50% 30%, rgba(255,226,150,0.2), #0b100d 75%)", border: "1px solid #2a3a30" };
  const heading: CSSProperties = { margin: "10px 0 4px", fontFamily: "Georgia, serif", fontSize: 13, color: "#f7efdb" };

  return (
    <Scene speech={auctioneerSays(data, t)} cur={cur} enter={enter}>
      {/* The controls, laid over the bottom of the room */}
      <div
        style={{
          position: "relative",
          padding: "10px 10px 8px",
          background: "linear-gradient(180deg, rgba(8,6,4,0.7), rgba(8,6,4,0.97) 40%)"
        }}
      >
        {message && <div style={{ marginBottom: 4, textAlign: "center", fontSize: 11, color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>}

        {cur ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <span style={{ minWidth: 0, fontFamily: "Georgia, serif", fontWeight: 700, fontSize: 14, color: "#f7efdb", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {cur.number ? `Lot ${cur.number} · ` : ""}
                {cur.name}
                {cur.mine ? " · yours" : ""}
              </span>
              <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: hot ? "#ffd48a" : MUTED }}>
                {introducing ? `Opens in ${secs(start - t)}s` : open ? `${phase} · ${clockOf(left)}` : "Hammer down"}
              </span>
            </div>
            <div style={{ marginTop: 1, fontSize: 10, color: MUTED, lineHeight: 1.35, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{details}</div>

            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 8, marginTop: 3 }}>
              <div style={{ minWidth: 0 }}>
                {cur.kind === "car" && <Plate text={cur.plate ?? ""} />}
                <div style={{ fontSize: 9, color: "#8f8873", fontStyle: "italic" }}>Consigned by {cur.seller}</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 8, letterSpacing: 1.5, textTransform: "uppercase", color: MUTED }}>
                  {cur.bids === 0 ? "Opening bid" : cur.iAmTop ? "Top bid · you" : `Top bid · ${cur.bidder}`}
                  {cur.bids > 0 ? ` · ${cur.bids}` : ""}
                </div>
                <div style={{ fontFamily: "Georgia, serif", fontSize: 24, fontWeight: 700, color: GOLD, textShadow: "0 1px 3px #000", lineHeight: 1.05 }}>{money(cur.bids === 0 ? cur.startPrice : cur.bid, cur.currency)}</div>
              </div>
            </div>

            <div style={{ height: 4, marginTop: 5, borderRadius: 2, background: "#0b100d", border: "1px solid #2a3a30", overflow: "hidden" }}>
              <div style={{ width: `${bar * 100}%`, height: "100%", background: barColour, transition: "width 0.25s linear" }} />
            </div>

            {cur.mine ? (
              <div style={{ marginTop: 6, textAlign: "center", fontSize: 11, color: MUTED }}>Your lot is on the block. Sit tight.</div>
            ) : (
              <>
                <button type="button" disabled={canBid ? false : true} onClick={() => bidNow(cur.minBid)} style={mainBtn(canBid, cur.iAmTop)}>
                  {cur.iAmTop ? "You are leading" : !open ? "Bidding opens soon" : `Bid ${money(cur.minBid, cur.currency)}`}
                </button>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 5, marginTop: 5 }}>
                  {quick.map((q) => (
                    <button key={q.label} type="button" disabled={!canBid} onClick={() => bidNow(q.amount)} style={chipBtn(canBid, false)}>
                      <span style={{ fontSize: 8, letterSpacing: 0.5, opacity: 0.8 }}>{q.label}</span>
                      <span>{shortGbp(q.amount, cur.currency)}</span>
                    </button>
                  ))}
                  <button type="button" onClick={() => setShowCustom(!showCustom)} style={chipBtn(true, showCustom)}>
                    <span style={{ fontSize: 8, letterSpacing: 0.5, opacity: 0.8 }}>{showCustom ? "Close" : "Your"}</span>
                    <span>Own bid</span>
                                      </button>
                </div>
                {showCustom && (
                  <div style={{ display: "flex", gap: 5, marginTop: 5 }}>
                    <input style={{ ...priceBox, flex: 1, width: "auto", height: 30, borderRadius: 8 }} inputMode="numeric" placeholder="Enter your bid" aria-label="Your own bid" value={commas(custom)} onChange={(e) => setCustom(digits(e.target.value))} />
                    <button
                      type="button"
                      disabled={!canBid || !custom}
                      style={{ ...mainBtn(canBid && !!custom, false), width: 84, height: 30, fontSize: 13 }}
                                            onClick={async () => {
                        const ok = await bidNow(Number(custom));
                        if (ok) setCustom("");
                      }}
                    >
                      Raise
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <div style={{ textAlign: "center", fontSize: 12, color: MUTED }}>Nothing is on the block.</div>
        )}

        <button type="button" style={{ ...pillQuiet, width: "100%", height: 24, marginTop: 6, fontSize: 11 }} onClick={() => setSheet(true)}>
          Queue{data.queueTotal > 0 ? ` (${data.queueTotal})` : ""} · Recent · Sell a lot
        </button>
      </div>
            {/* The queue, the results and the sell box, in a panel over the room */}
      {sheet && (
        <div style={{ position: "absolute", inset: 0, overflowY: "auto", padding: "10px 10px 14px", background: "rgba(10,8,5,0.97)", WebkitOverflowScrolling: "touch" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontFamily: "Georgia, serif", fontSize: 15, color: "#f7efdb" }}>The auction queue</span>
            <button type="button" style={{ ...pill, height: 26 }} onClick={() => setSheet(false)}>
              Back to the room
            </button>
          </div>
          {message && <div style={{ ...card, textAlign: "center", color: good ? "#7fe08f" : "#f09a8c" }}>{message}</div>}

          <div style={heading}>Up next{data.queueTotal > 0 ? ` (${data.queueTotal})` : ""}</div>
          {data.queue.length === 0 ? (
            <div style={{ color: "#7d7663", fontSize: 11 }}>Nothing is waiting.</div>
          ) : (
            data.queue.map((q, k) => (
              <div key={q.id} style={rowTop(k)}>
                <div style={thumb}>
                  <LotArt lot={q} size={28} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: "#f7efdb", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{q.name}</div>
                  <div style={{ fontSize: 9, color: MUTED }}>
                    Opens {money(q.startPrice, q.currency)} · {q.seller}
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

          {data.recent.length > 0 && (
            <>
              <div style={heading}>Recent lots</div>
              {data.recent.map((r, k) => (
                <div key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "3px 0", borderTop: k ? "1px solid #2a3a30" : 0, fontSize: 10 }}>
                  <span style={{ color: "#f1e8d3", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</span>
                  <span style={{ color: r.winner ? GOLD : "#7d7663", flexShrink: 0 }}>{r.winner ? `${money(r.price, r.currency)} · ${r.winner}` : "Passed"}</span>
                </div>
              ))}
            </>
          )}

          <div style={{ ...heading, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <span>Put a lot up</span>
            <CurrencyPick value={lotCur} onChange={setLotCur} />
          </div>
          {data.sellableCars.length === 0 ? (
            <div style={{ color: "#7d7663", fontSize: 11, lineHeight: 1.4 }}>
              You have no cars to sell. Cars in your garage, equipped, starred, too hot (amber or red) or carrying booze can&apos;t be sold. Found items go up from the Items tab of your Character panel (press Auction).
            </div>
          ) : (
            <>
              <div style={{ marginBottom: 2, fontSize: 10, color: MUTED }}>Set an opening price. Bidding starts there. A 1% listing fee (at least £50) is paid now.</div>
              {data.sellableCars.map((c, k) => {
                const id = `car:${c.id}`;
                return (
                  <div key={id} style={rowTop(k)}>
                    <div style={thumb}>
                      <CarArt carKey={c.key} name={c.name} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "#f7efdb", lineHeight: 1.2 }}>{c.name}</div>
                      <div style={{ fontSize: 9, color: MUTED }}>
                        {c.plate} · {c.city} · {c.damage}%
                      </div>
                    </div>
                    <input style={priceBox} inputMode="numeric" placeholder={lotCur === "gold" ? "Opening gold" : "Opening £"} aria-label={`Opening price for ${c.name}`} value={commas(prices[id] ?? "")} onChange={(e) => setPrices((p) => ({ ...p, [id]: digits(e.target.value) }))} />
                    <button
                      type="button"
                      style={busy || !prices[id] ? pillOff : pill}
                      disabled={busy || !prices[id]}
                      onClick={async () => {
                        const ok = await act({ action: "list", kind: "car", carId: c.id, price: Number(prices[id]), currency: lotCur });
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

          {(data.sellableProperties ?? []).length > 0 && (
            <>
              <div style={{ ...heading, marginTop: 8 }}>Properties</div>
              <div style={{ marginBottom: 2, fontSize: 10, color: MUTED }}>
                Casinos and bullet factories sell here only. A property is shut while it is held. When it sells, the chips or bullets inside come back to you, and the buyer gets it empty. If it doesn&apos;t sell it reopens as it was.
              </div>
              {(data.sellableProperties ?? []).map((p, k) => {
                const id = `prop:${p.kind}:${p.id}`;
                return (
                  <div key={id} style={rowTop(k)}>
                    <div style={{ ...thumb, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <ItemArt size={22} kind={p.kind} name={p.name} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "#f7efdb", lineHeight: 1.2 }}>{p.name}</div>
                      <div style={{ fontSize: 9, color: MUTED }}>
                        {p.line} · {p.state}
                      </div>
                    </div>
                    <input style={priceBox} inputMode="numeric" placeholder={lotCur === "gold" ? "Opening gold" : "Opening £"} aria-label={`Opening price for ${p.name} in ${p.line}`} value={commas(prices[id] ?? "")} onChange={(e) => setPrices((q) => ({ ...q, [id]: digits(e.target.value) }))} />
                    <button
                      type="button"
                      style={busy || !prices[id] ? pillOff : pill}
                      disabled={busy || !prices[id]}
                      onClick={async () => {
                        const ok = await act({ action: "list", kind: "item", itemKind: p.kind, itemId: p.id, price: Number(prices[id]), currency: lotCur });
                        if (ok) setPrices((q) => ({ ...q, [id]: "" }));
                      }}
                    >
                      Put up
                    </button>
                  </div>
                );
              })}
            </>
          )}

          <p style={footnote}>
            Lots go up one at a time, in the order they are queued. Each bid has to beat the last by 5%, and a bid in the last 20 seconds adds time. Your cash is held while you lead and comes straight back if you are outbid. {data.feePercent}% of every sale is taken as tax. A lot already on the block can&apos;t be taken back. Up to {data.maxLots} lots at once.
          </p>
        </div>
      )}
    </Scene>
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
  // The gavel icon and the new-lot banner ask for the Live Auction tab, whether this page is already open or not.
  useEffect(() => {
    const go = () => {
      try {
        if (sessionStorage.getItem("rr-auction-live") !== "1") return;
        sessionStorage.removeItem("rr-auction-live");
      } catch {
        return;
      }
      setTab("Live Auction");
    };
    go();
    window.addEventListener("rr-auction-live", go);
    return () => window.removeEventListener("rr-auction-live", go);
  }, []);
  // The Live Auction fills the screen, so the banner is left off it.
  const live = tab === "Live Auction";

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
          borderRadius: live ? 10 : "10px 10px 0 0",
          border: "1px solid #b0904a",
          borderBottom: live ? "1px solid #b0904a" : "none"
        }}
      >
        Auction House
      </div>
      {!live && (
        <div style={{ borderRadius: "0 0 10px 10px", overflow: "hidden", border: "1px solid #3d4a41", borderTop: "none", boxShadow: "0 2px 6px rgba(0,0,0,0.45)" }}>
          <div style={{ margin: "0 -1px -1px" }}>
            <GameImage slot="banners/auction-house" width="calc(100% + 2px)" ratio={1150 / 300} bare />
                      </div>
        </div>
      )}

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

// Shared with the app version of this page (AuctionApp.tsx).
export { useCarFilter, CarArt, ItemArt, LotArt, Plate, Slide, auctioneerSays, clockOf, digits, heatColour, heatWord, money, niceUp, secs, shortGbp, useAuction, LOT_MS, ONCE_MS, TWICE_MS, INTRO_MS, SLIDE_AT, PER_PAGE };
export type { CarData, ItemData, LiveData };
