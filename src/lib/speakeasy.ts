// The Speakeasy: Eddie's bar, one in every city, run by the house. Pure data, safe for server and browser.
// Each drink does one thing and then has its own wait. Prices grow with rank so the bar stays worth a visit.
// When each drink was last bought is kept in the player's suppliesUsedAt record, under "bar:<key>",
// so the bar needs nothing new in the database. A boost drink is working for BOOST_MINUTES after it is bought.

export type DrinkEffect =
  | { kind: "health"; amount: number } // health, never past 100
  | { kind: "energy"; share: number } // this share of a full tank, never past full
  | { kind: "moonshine"; share: number; hurt: number } // energy, but it costs some health
  | { kind: "pay"; boost: number } // crimes pay this much more for BOOST_MINUTES
  | { kind: "xp"; boost: number }; // crimes give this much more XP for BOOST_MINUTES

export type Drink = {
  key: string; // the booze key, which is also its picture: /images/<key>.webp
  name: string;
  line: string; // what Eddie says as he pours it
  note: string; // what it does, in words
  effect: DrinkEffect;
  price: number; // at Scum; see drinkPrice for higher ranks
  waitMin: number; // minutes before you can have another of the same
};

export const BOOST_MINUTES = 30;

// Switch: while this is false Eddie serves nothing (no drinks, no tips). Players can look around, but every order is turned away.
export const SPEAKEASY_OPEN = false;
export const CLOSED_TEXT = "Eddie's restocking the bar. Nothing's being served right now. Come back soon, pal.";

export const DRINKS: Drink[] = [
  {
    key: "stout",
    name: "Pint of Beer",
    line: "A proper pint. Puts a bit of colour back in your cheeks.",
    note: "+20 health",
    effect: { kind: "health", amount: 20 },
    price: 100,
    waitMin: 15
  },
  {
    key: "gin",
    name: "Gin and Tonic",
    line: "Sharp and cold. Wakes a man right up.",
    note: "+15% of your energy tank",
    effect: { kind: "energy", share: 0.15 },
    price: 250,
    waitMin: 30
  },
  {
    key: "port",
    name: "Glass of Port",
    line: "Warm as a fireside. Sit down a minute.",
    note: "+40 health",
    effect: { kind: "health", amount: 40 },
    price: 200,
    waitMin: 60
  },
  {
    key: "rum",
    name: "Dutch Courage",
    line: "Navy rum. You'll walk out of here bolder than you came in.",
    note: `Crimes pay 15% more for ${BOOST_MINUTES} minutes`,
    effect: { kind: "pay", boost: 0.15 },
    price: 500,
    waitMin: 120
  },
  {
    key: "irish",
    name: "Bathtub Moonshine",
    line: "Made it myself. Don't ask what's in it.",
    note: "+35% of your energy tank, but -15 health",
    effect: { kind: "moonshine", share: 0.35, hurt: 15 },
    price: 300,
    waitMin: 60
  },
  {
    key: "scotch",
    name: "Single Malt",
    line: "Sip it slow. Clears the head, sharpens the mind.",
    note: `Crimes give 15% more XP for ${BOOST_MINUTES} minutes`,
    effect: { kind: "xp", boost: 0.15 },
    price: 500,
    waitMin: 120
  },
  {
    key: "brandy",
    name: "Brandy Snifter",
    line: "The good stuff. Fit for a man going places.",
    note: "+30% of your energy tank",
    effect: { kind: "energy", share: 0.3 },
    price: 600,
    waitMin: 120
  },
  {
    key: "champagne",
    name: "Champagne",
    line: "Celebrating something? Pop goes the cork.",
    note: "+50% of your energy tank",
    effect: { kind: "energy", share: 0.5 },
    price: 1500,
    waitMin: 240
  }
];

// Eddie's word on the street: a tip costs this at Scum (see drinkPrice), and he gives one every TIP_WAIT_MIN.
export const TIP_PRICE = 100;
export const TIP_WAIT_MIN = 15;
export const TIP_KEY = "tip";

// Prices go up with rank: these are the multipliers for ranks 1 to 13.
const RANK_PRICE = [1, 1.5, 2, 3, 4, 6, 8, 11, 15, 20, 28, 40, 60];
export function drinkPrice(base: number, rankLevel: number): number {
  const r = Math.min(13, Math.max(1, Math.floor(Number(rankLevel) || 1)));
  return Math.max(10, Math.round((base * RANK_PRICE[r - 1]) / 10) * 10);
}

export const drinkByKey = (key: string) => DRINKS.find((d) => d.key === key);
export const barKey = (key: string) => `bar:${key}`;

// When a bar drink (or a tip) was last bought, from the player's suppliesUsedAt record. 0 if never.
export function barUsedAt(raw: unknown, key: string): number {
  if (!raw || typeof raw !== "object") return 0;
  const v = (raw as Record<string, unknown>)[barKey(key)];
  const t = typeof v === "string" || typeof v === "number" ? new Date(v).getTime() : 0;
  return Number.isFinite(t) ? t : 0;
}

// Seconds before another can be bought (0 when it can).
export function barWaitLeft(raw: unknown, key: string, waitMin: number, now = Date.now()): number {
  const at = barUsedAt(raw, key);
  if (!at) return 0;
  return Math.max(0, Math.ceil((at + waitMin * 60_000 - now) / 1000));
}

// Seconds left on a boost drink that is still working (0 when none is).
export function boostLeft(raw: unknown, kind: "pay" | "xp", now = Date.now()): number {
  const d = DRINKS.find((x) => x.effect.kind === kind);
  if (!d) return 0;
  const at = barUsedAt(raw, d.key);
  if (!at) return 0;
  return Math.max(0, Math.ceil((at + BOOST_MINUTES * 60_000 - now) / 1000));
}

// How much a running boost adds: 0.15 while the drink is working, 0 otherwise.
export function boostNow(raw: unknown, kind: "pay" | "xp", now = Date.now()): number {
  const d = DRINKS.find((x) => x.effect.kind === kind);
  if (!d || boostLeft(raw, kind, now) <= 0) return 0;
  const e = d.effect;
  return e.kind === "pay" || e.kind === "xp" ? e.boost : 0;
}

// What Eddie says when you walk up to the bar.
export const EDDIE_GREETINGS = [
  "What'll it be, pal?",
  "Keep your voice down. The walls have ears.",
  "Evening. First one's not free, mind.",
  "You look like a man who needs a drink.",
  "Sit yourself down. I'll see you right."
];
