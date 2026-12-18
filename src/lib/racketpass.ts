// The Racket Pass: the season's 50 tiers, what each one gives, how Stars are earned, and the daily and weekly
// contracts. Pure data and sums, safe for server and browser. The database side is in lib/racketpass-server.ts.
//
// One season runs from one game reset to the next. Everyone gets the Free track. The Gold track costs £9.99 by
// card; Gold+ is £19.99 and also skips 10 tiers (card only, never gold coins). Any tier can be skipped for 10 gold.
// For test rounds GOLD_FREE (below) hands everyone the Gold track for nothing.
// Rewards marked "unlock" are permanent: they are kept through every reset (see PERMANENT below).
import type { SupplyKey } from "@/lib/supplies";

export const PASS_NAME = "The Racket Pass";
export const PASS_TIERS = 50;
export const STARS_PER_TIER = 1_000;

// Prices. Pence are what Stripe charges.
export const PASS_PRICES = {
  pass: { label: "Gold Pass", price: "£9.99", pence: 999, gold: 90, skip: 0 },
  passplus: { label: "Gold+ Pass", price: "£19.99", pence: 1999, gold: 200, skip: 10 }
} as const;
export type PassPlan = keyof typeof PASS_PRICES;
export const SKIP_GOLD = 10; // gold for one tier
// While this is true, every player gets the Gold track for free (it unlocks the next time they open the game).
// Set it back to false to start charging again. Anyone who already got it keeps it for the rest of the season.
export const GOLD_FREE = true;

// ---------- Rewards ----------
export type UnlockKey =
  | "safehouse"
  | "safehouse_half"
  | "car_packard"
  | "armour"
  | "glow"
  | "title_mademan"
  | "title_racketeer"
  | "car_golden";

export type Reward =
  | { kind: "cash"; amount: number }
  | { kind: "bullets"; amount: number }
  | { kind: "gold"; amount: number }
  | { kind: "item"; key: SupplyKey; amount: number }
  | { kind: "unlock"; key: UnlockKey };

// What each permanent unlock is, and what it gives back after a reset.
export const UNLOCKS: Record<UnlockKey, { name: string; short: string; car?: string; protection?: string }> = {
  safehouse: { name: "Safe House", short: "Safe House" },
  safehouse_half: { name: "Safe house fee halved", short: "Half-price safe house" },
  car_packard: { name: "Packard Twelve 'The Racket'", short: "Exclusive car", car: "racket_packard" },
  armour: { name: "Armoured Limousine (level 6 protection)", short: "Armoured Limousine", protection: "protection:limousine" },
  glow: { name: "Gold name glow on Users Online", short: "Gold name glow" },
  title_mademan: { name: 'Title: "Made Man"', short: "Made Man" },
  title_racketeer: { name: 'Title: "Racketeer"', short: "Racketeer" },
  car_golden: { name: "Golden Duesenberg SJ", short: "Legendary car", car: "racket_golden_sj" }
};
export const TITLE_OF: Partial<Record<UnlockKey, string>> = { title_racketeer: "Racketeer", title_mademan: "Made Man" };

const c = (amount: number): Reward => ({ kind: "cash", amount });
const b = (amount: number): Reward => ({ kind: "bullets", amount });
const g = (amount: number): Reward => ({ kind: "gold", amount });
const it = (key: SupplyKey, amount = 1): Reward => ({ kind: "item", key, amount });
const u = (key: UnlockKey): Reward => ({ kind: "unlock", key });

