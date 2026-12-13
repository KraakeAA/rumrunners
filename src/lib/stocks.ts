// The stock market is made up. Every price is worked out from the clock alone, so everyone sees the same price
// and nothing has to be stored: a few slow waves (hours, a day, a few days) plus a little jitter every 5 minutes.
// Only the server uses this file, so players cannot work out where a price is heading.

export type StockDef = {
  symbol: string;
  name: string;
  blurb: string;
  base: number; // the price it wanders around
  vol: number; // how far it swings, as a share of the base
  seed: number;
};

export const STOCKS: StockDef[] = [
  { symbol: "NML", name: "Northern Mills", blurb: "Cotton and wool from the Pennine mills. Steady as a clock.", base: 15, vol: 0.07, seed: 11 },
  { symbol: "LGL", name: "London Gas Light", blurb: "Lamps and gas mains for half the capital.", base: 30, vol: 0.09, seed: 23 },
  { symbol: "RTW", name: "Royal Tobacco Works", blurb: "Cigarettes for the whole Empire.", base: 45, vol: 0.12, seed: 37 },
  { symbol: "THB", name: "Thames Brewery", blurb: "Ale for the pubs. Prohibition talk abroad does it no harm at home.", base: 60, vol: 0.14, seed: 41 },
  { symbol: "CLS", name: "Clydeside Steel", blurb: "Ships and rails. Rises and falls with the order books.", base: 80, vol: 0.18, seed: 53 },
  { symbol: "MSC", name: "Mersey Shipping Co.", blurb: "Cargo from Liverpool to everywhere. Weather and rumours move it.", base: 120, vol: 0.2, seed: 67 },
  { symbol: "ALM", name: "Albion Motors", blurb: "Motor cars for those who can afford them. Jumpy.", base: 200, vol: 0.24, seed: 79 },
  { symbol: "IMR", name: "Imperial Rubber", blurb: "Plantation rubber. Cheap, wild and not for the faint-hearted.", base: 8, vol: 0.3, seed: 97 }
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

// How many shares of each stock a player may hold at their rank.
export function holdCap(rankLevel: number): number {
  return Math.max(1, rankLevel) * 100;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
