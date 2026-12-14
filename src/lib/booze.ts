// Bootlegging: eight kinds of booze. Every booze is cheap in one city and dear in another, so each
// has a route to run. Every player has their own shelf of each booze in each city (it refills slowly),
// prices are the same for everyone, and each city has a booze that spikes on a fixed rotation.
// Pure data, safe for server and browser.

export const PRICES_FLUCTUATE = false;

export const BOOZE_CITIES = ["London", "Birmingham", "Manchester", "Liverpool", "Glasgow"] as const;

// "c" = cheap here, "n" = normal, "d" = dear.
type Band = "c" | "n" | "d";

export type Booze = {
  key: string;
  name: string;
  base: number; // typical price of one crate, £ (times PRICE_SCALE)
  bands: Record<string, Band>;
};

// Each city has one or two booze that are cheap there and one or two that are dear. Everything else is normal.
const CHEAP: Record<string, string[]> = {
  London: ["gin", "stout"],
  Glasgow: ["scotch", "irish"],
  Liverpool: ["rum", "champagne"],
  Birmingham: ["port"],
  Manchester: ["brandy"]
};
const DEAR: Record<string, string[]> = {
  London: ["champagne", "scotch"],
  Glasgow: ["gin", "rum"],
  Liverpool: ["irish"],
  Birmingham: ["stout", "brandy"],
  Manchester: ["port"]
};

// Booze a city does not deal in at all: it can be neither bought nor sold there. Only ever booze that is
// at a normal price in that city, so every cheap spot and every dear spot still trades.
const NOT_SOLD: Record<string, string[]> = {
  London: ["rum"],
  Birmingham: ["scotch", "champagne"],
  Manchester: ["irish", "gin"],
  Liverpool: ["stout", "brandy"],
  Glasgow: ["port", "stout"]
};

export function soldIn(key: string, city: string): boolean {
  return !NOT_SOLD[city]?.includes(key);
}

const bandsFor = (key: string): Record<string, Band> => {
  const out: Record<string, Band> = {};
  for (const city of BOOZE_CITIES) out[city] = CHEAP[city]?.includes(key) ? "c" : DEAR[city]?.includes(key) ? "d" : "n";
  return out;
};

// Shown in this order in every city: cheapest first, dearest last: left to right along the top row, then the second row.
export const BOOZES: Booze[] = [
  { key: "stout", name: "Beer", base: 117, bands: bandsFor("stout") },
  { key: "gin", name: "Gin", base: 175, bands: bandsFor("gin") },
  { key: "port", name: "Port", base: 245, bands: bandsFor("port") },
  { key: "rum", name: "Rum", base: 340, bands: bandsFor("rum") },
  { key: "irish", name: "Moonshine", base: 440, bands: bandsFor("irish") },
  { key: "scotch", name: "Whisky", base: 585, bands: bandsFor("scotch") },
  { key: "brandy", name: "Brandy", base: 780, bands: bandsFor("brandy") },
  { key: "champagne", name: "Champagne", base: 1270, bands: bandsFor("champagne") }
];

const RANGE: Record<Band, [number, number]> = {
  c: [0.5, 0.62],
  n: [0.9, 1.15],
  d: [1.7, 1.9]
};

export function boozeByKey(key: string): Booze | undefined {
  return BOOZES.find((b) => b.key === key);
}

// Prices are the same for every player at every rank. Only the carry limit and shelf size grow with rank.
// PRICE_SCALE multiplies every price at once if the economy needs tuning.
export const MAX_RANK = 13;
export const PRICE_SCALE = 1;
export function rankFactor(_rankLevel: number): number {
  return PRICE_SCALE;
}

// The lowest and highest a crate can cost in a city, for a player of this rank.
export function boozeRange(b: Booze, city: string, rankLevel = 1): { low: number; high: number } {
  const [lo, hi] = RANGE[b.bands[city] ?? "n"];
  const f = rankFactor(rankLevel);
  return { low: Math.round(b.base * lo * f), high: Math.round(b.base * hi * f) };
}

