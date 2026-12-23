// The Christmas event: snow, ornaments that turn up while you play, and the Ornament Store.
// Everything for it lives in this folder. Safe for the browser and the server. Change the prices here.
//
// It switches itself on every year: ornaments and snow from 1 December to New Year's Eve (31 December).
// The Ornament Store stays open until 3 January so ornaments can still be traded in. Ornaments you
// still have are kept for next year.

const month = (now: number) => new Date(now).getUTCMonth(); // 11 = December. UK time is UTC in winter.
const day = (now: number) => new Date(now).getUTCDate();

// The ornaments and the Ornament Store are switched off. Set this to true to bring them back.
// (The snow still falls in December either way.)
export const ORNAMENTS_ENABLED = true;

export const christmasOn = (now: number = Date.now()) => month(now) === 11;
export const storeOpen = (now: number = Date.now()) =>
  ORNAMENTS_ENABLED && (month(now) === 11 || (month(now) === 0 && day(now) <= 3));

// Whole days left of the event, counting today.
export function daysLeft(now: number = Date.now()): number {
  if (!christmasOn(now)) return 0;
  return 32 - day(now);
}

export type OrnamentKind = "blue" | "green" | "red" | "gold";

// Each colour is worth its own amount. weight is how often it turns up, out of 100.
export const ORNAMENT_KINDS: Record<OrnamentKind, { name: string; value: number; weight: number }> = {
  blue: { name: "Blue bauble", value: 1, weight: 40 },
  green: { name: "Green bauble", value: 2, weight: 30 },
  red: { name: "Red bauble", value: 3, weight: 20 },
  gold: { name: "Gold bauble", value: 5, weight: 10 }
};

// An ornament turns up on nearly every new screen. To stop anyone flicking through pages to farm them:
// at least this long between two, a chance each time, and a limit per day.
export const SCREEN_CHANCE = 0.6;
export const MIN_GAP_MS = 20_000;
export const DAILY_SPAWNS = 1_000_000;
// It hangs about for half a minute, and stays put (it just moves) when you change screen.
export const ORNAMENT_LIFE_MS = 30_000;

// What an ornament is worth in the store.
export const CASH_PER_ORNAMENT = 100_000_000;
export const ENERGY_REFILL_COST = 50;
export const BULLET_PACK = { cost: 20, bullets: 50 };
