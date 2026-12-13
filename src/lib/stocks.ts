// The stock market is made up. Every price is worked out from the clock alone, so everyone sees the same price
// and nothing has to be stored: a few slow waves (hours, a day, a few days) plus a little jitter every 5 minutes.
// Only the server uses this file, so players cannot work out where a price is heading.
// On top of that: news (some of it only a rumour), the odd market-wide crash or boom, and a push from what players buy and sell.

import { impactAt } from "@/lib/stock-math";

export type StockDef = {
  symbol: string;
  name: string;
  blurb: string;
  base: number; // the price it wanders around
  vol: number; // how far it swings, as a share of the base
  seed: number;
  // What the papers print when something happens to it.
  up: string[];
  down: string[];
};

export const STOCKS: StockDef[] = [
  { symbol: "NML", name: "Northern Mills", blurb: "Cotton and wool from the Pennine mills. Steady as a clock.", base: 15, vol: 0.07, seed: 11,
    up: ["Northern Mills lands a big Army uniform contract", "Cheap cotton fattens the profits at Northern Mills"],
    down: ["Fire breaks out at a Northern Mills works in Oldham", "Weavers strike at Northern Mills"] },
  { symbol: "LGL", name: "London Gas Light", blurb: "Lamps and gas mains for half the capital.", base: 30, vol: 0.09, seed: 23,
    up: ["London Gas Light wins the new Hammersmith lighting contract", "A cold snap sends gas sales soaring"],
    down: ["A gas main bursts under Holborn", "Electric companies steal London Gas Light's customers"] },
  { symbol: "RTW", name: "Royal Tobacco Works", blurb: "Cigarettes for the whole Empire.", base: 45, vol: 0.12, seed: 37,
    up: ["Royal Tobacco Works opens new markets in India", "Cigarette sales hit a record"],
    down: ["The Chancellor puts a heavy new duty on tobacco", "Customs seize a Royal Tobacco Works warehouse"] },
  { symbol: "THB", name: "Thames Brewery", blurb: "Ale for the pubs. Prohibition talk abroad does it no harm at home.", base: 60, vol: 0.14, seed: 41,
    up: ["Thames Brewery named supplier to half the pubs of the East End", "A hot spell sends ale sales through the roof"],
    down: ["Temperance campaigners march on Thames Brewery", "A hops shortage hits Thames Brewery"] },
  { symbol: "CLS", name: "Clydeside Steel", blurb: "Ships and rails. Rises and falls with the order books.", base: 80, vol: 0.18, seed: 53,
    up: ["Clydeside Steel wins a big Admiralty order", "A new railway contract goes to Clydeside Steel"],
    down: ["A shipbuilders' strike halts the Clydeside yards", "Foreign steel undercuts Clydeside Steel"] },
  { symbol: "MSC", name: "Mersey Shipping Co.", blurb: "Cargo from Liverpool to everywhere. Weather and rumours move it.", base: 120, vol: 0.2, seed: 67,
    up: ["Mersey Shipping Co. signs a rich Atlantic freight deal", "The docks run smooth and Mersey cargoes pile up"],
    down: ["A Mersey Shipping Co. freighter is lost in a gale", "Dockers down tools at Liverpool"] },
  { symbol: "ALM", name: "Albion Motors", blurb: "Motor cars for those who can afford them. Jumpy.", base: 200, vol: 0.24, seed: 79,
    up: ["Albion Motors unveils a handsome new saloon", "Buyers queue at the Albion Motors showrooms"],
    down: ["Albion Motors recalls a faulty batch of cars", "A petrol duty rise hits Albion Motors"] },
  { symbol: "IMR", name: "Imperial Rubber", blurb: "Plantation rubber. Cheap, wild and not for the faint-hearted.", base: 8, vol: 0.3, seed: 97,
    up: ["Imperial Rubber plantations report yields far above forecast", "American demand sends rubber prices leaping"],
    down: ["Blight sweeps an Imperial Rubber plantation", "A rubber glut sends Imperial Rubber tumbling"] }
];

export const TICK_MS = 5 * 60_000; // prices move every 5 minutes
export const TRADE_FEE = 0.02; // taken from what you receive when you sell

// A repeatable "random" number between 0 and 1 for a seed and a tick.
function hash01(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 100000) / 100000;
}

export function stockBySymbol(symbol: string): StockDef | undefined {
  return STOCKS.find((s) => s.symbol === symbol);
}

export function tickNow(now: number = Date.now()): number {
  return Math.floor(now / TICK_MS);
}

// The price of one share at a given 5 minute tick.
export function priceAt(stock: StockDef, tick: number): number {
  const s = stock.seed;
  const wave = (period: number, phase: number) => Math.sin((2 * Math.PI * tick) / period + phase);
  // Periods are counted in 5 minute ticks.
  const p1 = 18 + (s % 7) * 5; // 1.5 to 4 hours
  const p2 = 120 + (s % 11) * 16; // about 10 to 24 hours
  const p3 = 800 + (s % 13) * 130; // about 3 to 8 days
  const move =
    stock.vol *
    (0.5 * wave(p1, s * 1.3) + 0.8 * wave(p2, s * 2.1) + 1.0 * wave(p3, s * 0.7) + (hash01(s, tick) - 0.5) * 0.2);
  return Math.max(0.5, Math.round(stock.base * (1 + move) * 100) / 100);
}

