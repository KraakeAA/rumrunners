// Tobacco smuggling: five cigarettes and three cigars, carried on the person (so they go on the train).
// It works like bootlegging: every smoke is cheap in one city and dear in another, each player has their
// own shelf of each smoke in each city (it refills slowly), prices are the same for everyone, and each city
// has a smoke that spikes on a fixed rotation. The ports (Liverpool, Glasgow, London) are where the cheap
// leaf comes in. One unit is a case. Pure data, safe for server and browser.
import { boozeCapacity, type Shelf, type StockMap } from "@/lib/booze";
import { MAX_LEVEL } from "@/lib/training";

export { boozeCapacity as smokesCapacity };
// Smuggling keeps its own price scale (cases cost the same as before the booze reprice).
const PRICE_SCALE = 15;

// How many cases you can carry on you. It comes from Gymnasium Strength, not rank: 5 cases at Strength 0,
// rising evenly to 450 at Strength 30. It goes by train, so a heavy load never slows the journey (the train is
// the same for everyone); booze goes by car, where a big boot means a slow car. The shelf size stays rank-based.
export const SMOKES_CARRY_MIN = 5;
export const SMOKES_CARRY_MAX = 450;
export function smokesCarry(strengthLevel: number): number {
  const l = Math.max(0, Math.min(MAX_LEVEL, strengthLevel));
  return Math.round(SMOKES_CARRY_MIN + ((SMOKES_CARRY_MAX - SMOKES_CARRY_MIN) * l) / MAX_LEVEL);
}

export const SMOKE_CITIES = ["London", "Birmingham", "Manchester", "Liverpool", "Glasgow"] as const;

type Band = "c" | "n" | "d";

export type Smoke = {
  key: string;
  name: string;
  kind: "cigarette" | "cigar";
  base: number; // typical price of one case, £ (times PRICE_SCALE)
  bands: Record<string, Band>;
};

const CHEAP: Record<string, string[]> = {
  London: ["capstan", "jamaican"],
  Liverpool: ["havana", "goldflake"],
  Glasgow: ["cheroot", "navycut"],
  Birmingham: ["woodbine"],
  Manchester: ["craven"]
};
const DEAR: Record<string, string[]> = {
  London: ["havana", "craven"],
  Glasgow: ["jamaican", "goldflake"],
  Liverpool: ["woodbine"],
  Birmingham: ["navycut", "cheroot"],
  Manchester: ["capstan", "jamaican"]
};

// Smokes a city does not deal in at all. Only ever ones at a normal price there.
const NOT_SOLD: Record<string, string[]> = {
  London: ["cheroot"],
  Birmingham: ["havana", "craven"],
  Manchester: ["navycut", "cheroot"],
  Liverpool: ["craven", "cheroot"],
  Glasgow: ["capstan", "havana"]
};

export function smokeSoldIn(key: string, city: string): boolean {
  return !NOT_SOLD[city]?.includes(key);
}

const bandsFor = (key: string): Record<string, Band> => {
  const out: Record<string, Band> = {};
  for (const city of SMOKE_CITIES) out[city] = CHEAP[city]?.includes(key) ? "c" : DEAR[city]?.includes(key) ? "d" : "n";
  return out;
};

// Shown in this order in every city: cheapest first, dearest last: left to right along the top row, then the second row.
export const SMOKES: Smoke[] = [
  { key: "woodbine", name: "Wild Woodbine", kind: "cigarette", base: 8, bands: bandsFor("woodbine") },
  { key: "cheroot", name: "Indian Cheroots", kind: "cigar", base: 9, bands: bandsFor("cheroot") },
  { key: "navycut", name: "Navy Cut", kind: "cigarette", base: 10, bands: bandsFor("navycut") },
  { key: "capstan", name: "Capstan", kind: "cigarette", base: 10, bands: bandsFor("capstan") },
  { key: "goldflake", name: "Gold Flake", kind: "cigarette", base: 12, bands: bandsFor("goldflake") },
  { key: "craven", name: "Craven 'A'", kind: "cigarette", base: 12, bands: bandsFor("craven") },
  { key: "jamaican", name: "Jamaican Cigars", kind: "cigar", base: 14, bands: bandsFor("jamaican") },
  { key: "havana", name: "Havana Cigars", kind: "cigar", base: 20, bands: bandsFor("havana") }
];

