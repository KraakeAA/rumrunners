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
  slot: number; // which of the eight places on the board it fills
  // What the papers print when something happens to it.
  up: string[];
  down: string[];
};

// The eight companies the exchange opens with. Each place on the board is later filled by a second company when the first goes bust.
export const FIRST_STOCKS: StockDef[] = [
  { symbol: "NML", name: "Northern Mills", blurb: "Cotton and wool from the Pennine mills. Steady as a clock.", base: 15, vol: 0.07, seed: 11, slot: 0,
    up: ["Northern Mills lands a big Army uniform contract", "Cheap cotton fattens the profits at Northern Mills"],
    down: ["Fire breaks out at a Northern Mills works in Oldham", "Weavers strike at Northern Mills"] },
  { symbol: "LGL", name: "London Gas Light", blurb: "Lamps and gas mains for half the capital.", base: 30, vol: 0.09, seed: 23, slot: 1,
    up: ["London Gas Light wins the new Hammersmith lighting contract", "A cold snap sends gas sales soaring"],
    down: ["A gas main bursts under Holborn", "Electric companies steal London Gas Light's customers"] },
  { symbol: "RTW", name: "Royal Tobacco Works", blurb: "Cigarettes for the whole Empire.", base: 45, vol: 0.12, seed: 37, slot: 2,
    up: ["Royal Tobacco Works opens new markets in India", "Cigarette sales hit a record"],
    down: ["The Chancellor puts a heavy new duty on tobacco", "Customs seize a Royal Tobacco Works warehouse"] },
  { symbol: "THB", name: "Thames Brewery", blurb: "Ale for the pubs. Prohibition talk abroad does it no harm at home.", base: 60, vol: 0.14, seed: 41, slot: 3,
    up: ["Thames Brewery named supplier to half the pubs of the East End", "A hot spell sends ale sales through the roof"],
    down: ["Temperance campaigners march on Thames Brewery", "A hops shortage hits Thames Brewery"] },
  { symbol: "CLS", name: "Clydeside Steel", blurb: "Ships and rails. Rises and falls with the order books.", base: 80, vol: 0.18, seed: 53, slot: 4,
    up: ["Clydeside Steel wins a big Admiralty order", "A new railway contract goes to Clydeside Steel"],
    down: ["A shipbuilders' strike halts the Clydeside yards", "Foreign steel undercuts Clydeside Steel"] },
  { symbol: "MSC", name: "Mersey Shipping Co.", blurb: "Cargo from Liverpool to everywhere. Weather and rumours move it.", base: 120, vol: 0.2, seed: 67, slot: 5,
    up: ["Mersey Shipping Co. signs a rich Atlantic freight deal", "The docks run smooth and Mersey cargoes pile up"],
    down: ["A Mersey Shipping Co. freighter is lost in a gale", "Dockers down tools at Liverpool"] },
  { symbol: "ALM", name: "Albion Motors", blurb: "Motor cars for those who can afford them. Jumpy.", base: 200, vol: 0.24, seed: 79, slot: 6,
    up: ["Albion Motors unveils a handsome new saloon", "Buyers queue at the Albion Motors showrooms"],
    down: ["Albion Motors recalls a faulty batch of cars", "A petrol duty rise hits Albion Motors"] },
  { symbol: "IMR", name: "Imperial Rubber", blurb: "Plantation rubber. Cheap, wild and not for the faint-hearted.", base: 8, vol: 0.3, seed: 97, slot: 7,
    up: ["Imperial Rubber plantations report yields far above forecast", "American demand sends rubber prices leaping"],
    down: ["Blight sweeps an Imperial Rubber plantation", "A rubber glut sends Imperial Rubber tumbling"] }
];
// The companies that replace them. Each place on the board swaps between its first and its second company.
export const NEXT_STOCKS: StockDef[] = [
  { symbol: "WYL", name: "Wessex Linen", blurb: "Linen and sheeting from the West Country. Quiet and sensible.", base: 14, vol: 0.08, seed: 113, slot: 0,
    up: ["Wessex Linen wins the contract to fit out a new liner", "Hospitals queue for Wessex Linen sheeting"],
    down: ["A mill flood stops the looms at Wessex Linen", "Wessex Linen loses a big hotel customer"] },
  { symbol: "SGC", name: "Southern Gas & Coke", blurb: "Gas and coke for the South Coast towns.", base: 28, vol: 0.1, seed: 127, slot: 1,
    up: ["Southern Gas & Coke signs up three new seaside towns", "A hard frost sends coke sales soaring"],
    down: ["A coke oven explodes at Southern Gas & Coke", "Southern Gas & Coke loses its Brighton contract"] },
  { symbol: "IFC", name: "Imperial Fine Cigars", blurb: "Cigars for gentlemen of means. Rises when the rich feel rich.", base: 48, vol: 0.13, seed: 131, slot: 2,
    up: ["Imperial Fine Cigars is named supplier to a famous club", "Cigar sales boom in the West End"],
    down: ["A shipment of Imperial Fine Cigars is lost at sea", "The Chancellor takes aim at luxury tobacco"] },
  { symbol: "BUR", name: "Burton Ales", blurb: "Pale ale from the Trent. The pubs cannot get enough.", base: 58, vol: 0.15, seed: 137, slot: 3,
    up: ["Burton Ales wins a rich contract with the railway hotels", "A sunny weekend drains the Burton Ales barrels"],
    down: ["Burton Ales hit by a bad barley harvest", "Temperance marchers picket Burton Ales"] },
  { symbol: "SHR", name: "Sheffield Rolling Mills", blurb: "Plate and rail from the steel city. Follows the order books.", base: 85, vol: 0.19, seed: 149, slot: 4,
    up: ["Sheffield Rolling Mills lands a huge girder order", "A new bridge contract goes to Sheffield Rolling Mills"],
    down: ["Sheffield Rolling Mills lays off a thousand men", "Cheap imports hit Sheffield Rolling Mills"] },
  { symbol: "HCL", name: "Humber Cargo Line", blurb: "Cargo across the North Sea. Moves with the weather and the rumours.", base: 115, vol: 0.21, seed: 151, slot: 5,
    up: ["Humber Cargo Line signs a rich Baltic timber deal", "Humber docks are busy as never before"],
    down: ["A Humber Cargo Line steamer runs aground", "Fog closes the Humber and the cargoes pile up"] },
  { symbol: "CRA", name: "Crewe Aircraft", blurb: "Aeroplanes for the new age. Very jumpy.", base: 190, vol: 0.25, seed: 163, slot: 6,
    up: ["Crewe Aircraft wins an Air Ministry order", "A Crewe Aircraft machine sets a new speed record"],
    down: ["A Crewe Aircraft prototype crashes on trials", "The Air Ministry cancels a Crewe Aircraft order"] },
  { symbol: "MLR", name: "Malayan Latex & Rubber", blurb: "Cheap rubber shares, wild swings. Not for the faint-hearted.", base: 9, vol: 0.31, seed: 173, slot: 7,
    up: ["Malayan Latex & Rubber taps a rich new plantation", "Motor makers rush to buy Malayan rubber"],
    down: ["Floods wash out a Malayan Latex & Rubber estate", "A rubber glut sinks Malayan Latex & Rubber"] }
];