export const PRICE_MINUTES = 10; // how often prices change, once they do

// A small stable hash so every player sees the same price at the same time.
function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}


// Price spikes follow a fixed rotation, the same for everyone. Each hour, for its first 30 minutes, one city's
// own booze spikes in THAT city: London, Birmingham, Manchester, Liverpool, Glasgow, then London again.
// A city with two dear booze alternates between them each time round (London: Whisky, then Champagne).
// Players stock up elsewhere beforehand and bring the crates in while it lasts.
export const SPIKE_CITIES = ["London", "Birmingham", "Manchester", "Liverpool", "Glasgow"] as const;
export const SPIKE_MINUTES = 30;
export const SPIKE_MULTIPLIER = 2.0; // spike price = this x the booze's base price x PRICE_SCALE

export type Spike = { city: string; key: string; startsAt: number; endsAt: number };

const HOUR = 3_600_000;

// The spike that begins in a given hour of the clock.
export function spikeInHour(hour: number): Spike {
  const city = SPIKE_CITIES[((hour % SPIKE_CITIES.length) + SPIKE_CITIES.length) % SPIKE_CITIES.length];
  const round = Math.floor(hour / SPIKE_CITIES.length);
  const dear = BOOZES.filter((b) => b.bands[city] === "d").map((b) => b.key);
  const key = dear[((round % dear.length) + dear.length) % dear.length];
  const startsAt = hour * HOUR;
  return { city, key, startsAt, endsAt: startsAt + SPIKE_MINUTES * 60_000 };
}

export function activeSpike(now = Date.now()): Spike | null {
  const s = spikeInHour(Math.floor(now / HOUR));
  return now >= s.startsAt && now < s.endsAt ? s : null;
}

// The next few spikes, soonest first, including one that is on right now.
export function upcomingSpikes(now = Date.now(), count = 5): Spike[] {
  const out: Spike[] = [];
  for (let h = Math.floor(now / HOUR); out.length < count; h++) {
    const s = spikeInHour(h);
    if (s.endsAt > now) out.push(s);
  }
  return out;
}
// Prices are rounded to the nearest £5 so they read like real round trade prices.
function tidy(n: number): number {
  return Math.max(5, Math.round(n / 5) * 5);
}

export function boozePrice(b: Booze, city: string, rankLevel = 1, now = Date.now()): number {
  const spike = activeSpike(now);
  if (spike && spike.city === city && spike.key === b.key) return tidy(b.base * SPIKE_MULTIPLIER * rankFactor(rankLevel));
  const { low, high } = boozeRange(b, city, rankLevel);
  if (!PRICES_FLUCTUATE) return tidy((low + high) / 2);
  const bucket = Math.floor(now / (PRICE_MINUTES * 60_000));
  const u = hash01(`${city}|${b.key}|${bucket}`);
  return tidy(low + (high - low) * u);
}
export type Cargo = Record<string, number>;

export function cargoOf(value: unknown): Cargo {
  const out: Cargo = {};
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const n = Math.floor(Number(v));
      if (boozeByKey(k) && n > 0) out[k] = n;
    }
  }
  return out;
}

export const cargoTotal = (c: Cargo) => Object.values(c).reduce((n, x) => n + x, 0);

// Each shelf (one booze in one city) holds as many crates as you can carry.
// Crates you can carry (and the size of your shelf), by rank. Starts small, then curves up fast.
export const CARRY_BY_RANK = [3, 4, 6, 9, 14, 22, 36, 60, 100, 160, 250, 350, 450];
export function boozeCapacity(rankLevel: number): number {
  const r = Math.max(1, Math.min(MAX_RANK, Math.floor(rankLevel)));
  return CARRY_BY_RANK[r - 1];
}