// The most shares of one stock anyone may hold, admins included.
export const MAX_HOLD = 10_000;

// How many shares of each stock a player may hold at their rank: 100 at rank 1, curving up to 10,000 at rank 13.
export function holdCap(rankLevel: number): number {
  const r = Math.min(12, Math.max(0, Math.floor(rankLevel) - 1));
  const cap = 100 + (MAX_HOLD - 100) * Math.pow(r / 12, 2);
  return Math.min(MAX_HOLD, Math.max(100, Math.round(cap / 50) * 50));
}

export const round2 = (n: number) => Math.round(n * 100) / 100;


// ---------- News, rumours, crashes and booms. All of it comes from the clock too, so it needs no storing. ----------

export const SLOT_TICKS = 6; // a chance of one story every half hour
export const EFFECT_DELAY = 3; // a story is whispered 15 minutes before it is settled
const EVENT_HALF_LIFE = 4; // a story's push fades by half every 20 minutes
const REAL_CHANCE = 0.35; // of a half hour: a real story
const BLUFF_CHANCE = 0.3; // of a half hour: a rumour that comes to nothing

export type SlotEvent = {
  slot: number;
  symbol: string;
  name: string;
  up: boolean;
  size: number; // how far it moves the price, as a share (0.1 = 10%)
  real: boolean;
  line: string;
  rumourTick: number;
  effectTick: number;
};

export function slotEvent(slot: number): SlotEvent | null {
  const h = hash01(slot, 901);
  if (h >= REAL_CHANCE + BLUFF_CHANCE) return null;
  const stock = STOCKS[Math.floor(hash01(slot, 902) * STOCKS.length) % STOCKS.length];
  const up = hash01(slot, 903) < 0.5;
  const size = (0.04 + hash01(slot, 904) * 0.12) * (0.5 + stock.vol * 2);
  const lines = up ? stock.up : stock.down;
  const line = lines[Math.floor(hash01(slot, 905) * lines.length) % lines.length];
  return {
    slot,
    symbol: stock.symbol,
    name: stock.name,
    up,
    size,
    real: h < REAL_CHANCE,
    line,
    rumourTick: slot * SLOT_TICKS,
    effectTick: slot * SLOT_TICKS + EFFECT_DELAY
  };
}

// The push from real stories on one stock at a tick.
function newsFactor(symbol: string, tick: number): number {
  const slotNow = Math.floor(tick / SLOT_TICKS);
  let f = 1;
  for (let sl = slotNow - 5; sl <= slotNow; sl++) {
    const e = slotEvent(sl);
    if (!e || !e.real || e.symbol !== symbol || tick < e.effectTick) continue;
    f *= 1 + (e.up ? 1 : -1) * e.size * Math.pow(0.5, (tick - e.effectTick) / EVENT_HALF_LIFE);
  }
  return f;
}

export const DAY_TICKS = 288;
const MARKET_HALF_LIFE = 36; // a crash or boom fades by half in three hours
const MARKET_EVENT_CHANCE = 0.08; // of a day

export type DayEvent = { day: number; kind: "crash" | "boom"; size: number; startTick: number };

export function dayEvent(day: number): DayEvent | null {
  if (hash01(day, 7001) >= MARKET_EVENT_CHANCE) return null;
  const crash = hash01(day, 7002) < 0.7;
  return {
    day,
    kind: crash ? "crash" : "boom",
    size: crash ? 0.25 + hash01(day, 7003) * 0.2 : 0.12 + hash01(day, 7003) * 0.15,
    startTick: day * DAY_TICKS + Math.floor(hash01(day, 7004) * 240)
  };
}

// The push on every stock at once from a crash or a boom.
export function marketFactor(tick: number): number {
  const day = Math.floor(tick / DAY_TICKS);
  let f = 1;
  for (let d = day - 1; d <= day; d++) {
    const e = dayEvent(d);
    if (!e || tick < e.startTick) continue;
    f *= 1 + (e.kind === "crash" ? -1 : 1) * e.size * Math.pow(0.5, (tick - e.startTick) / MARKET_HALF_LIFE);
  }
  return f;
}

// The price of one share at a tick with no buying or selling pressure on it: the waves, the news and the mood of the market.
export function fairAt(stock: StockDef, tick: number): number {
  return Math.max(0.5, round2(priceAt(stock, tick) * newsFactor(stock.symbol, tick) * marketFactor(tick)));
}

// The price with the push from what players have bought and sold.
export function spotAt(stock: StockDef, tick: number, pressure: number): number {
  return Math.max(0.5, round2(fairAt(stock, tick) * (1 + impactAt(pressure))));
}