export const STOCKS: StockDef[] = FIRST_STOCKS; // kept so older code still finds the first eight
const BOARD_SIZE = 8;


export const TICK_MS = 5 * 60_000; // prices move every 5 minutes
export const TRADE_FEE = 0.02; // taken from what you receive when you sell

// A repeatable "random" number between 0 and 1 for a seed and a tick.
function hash01(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 100000) / 100000;
}

export function tickNow(now: number = Date.now()): number {
  return Math.floor(now / TICK_MS);
}

// ---------- Companies come and go. Each place on the board has a run of lives, worked out from the clock. ----------
// A company is listed for a while (about 4 to 20 days), has a spell of trouble, then goes bust and is delisted. Its shares
// are worth nothing. The next company takes its place straight away. The two companies for a place swap round for ever.

const BOARD_START_TICK = Math.floor(Date.UTC(2026, 11, 15) / TICK_MS); // the first company is safe until after this day

function lifeLength(slot: number, n: number): number {
  return Math.round(DAY_TICKS * (4 + 16 * Math.pow(hash01(slot * 37 + n * 101 + 5, 8801), 1.3)));
}

// How long before the end the trouble starts: a sudden collapse (half an hour), three hours, or six hours.
function troubleLength(slot: number, n: number): number {
  const r = hash01(slot * 37 + n * 101 + 5, 8802);
  return r < 0.25 ? 6 : r < 0.65 ? 36 : 72;
}

const lifeEnds: number[][] = [];
function lifeEnd(slot: number, n: number): number {
  const ends = (lifeEnds[slot] ??= []);
  while (ends.length <= n) {
    const k = ends.length;
    ends.push((k === 0 ? BOARD_START_TICK : ends[k - 1]) + lifeLength(slot, k));
  }
  return ends[n];
}

function companyFor(slot: number, n: number): StockDef {
  return n % 2 === 0 ? FIRST_STOCKS[slot] : NEXT_STOCKS[slot];
}