const RANGE: Record<Band, [number, number]> = {
  c: [0.5, 0.62],
  n: [0.9, 1.15],
  d: [1.55, 1.75]
};

export function smokeByKey(key: string): Smoke | undefined {
  return SMOKES.find((b) => b.key === key);
}

// The lowest and highest a case can cost in a city.
export function smokeRange(b: Smoke, city: string): { low: number; high: number } {
  const [lo, hi] = RANGE[b.bands[city] ?? "n"];
  return { low: Math.round(b.base * lo * PRICE_SCALE), high: Math.round(b.base * hi * PRICE_SCALE) };
}

// Price spikes follow a fixed rotation (two hours out of step with the booze one). Each hour, for its first
// 30 minutes, one city's own smoke spikes in THAT city.
export const SMOKE_SPIKE_MINUTES = 30;
export const SMOKE_SPIKE_MULTIPLIER = 2.0;

export type SmokeSpike = { city: string; key: string; startsAt: number; endsAt: number };

const HOUR = 3_600_000;

export function smokeSpikeInHour(hour: number): SmokeSpike {
  const n = SMOKE_CITIES.length;
  const city = SMOKE_CITIES[(((hour + 2) % n) + n) % n];
  const round = Math.floor((hour + 2) / n);
  const dear = SMOKES.filter((b) => b.bands[city] === "d").map((b) => b.key);
  const key = dear[((round % dear.length) + dear.length) % dear.length];
  const startsAt = hour * HOUR;
  return { city, key, startsAt, endsAt: startsAt + SMOKE_SPIKE_MINUTES * 60_000 };
}

export function activeSmokeSpike(now = Date.now()): SmokeSpike | null {
  const s = smokeSpikeInHour(Math.floor(now / HOUR));
  return now >= s.startsAt && now < s.endsAt ? s : null;
}

// Prices are rounded to the nearest £5 so they read like real round trade prices.
function tidy(n: number): number {
  return Math.max(5, Math.round(n / 5) * 5);
}

export function smokePrice(b: Smoke, city: string, now = Date.now()): number {
  const spike = activeSmokeSpike(now);
  if (spike && spike.city === city && spike.key === b.key) return tidy(b.base * SMOKE_SPIKE_MULTIPLIER * PRICE_SCALE);
  const { low, high } = smokeRange(b, city);
  return tidy((low + high) / 2);
}

// ---- What is carried, and where it was bought ----
export type SmokeCargo = Record<string, number>;

export function smokeCargoOf(value: unknown): SmokeCargo {
  const out: SmokeCargo = {};
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const n = Math.floor(Number(v));
      if (smokeByKey(k) && n > 0) out[k] = n;
    }
  }
  return out;
}

export const smokeTotal = (c: SmokeCargo) => Object.values(c).reduce((n, x) => n + x, 0);

export type SmokeFrom = Record<string, Record<string, number>>;

export function smokeFromOf(value: unknown): SmokeFrom {
  const out: SmokeFrom = {};
  if (value && typeof value === "object") {
    for (const [k, cities] of Object.entries(value as Record<string, unknown>)) {
      if (!smokeByKey(k) || !cities || typeof cities !== "object") continue;
      for (const [city, v] of Object.entries(cities as Record<string, unknown>)) {
        const n = Math.floor(Number(v));
        if (n > 0) (out[k] ??= {})[city] = n;
      }
    }
  }
  return out;
}

// Your own shelves: city -> smoke -> { n cases on the shelf at time `at` }.
export function smokeStockOf(value: unknown): StockMap {
  const out: StockMap = {};
  if (value && typeof value === "object") {
    for (const [city, shelves] of Object.entries(value as Record<string, unknown>)) {
      if (!shelves || typeof shelves !== "object") continue;
      for (const [key, v] of Object.entries(shelves as Record<string, unknown>)) {
        const sh = v as { n?: unknown; at?: unknown } | null;
        const n = Math.floor(Number(sh?.n));
        const at = Number(sh?.at);
        if (smokeByKey(key) && Number.isFinite(n) && n >= 0 && Number.isFinite(at)) (out[city] ??= {})[key] = { n, at } as Shelf;
      }
    }
  }
  return out;
}