// The price with no pressure on it at any moment, drifting smoothly from one 5 minute step to the next,
// so a price is always on the move and a story's jump is spread over a few minutes instead of landing in one go.
export function fairSmooth(stock: StockDef, ms: number): number {
  const t = tickNow(ms);
  const f = (ms - t * TICK_MS) / TICK_MS;
  const a = fairAt(stock, t - 1);
  const b = fairAt(stock, t);
  return Math.max(0.5, round2(a + (b - a) * f));
}

// The price at any moment, with the push from what players have bought and sold.
export function spotNow(stock: StockDef, ms: number, pressure: number): number {
  return Math.max(0.5, round2(fairSmooth(stock, ms) * (1 + impactAt(pressure))));
}

export type NewsItem = {
  at: number;
  kind: "rumour" | "news" | "denied" | "crash" | "boom";
  symbol: string;
  name: string;
  text: string;
  up: boolean;
  // For a rumour still waiting to be settled: when it will be.
  settlesAt?: number;
};

export function newsFeed(now: number, limit = 14): NewsItem[] {
  const tick = tickNow(now);
  const slotNow = Math.floor(tick / SLOT_TICKS);
  const items: NewsItem[] = [];
  for (let sl = slotNow - 8; sl <= slotNow; sl++) {
    const e = slotEvent(sl);
    if (!e) continue;
    const rumourAt = e.rumourTick * TICK_MS;
    const effectAt = e.effectTick * TICK_MS;
    if (now >= rumourAt) {
    items.push({ at: rumourAt, kind: "rumour", symbol: e.symbol, name: e.name, text: e.line, up: e.up, settlesAt: now < effectAt ? effectAt : undefined });
          }
    if (now >= effectAt) {
      items.push(
        e.real
          ? { at: effectAt, kind: "news", symbol: e.symbol, name: e.name, text: e.line, up: e.up }
          : { at: effectAt, kind: "denied", symbol: e.symbol, name: e.name, text: `The rumour about ${e.name} was false`, up: e.up }
      );
    }
  }
  const day = Math.floor(tick / DAY_TICKS);
  for (let d = day - 1; d <= day; d++) {
    const e = dayEvent(d);
    if (!e || tick < e.startTick) continue;
    items.push({
      at: e.startTick * TICK_MS,
      kind: e.kind,
      symbol: "",
      name: "The market",
      text: e.kind === "crash" ? "Panic on Throgmorton Street: shares tumble across the board" : "A wave of confidence sweeps the City: shares surge across the board",
      up: e.kind === "boom"
    });
  }
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}

// Rumours that have been whispered but not yet settled.
export function pendingRumours(now: number): SlotEvent[] {
  const slotNow = Math.floor(tickNow(now) / SLOT_TICKS);
  const out: SlotEvent[] = [];
  for (let sl = slotNow - 1; sl <= slotNow; sl++) {
    const e = slotEvent(sl);
    if (e && now >= e.rumourTick * TICK_MS && now < e.effectTick * TICK_MS) out.push(e);
  }
  return out;
}

// The next real story that has not happened yet, within the next few hours.
export function nextRealEvent(now: number): SlotEvent | null {
  const slotNow = Math.floor(tickNow(now) / SLOT_TICKS);
  for (let sl = slotNow; sl <= slotNow + 8; sl++) {
    const e = slotEvent(sl);
    if (e && e.real && e.effectTick * TICK_MS > now) return e;
  }
  return null;
}

// Real stories that landed within the chart, as positions along it (0 is the oldest point, points - 1 is now).
export function eventMarks(symbol: string, tick: number, points: number): { i: number; up: boolean }[] {
  const out: { i: number; up: boolean }[] = [];
  const slotNow = Math.floor(tick / SLOT_TICKS);
  for (let sl = slotNow - Math.ceil(points / SLOT_TICKS) - 1; sl <= slotNow; sl++) {
    const e = slotEvent(sl);
    if (!e || !e.real || e.symbol !== symbol) continue;
    const i = points - 1 - (tick - e.effectTick);
    if (i >= 1 && i <= points - 1) out.push({ i, up: e.up });
  }
  return out;
}

// How the whole market is doing now, if a crash or boom is still being felt.
export function marketMood(tick: number): { kind: "crash" | "boom"; pct: number } | null {
  const f = marketFactor(tick) - 1;
  if (Math.abs(f) < 0.04) return null;
  return { kind: f < 0 ? "crash" : "boom", pct: Math.round(Math.abs(f) * 100) };
}

// ---------- What the brokers charge. ----------

// A broker will tell you whether a rumour is true.
export function tipCost(rankLevel: number): number {
  const r = Math.max(1, Math.min(13, Math.floor(rankLevel) || 1));
  return 250 * r * r;
}
// An insider will tell you what is about to happen, which the exchange does not like.
export const INSIDE_COST_MULTIPLIER = 3;
export const INSIDE_CAUGHT_CHANCE = 0.25;
export const INSIDE_JAIL_SECONDS = 600;