// Each player's own shelves: city -> booze -> { n crates on the shelf at time `at` }.
// A shelf refills from the clock, up to the player's capacity. It works like energy: a bigger shelf takes
// longer to fill from empty, growing with rank the same way the energy tank does (400 at Scum up to 1,000 at
// the top, so the top rank takes 2.5 times as long as Scum). At the top rank an empty shelf takes 6 hours.
// No shelf ever refills slower than 1 crate every 10 minutes.
export const STOCK_REFILL_MS = 10 * 60_000; // the slowest a single crate can take
export const SHELF_FULL_TOP_MS = 6 * 60 * 60_000; // how long an empty top-rank shelf takes to fill
const energyShare = (rank: number) => (400 + 50 * (rank - 1)) / 1000; // the energy tank at this rank, against the top
export function refillMs(max: number): number {
  const at = CARRY_BY_RANK.findIndex((n) => n >= max);
  const rank = at < 0 ? MAX_RANK : at + 1;
  const full = SHELF_FULL_TOP_MS * energyShare(rank);
  return Math.max(1000, Math.min(STOCK_REFILL_MS, Math.floor(full / Math.max(1, max))));
}
export type Shelf = { n: number; at: number };
export type StockMap = Record<string, Record<string, Shelf>>;

export function stockOf(value: unknown): StockMap {
  const out: StockMap = {};
  if (value && typeof value === "object") {
    for (const [city, shelves] of Object.entries(value as Record<string, unknown>)) {
      if (!shelves || typeof shelves !== "object") continue;
      for (const [key, v] of Object.entries(shelves as Record<string, unknown>)) {
        const sh = v as { n?: unknown; at?: unknown } | null;
        const n = Math.floor(Number(sh?.n));
        const at = Number(sh?.at);
        if (boozeByKey(key) && Number.isFinite(n) && n >= 0 && Number.isFinite(at)) (out[city] ??= {})[key] = { n, at };
      }
    }
  }
  return out;
}

// How many crates are on the shelf now, and how long until the next one (0 when full).
export function shelfNow(stock: StockMap, city: string, key: string, max: number, now = Date.now()) {
  const sh = stock[city]?.[key];
  if (!sh) return { have: max, nextInMs: 0 };
  const step = refillMs(max);
  const grown = Math.floor(Math.max(0, now - sh.at) / step);
  const have = Math.min(max, sh.n + grown);
  if (have >= max) return { have: max, nextInMs: 0 };
  return { have, nextInMs: step - (Math.max(0, now - sh.at) % step) };
}

// Take crates off a shelf and return the shelf as it should now be saved.
export function shelfAfterBuy(stock: StockMap, city: string, key: string, max: number, qty: number, now = Date.now()): Shelf {
  const { have } = shelfNow(stock, city, key, max, now);
  const left = have - qty;
  const sh = stock[city]?.[key];
  // Keep the part-way progress to the next crate, unless the shelf was full.
  const into = sh && have < max ? Math.max(0, now - sh.at) % refillMs(max) : 0;
  return { n: left, at: now - into };
}

// Experience for a sale grows with the money made: 1 XP per £1,000 earned, at most 150 a sale.
// (Splitting a sale into small ones never earns more.)
export function saleXp(earned: number): number {
  return Math.min(150, Math.floor(earned / 1000));
}

// Where the crates being carried were bought: booze key -> city -> crates.
export type CargoFrom = Record<string, Record<string, number>>;

export function cargoFromOf(value: unknown): CargoFrom {
  const out: CargoFrom = {};
  if (value && typeof value === "object") {
    for (const [k, cities] of Object.entries(value as Record<string, unknown>)) {
      if (!boozeByKey(k) || !cities || typeof cities !== "object") continue;
      for (const [city, v] of Object.entries(cities as Record<string, unknown>)) {
        const n = Math.floor(Number(v));
        if (n > 0) (out[k] ??= {})[city] = n;
      }
    }
  }
  return out;
}

// Crates of one booze that may be sold in a city: everything carried except what was bought there.
export function sellableHere(held: number, from: CargoFrom, key: string, city: string): number {
  return Math.max(0, held - (from[key]?.[city] ?? 0));
}
