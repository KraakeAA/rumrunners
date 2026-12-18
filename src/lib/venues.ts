import { wealthStatus } from "@/lib/wealth";

// Shared settings and helpers for player-owned casinos and bullet factories.
// Pure data, no database access, so the server and the browser can both use it.

export type CityInfo = { name: string; region: string };

export const CITY_LIST: CityInfo[] = [
  { name: "London", region: "Greater London" },
  { name: "Birmingham", region: "West Midlands" },
  { name: "Manchester", region: "Greater Manchester" },
  { name: "Liverpool", region: "Merseyside" },
  { name: "Glasgow", region: "Scotland" }
];

export const CITIES = CITY_LIST.map((c) => c.name);

export type CasinoGameKey = "Slots" | "Keno" | "Blackjack" | "Roulette" | "Poker" | "Racetrack";

export type CasinoGameDef = {
  key: CasinoGameKey;
  label: string; // shown to players
  price: number; // cost to buy an unowned casino
  topMultiplier: number; // biggest payout multiplier (keep in sync with casino.ts)
};

// Prices follow how hard a casino is to bust (win all its chips and take it over): a bigger top
// payout is harder to bust, so the dearer it is.
// To make another game ownable later, add it here and call runWager() from its route.
export const CASINO_GAMES: CasinoGameDef[] = [
  { key: "Slots", label: "Slot Machines", price: 1_000_000, topMultiplier: 100 },
  { key: "Keno", label: "Keno", price: 1_000_000, topMultiplier: 10_000 },
  { key: "Blackjack", label: "Blackjack", price: 750_000, topMultiplier: 2.5 },
  { key: "Roulette", label: "Roulette", price: 500_000, topMultiplier: 36 },
  { key: "Poker", label: "Jacks or Better", price: 750_000, topMultiplier: 800 },
  { key: "Racetrack", label: "Racetrack", price: 500_000, topMultiplier: 11 }
];

export function casinoDef(key: string): CasinoGameDef {
  return CASINO_GAMES.find((g) => g.key === key) ?? CASINO_GAMES[0];
}

// Max bet of a house-run casino, and the starting max bet of a newly bought one.
export const HOUSE_MAX_BET = 2_500;
// The lowest an owner can set a casino's maximum bet. Nobody can set it lower.
export const MIN_OWNER_MAX_BET = 2_500;
// The lowest a player may bet at any casino table.
export const MIN_BET = 100;

// War is always run by the house and can never be bought. Its stakes and wins
// are the way money goes into and out of the game, so its limit is higher.
export const HOUSE_ONLY_GAMES: string[] = ["War", "Plinko"];
export const WAR_MAX_BET = 100_000;
// Plinko is run by Rumrunners itself, in every city, and can never be bought.
export const PLINKO_MAX_BET = 100_000;
export const isHouseOnly = (game: string) => HOUSE_ONLY_GAMES.includes(game);
export const houseMaxBet = (game: string) => (game === "War" ? WAR_MAX_BET : game === "Plinko" ? PLINKO_MAX_BET : HOUSE_MAX_BET);
// An owner can set any maximum bet up to this. The top value means "no limit".
export const ABSOLUTE_MAX_BET = 1_000_000_000_000_000;
export const UNLIMITED_BET = ABSOLUTE_MAX_BET;
// Slots players change their bet in these steps, so a Slots owner can only set a maximum bet from this list
// (anything else would be a limit players could not reach with the buttons).
export const SLOT_MAX_BETS = [
  2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000,
  50_000_000, 100_000_000, 250_000_000, 500_000_000, 1_000_000_000, 2_500_000_000, 5_000_000_000, 10_000_000_000,
  25_000_000_000, 50_000_000_000, 100_000_000_000, 250_000_000_000, 500_000_000_000, 1_000_000_000_000, 10_000_000_000_000,
  100_000_000_000_000
];
// The biggest allowed Slots maximum bet that is not above n.
export const snapSlotMaxBet = (n: number) => [...SLOT_MAX_BETS].reverse().find((v) => v <= n) ?? SLOT_MAX_BETS[0];
export const betText = (n: number) => (n >= UNLIMITED_BET ? "No limit" : `£${n.toLocaleString("en-GB")}`);

export const FACTORY = {
  price: 1_500_000, // cost to buy an unowned factory
  steelCost: 1_000, // charged to the owner's cash on hand for every batch
  batchSize: 1_500, // bullets produced per batch
  intervalMs: 30 * 60 * 1000, // one batch every 30 minutes
  defaultPrice: 3, // starting price per bullet
  maxPrice: 1_000,
  maxCatchUpRuns: 200, // most batches settled in a single catch-up
  meltFeePerBullet: 10, // cash a melt costs for every bullet it gives
  meltOwnerPercent: 10 // share of that fee the factory owner keeps; the rest leaves the game
};

// Shown next to an owner's name, based on their cash on hand.
export function wealthLabel(cash: number): string {
  return wealthStatus(cash, 0);
}

// How long a casino stays shut after a new owner takes it, so they can stock it.
export const OPENING_WINDOW_MS = 5 * 60 * 1000;

export type CasinoView = {
  id: string;
  city: string;
  game: string;
  label: string;
  ownerId: string | null;
  ownerName: string | null;
  ownerCrewColor: string | null;
  ownerWealth: string | null;
  maxBet: number;
  price: number;
  topMultiplier: number;
  isMine: boolean;
  // When a newly owned casino opens for play (ISO time), if it is still shut.
  openAt: string | null;
  // True while the casino is held by the Escrow agent: nobody can play at it.
  inEscrow: boolean;
  // Only sent to the owner:
  chips?: number;
  profit?: number;
  plays?: number;
  wagered?: number;
  ownerCash?: number;
  ownedSince?: string | null;
  // Slots only, sent to the owner: the two shared jackpot pots, and what this casino has paid into them.
  jackpots?: { double: number; triple: number; fed: number };
};

export type FactoryView = {
  id: string;
  city: string;
  ownerId: string | null;
  ownerName: string | null;
  ownerWealth: string | null;
  stock: number;
  pricePerBullet: number;
  price: number;
  steelCost: number;
  batchSize: number;
  intervalMs: number;
  isMine: boolean;
  nextRunAt: string | null;
  // Only sent to the owner:
  ownerCash?: number;
  totalProduced?: number;
  revenue?: number;
  meltEarned?: number;
};

export type VenueData = {
  currentCity: string;
  me: { money: number; bullets: number };
  casinos: CasinoView[];
  factories: FactoryView[];
  // Who holds Boss of Britain and each city's Guv'nor (a missing city means the seat is empty).
  boss: string | null;
    guvnors: Record<string, string>;
  // Plinko's maximum bet, the same in every city (set by the head administrator on the Plinko page).
  plinkoMaxBet?: number;
};
