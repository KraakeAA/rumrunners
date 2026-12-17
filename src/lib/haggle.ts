// Haggling over prices on the Bootlegging and Smuggling pages. Pure rules, safe for server and browser.
//
// A player can try to talk the prices in the city they are standing in up (to sell dear) or down (to buy cheap).
// Each success moves every price there by HAGGLE_STEP for that player only, at most HAGGLE_MAX steps either way.
// Every try, won or lost, starts a HAGGLE_WAIT_MS wait before the next. Buying anything ends the deal, and so does
// leaving the city: prices go back to normal. The chance grows with rank and with every try they have ever made.
//
// It is kept on the player's suppliesUsedAt record, so no new database column is needed: booze under "haggle",
// cigarettes and cigars (Smuggling) under "haggleSmokes". The two deals, waits and practice are separate.

export const HAGGLE_KEY = "haggle";
export const HAGGLE_SMOKES_KEY = "haggleSmokes";
export const HAGGLE_STEP = 0.04; // each success moves prices by 4%
export const HAGGLE_MAX = 2; // at most 2 steps up or 2 steps down (8%)
export const HAGGLE_WAIT_MS = 5 * 60_000; // 5 minutes between tries

// The chance of a try working: 30% at Scum, +2.5% a rank, +0.5% for every try ever made (up to +20%), never over 85%.
export function haggleChance(rankLevel: number, tries: number): number {
  const rank = Math.max(1, Math.min(13, Math.floor(rankLevel)));
  const practice = Math.min(0.2, Math.max(0, tries) * 0.005);
  return Math.min(0.85, 0.3 + (rank - 1) * 0.025 + practice);
}

export type Haggle = { city: string | null; level: number; at: number; tries: number };

// The haggle saved on the player, tidied up. A deal made in another city doesn't count here.
export function haggleOf(raw: unknown, key: string = HAGGLE_KEY): Haggle {
  const o = raw && typeof raw === "object" ? ((raw as Record<string, unknown>)[key] as Record<string, unknown> | undefined) : undefined;
  const level = Math.max(-HAGGLE_MAX, Math.min(HAGGLE_MAX, Math.round(Number(o?.level) || 0)));
  const at = Number(o?.at) || 0;
  const tries = Math.max(0, Math.floor(Number(o?.tries) || 0));
  const city = typeof o?.city === "string" ? o.city : null;
  return { city, level, at, tries };
}

// The deal in force in this city: -2 to +2 steps.
export function haggleLevelIn(h: Haggle, city: string): number {
  return h.city === city ? h.level : 0;
}

// Seconds before the next try (0 when one can be made).
export function haggleWaitLeft(h: Haggle, now = Date.now()): number {
  if (!h.at) return 0;
  return Math.max(0, Math.ceil((h.at + HAGGLE_WAIT_MS - now) / 1000));
}

// A price with the deal applied. Dear prices are rounded to the nearest £5, cheap ones (under £500) to the nearest £1,
// so even a cheap case of cigarettes moves a little with each step.
export function haggledPrice(price: number, level: number): number {
  if (!level) return price;
  const raw = price * (1 + level * HAGGLE_STEP);
  return price >= 500 ? Math.max(5, Math.round(raw / 5) * 5) : Math.max(1, Math.round(raw));
}

// The suppliesUsedAt record with a new haggle saved in it (everything else is kept).
export function withHaggle(raw: unknown, h: Haggle, key: string = HAGGLE_KEY): Record<string, unknown> {
  const prev = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { ...prev, [key]: h };
}