// Index 0 is tier 1. Each tier has a Free reward list and a Gold reward list.
export const TIERS: { free: Reward[]; gold: Reward[] }[] = [
  // 1-10
  { free: [c(25_000), it("lootbox")], gold: [u("safehouse")] },
  { free: [it("coffee")], gold: [c(100_000)] },
  { free: [b(250)], gold: [b(1_000)] },
  { free: [c(50_000)], gold: [it("lootbox", 2)] },
  { free: [it("lootbox")], gold: [c(150_000)] },
  { free: [it("beer")], gold: [it("coffee", 3)] },
  { free: [c(75_000)], gold: [b(1_500)] },
  { free: [b(500)], gold: [it("ticket", 3)] },
  { free: [it("ticket")], gold: [c(200_000)] },
  { free: [b(500), it("lootbox", 2)], gold: [u("safehouse_half")] },
  // 11-20
  { free: [c(100_000)], gold: [c(250_000)] },
  { free: [it("coffee")], gold: [b(2_000)] },
  { free: [b(750)], gold: [it("lootbox", 3)] },
  { free: [it("lootbox")], gold: [g(5)] },
  { free: [c(125_000)], gold: [c(300_000)] },
  { free: [it("beer")], gold: [it("joint", 2)] },
  { free: [b(1_000)], gold: [b(2_500)] },
  { free: [it("ticket")], gold: [c(400_000)] },
  { free: [c(150_000)], gold: [it("lootbox", 3)] },
  { free: [it("lootbox", 3)], gold: [u("car_packard")] },
  // 21-30
  { free: [c(175_000)], gold: [c(500_000)] },
  { free: [b(1_250)], gold: [b(3_000)] },
  { free: [it("coffee")], gold: [it("lootbox", 4)] },
  { free: [c(200_000)], gold: [g(10)] },
  { free: [it("lootbox")], gold: [c(600_000)] },
  { free: [it("beer")], gold: [it("joint", 3)] },
  { free: [b(1_500)], gold: [b(4_000)] },
  { free: [c(250_000)], gold: [c(750_000)] },
  { free: [it("ticket")], gold: [it("lootbox", 4)] },
  { free: [g(5)], gold: [u("armour")] },
  // 31-40
  { free: [c(300_000)], gold: [c(1_000_000)] },
  { free: [b(2_000)], gold: [b(5_000)] },
  { free: [it("lootbox")], gold: [it("lootbox", 5)] },
  { free: [c(350_000)], gold: [g(10)] },
  { free: [it("coffee")], gold: [c(1_250_000)] },
  { free: [b(2_500)], gold: [b(6_000)] },
  { free: [it("beer")], gold: [it("lootbox", 5)] },
  { free: [c(400_000)], gold: [c(1_500_000)] },
  { free: [it("lootbox")], gold: [g(15)] },
  { free: [it("ticket", 5)], gold: [u("glow")] },
  // 41-50
  { free: [c(500_000)], gold: [c(2_000_000)] },
  { free: [b(3_000)], gold: [b(8_000)] },
  { free: [it("lootbox", 2)], gold: [it("lootbox", 6)] },
  { free: [c(600_000)], gold: [g(20)] },
  { free: [it("coffee")], gold: [c(2_500_000)] },
  { free: [b(4_000)], gold: [b(10_000)] },
  { free: [it("lootbox", 2)], gold: [it("lootbox", 8)] },
  { free: [c(750_000)], gold: [c(3_000_000)] },
  { free: [b(5_000)], gold: [g(25)] },
  { free: [u("title_mademan")], gold: [u("title_racketeer"), g(50), u("car_golden")] }
];

// The big tiers (every 10th) get the large card and the reveal.
export const isMilestone = (tier: number) => tier % 10 === 0 || tier === 1;

// ---------- Stars ----------
// Everyday play gives Stars, at most DAILY_PLAY_CAP a day. Contracts and login streaks come on top.
// 1,500 a day means a busy player can clear a tier and a half a day from play alone.
export const DAILY_PLAY_CAP = 1_500;
export type Counters = { crimes: number; thefts: number; crates: number; busts: number; ocs: number };
export const PLAY_STARS: Record<keyof Counters, number> = { crimes: 2, thefts: 5, crates: 0.1, busts: 5, ocs: 50 };
export const PLAY_LABELS: Record<keyof Counters, string> = {
  crimes: "Each crime pulled off",
  thefts: "Each car stolen",
  crates: "Every 10 crates of booze sold",
  busts: "Each player busted out of jail",
  ocs: "Each organised crime"
};

export function playStars(base: Partial<Counters> | null | undefined, now: Counters): number {
  let s = 0;
  for (const k of Object.keys(PLAY_STARS) as (keyof Counters)[]) {
    s += Math.max(0, now[k] - Number(base?.[k] ?? now[k])) * PLAY_STARS[k];
  }
  return Math.min(DAILY_PLAY_CAP, Math.floor(s));
}