export type Listing = {
  stock: StockDef;
  slot: number;
  n: number;
  startTick: number; // when it was listed (0 for the first companies, which were always there)
  endTick: number; // when it goes bust
  troubleTick: number; // when the trouble starts
};

function lifeAt(slot: number, tick: number): Listing {
  let n = 0;
  while (tick >= lifeEnd(slot, n)) n++;
  const endTick = lifeEnd(slot, n);
  return {
    stock: companyFor(slot, n),
    slot,
    n,
    startTick: n === 0 ? 0 : lifeEnd(slot, n - 1),
    endTick,
    troubleTick: endTick - troubleLength(slot, n)
  };
}

function lifeNumber(slot: number, n: number): Listing {
  const endTick = lifeEnd(slot, n);
  return { stock: companyFor(slot, n), slot, n, startTick: n === 0 ? 0 : lifeEnd(slot, n - 1), endTick, troubleTick: endTick - troubleLength(slot, n) };
}

// The eight companies on the board at a tick.
export function listings(tick: number = tickNow()): Listing[] {
  return Array.from({ length: BOARD_SIZE }, (_, slot) => lifeAt(slot, tick));
}

export function listingBySymbol(symbol: string, tick: number = tickNow()): Listing | undefined {
  return listings(tick).find((l) => l.stock.symbol === symbol);
}

// A company that is on the board now.
export function stockBySymbol(symbol: string, tick: number = tickNow()): StockDef | undefined {
  return listingBySymbol(symbol, tick)?.stock;
}

// Any company there has ever been, listed or not.
export function companyBySymbol(symbol: string): StockDef | undefined {
  return [...FIRST_STOCKS, ...NEXT_STOCKS].find((s) => s.symbol === symbol);
}

// How far a failing company's price has fallen: 1 while all is well, down to a few pence in the pound by the end.
function troubleFactor(stock: StockDef, tick: number): number {
  const l = lifeAt(stock.slot, tick);
  if (l.stock.symbol !== stock.symbol || tick < l.troubleTick) return 1;
  const p = Math.min(1, (tick - l.troubleTick) / Math.max(1, l.endTick - l.troubleTick));
  return 0.04 + 0.96 * Math.pow(1 - p, 2.2);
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
  const place = Math.floor(hash01(slot, 902) * BOARD_SIZE) % BOARD_SIZE;
  const rumourTick = slot * SLOT_TICKS;
  const effectTick = rumourTick + EFFECT_DELAY;
  const life = lifeAt(place, rumourTick);
  // A company that is about to fail, or about to be replaced, has no ordinary news.
  if (effectTick >= life.troubleTick) return null;
  const stock = life.stock;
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
    rumourTick,
    effectTick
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
  return Math.max(0.5, round2(priceAt(stock, tick) * newsFactor(stock.symbol, tick) * marketFactor(tick) * troubleFactor(stock, tick)));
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
  kind: "rumour" | "news" | "denied" | "crash" | "boom" | "trouble" | "bust" | "ipo";
  symbol: string;
  name: string;
  text: string;
  up: boolean;
  // For a rumour still waiting to be settled: when it will be.
  settlesAt?: number;
};

export function newsFeed(now: number, limit = 18): NewsItem[] {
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
  // Companies in trouble, gone bust, or newly floated, over the last day.
  const dayAgo = now - 24 * 3_600_000;
  for (let slot = 0; slot < BOARD_SIZE; slot++) {
    const cur = lifeAt(slot, tick);
    for (let n = Math.max(0, cur.n - 2); n <= cur.n; n++) {
      const l = lifeNumber(slot, n);
      const listed = n === cur.n;
      const sym = listed ? l.stock.symbol : "";
      const troubleAt = l.troubleTick * TICK_MS;
      const sudden = l.endTick - l.troubleTick <= 6;
      if (troubleAt <= now && troubleAt >= dayAgo) {
        items.push({
          at: troubleAt,
          kind: "trouble",
          symbol: sym,
          name: l.stock.name,
          text: sudden ? `Fraud uncovered at ${l.stock.name}: its shares are collapsing` : `Creditors are circling ${l.stock.name}: the City whispers it is in deep trouble`,
          up: false
        });
      }
      const endAt = l.endTick * TICK_MS;
      if (endAt <= now && endAt >= dayAgo) {
        items.push({ at: endAt, kind: "bust", symbol: "", name: l.stock.name, text: `${l.stock.name} has gone bust. Its shares are worthless`, up: false });
      }
      const startAt = l.startTick * TICK_MS;
      if (n > 0 && startAt <= now && startAt >= dayAgo) {
        items.push({ at: startAt, kind: "ipo", symbol: sym, name: l.stock.name, text: `${l.stock.name} is floated on the Stock Exchange`, up: true });
      }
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