// Login streak bonuses: on day 3, then every 7th day (the 14th is the big one).
export function streakBonus(streak: number): number {
  if (streak === 3) return 300;
  if (streak > 0 && streak % 14 === 0) return 1_500;
  if (streak > 0 && streak % 7 === 0) return 700;
  return 0;
}

// ---------- Contracts ----------
export type ContractKind = keyof Counters;
export type Contract = { key: string; kind: ContractKind; target: number; stars: number; text: string };

const CONTRACT_TEXT: Record<ContractKind, (n: number) => string> = {
  crimes: (n) => `Pull off ${n} crimes`,
  thefts: (n) => `Steal ${n} car${n === 1 ? "" : "s"}`,
  crates: (n) => `Sell ${n} crates of booze`,
  busts: (n) => `Bust ${n} player${n === 1 ? "" : "s"} out of jail`,
  ocs: (n) => `Take part in ${n === 1 ? "an organised crime" : `${n} organised crimes`}`
};

// Targets grow with rank so the contracts stay a fair day's (or week's) work. Car theft opens at rank 3.
function targetFor(kind: ContractKind, rank: number, weekly: boolean): number {
  const r = Math.max(1, Math.min(13, rank));
  const crateShelf = [3, 4, 6, 9, 14, 22, 36, 60, 100, 160, 250, 350, 450][r - 1];
  const day: Record<ContractKind, number> = {
    crimes: 15 + r * 2,
    thefts: 3 + Math.floor(r / 3),
    crates: Math.min(400, Math.max(10, crateShelf * 3)),
    busts: 3,
    ocs: 1
  };
  const week: Record<ContractKind, number> = {
    crimes: 120 + r * 12,
    thefts: 20 + r * 2,
    crates: Math.min(2_500, Math.max(60, crateShelf * 18)),
    busts: 20,
    ocs: 5
  };
  return (weekly ? week : day)[kind];
}

// A small, stable hash so everyone gets the same contracts on the same day.
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Three contracts out of the five kinds, picked by the day (or week). Below rank 3 car theft is left out.
export function pickContracts(seed: string, rank: number, weekly: boolean): Contract[] {
  const kinds: ContractKind[] = ["crimes", "thefts", "crates", "busts", "ocs"].filter((k) => k !== "thefts" || rank >= 3) as ContractKind[];
  const pool = [...kinds].sort((a, b) => hash(`${seed}:${a}`) - hash(`${seed}:${b}`));
  return pool.slice(0, 3).map((kind) => {
    const target = targetFor(kind, rank, weekly);
    return { key: `${weekly ? "w" : "d"}:${kind}`, kind, target, stars: weekly ? 1_500 : 250, text: CONTRACT_TEXT[kind](target) };
  });
}

// ---------- Tiers ----------
export function tierOf(stars: number, skip: number): number {
  return Math.max(0, Math.min(PASS_TIERS, Math.floor(stars / STARS_PER_TIER) + skip));
}

// UK calendar day ("2026-12-17") and the Monday that starts its week.
export function ukDay(at = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
}
export function ukWeek(at = Date.now()): string {
  const day = ukDay(at);
  const d = new Date(`${day}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7; // days since Monday
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}
export function dayBefore(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// A reward in a few words, for the cards.
export function rewardLabel(r: Reward): string {
  if (r.kind === "cash") return `£${r.amount >= 1_000_000 ? `${r.amount / 1_000_000}m` : `${Math.round(r.amount / 1000)}k`}`;
  if (r.kind === "bullets") return `${r.amount.toLocaleString("en-GB")} bullets`;
  if (r.kind === "gold") return `${r.amount} gold`;
  if (r.kind === "unlock") return UNLOCKS[r.key].short;
  const names: Partial<Record<SupplyKey, string>> = { coffee: "Coffee", beer: "Beer", ticket: "Railway Pass", lootbox: "Loot Box", joint: "Joint", cigarettes: "Cigarettes" };
  const n = names[r.key] ?? r.key;
  return r.amount > 1 ? `${n} ×${r.amount}` : n;
}
