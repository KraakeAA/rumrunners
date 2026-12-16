// The Speakeasy: Eddie's bar, one in every city, run by the house. Pure data, safe for server and browser.
// Each drink gives a boost to one part of the game for a while, then has its own wait before you can have another.
// The dearer the drink, the longer the boost. Prices grow with rank so the bar stays worth a visit.
// When each drink was last bought is kept in the player's suppliesUsedAt record, under "bar:<key>",
// so the bar needs nothing new in the database.
// A boost keeps working after the bar shuts: only buying needs the bar to be open.

// What a drink boosts. Where each one is used:
//   pay    crime cash                      src/app/api/game/crime/route.ts
//   xp     crime XP                        src/app/api/game/crime/route.ts
//   find   chance of finding items on crimes src/app/api/game/crime/route.ts
//   theft  auto theft chance               src/app/api/game/autotheft/route.ts
//   bust   chance of busting someone out   src/app/api/game/jail/route.ts
//   trade  bootlegging and smuggling sales src/app/api/game/bootlegging/route.ts, src/app/api/game/smuggling/route.ts
//   heat   border heat from a crossing     src/app/api/travel/route.ts
//   gym    gym training XP                 src/app/api/gym/route.ts
export type BoostKind = "pay" | "xp" | "find" | "theft" | "bust" | "trade" | "heat" | "gym";

export type Drink = {
  key: string; // the booze key, which is also its picture: /images/<key>.webp
  name: string;
  line: string; // what Eddie says as he pours it
  note: string; // what it does, in words
  boost: BoostKind;
  amount: number; // how strong: 0.15 = 15% more (for heat, the share taken off; for find, how many times the chance)
  boostMin: number; // how long the boost lasts
  waitMin: number; // minutes before you can have another of the same
  price: number; // cash drinks: the price at Scum, which goes up with rank (see drinkPrice)
  gold?: [number, number, number, number]; // gold drinks: the gold price for ranks 1-3, 4-6, 7-11 and 12-13 (price is then unused)
};

// Master switch: while this is false Eddie serves nothing, whatever the time.
export const SPEAKEASY_OPEN = true;
export const CLOSED_TEXT = "Eddie's restocking the bar. Nothing's being served right now. Come back soon, pal.";

// Opening hours, in each player's own local time: from OPEN_HOUR in the evening until CLOSE_HOUR in the small hours.
export const OPEN_HOUR = 18; // 6pm
export const CLOSE_HOUR = 2; // 2am

export const DRINKS: Drink[] = [
  {
    key: "stout",
    name: "Prison Brew",
    line: "Brewed by a fella who did ten years in Pentonville. You'll know your way round a cell door after this.",
    note: "Breaking players out of jail: +10% chance",
    boost: "bust",
    amount: 0.1,
    boostMin: 30,
    waitMin: 60,
    price: 50
  },
  {
    key: "gin",
    name: "Mother's Ruin",
    line: "Steadies the hands. Good for a quiet bit of hot-wiring.",
    note: "Auto theft: +10% chance (up to 60%)",
    boost: "theft",
    amount: 0.1,
    boostMin: 30,
    waitMin: 60,
    price: 75
  },
  {
    key: "rum",
    name: "Dutch Courage",
    line: "Navy rum. You'll walk out of here bolder than you came in.",
    note: "Crimes pay 25% more",
    boost: "pay",
    amount: 0.25,
    boostMin: 45,
    waitMin: 120,
    price: 40
  },
  {
    key: "port",
    name: "Merchant's Port",
    line: "What the wine men drink when they're closing a deal. Talk them up, pal.",
    note: "Bootlegging and smuggling sales pay 10% more",
    boost: "trade",
    amount: 0.1,
    boostMin: 45,
    waitMin: 120,
    price: 0,
    gold: [5, 10, 15, 20]
  },
  {
    key: "irish",
    name: "Smuggler's Tipple",
    line: "Made it myself. Coppers at the border can smell fear, not this.",
    note: "Border heat from crossing is halved",
    boost: "heat",
    amount: 0.5,
    boostMin: 45,
    waitMin: 120,
    price: 100
  },
  {
    key: "scotch",
    name: "Single Malt",
    line: "Sip it slow. Clears the head, sharpens the mind.",
    note: "Crimes give 15% more XP",
    boost: "xp",
    amount: 0.15,
    boostMin: 60,
    waitMin: 180,
    price: 100
  },
  {
    key: "brandy",
    name: "Fighter's Brandy",
    line: "What the boxers drink between rounds. Go and hit the bag.",
    note: "Gym training gives 20% more XP",
    boost: "gym",
    amount: 0.2,
    boostMin: 60,
    waitMin: 180,
    price: 100
  },
  {
    key: "champagne",
    name: "The Big Night",
    line: "Pop goes the cork. Lady Luck's buying tonight.",
    note: "Double the chance of finding items on crimes",
    boost: "find",
    amount: 2,
    boostMin: 120,
    waitMin: 360,
    price: 0,
    gold: [10, 15, 20, 25]
  }
];

// Eddie's word on the street: a tip costs this at Scum (see drinkPrice), and he gives one every TIP_WAIT_MIN.
export const TIP_PRICE = 25;
export const TIP_WAIT_MIN = 15;
export const TIP_KEY = "tip";

// Cash prices go up with rank, about as fast as what each rank earns: these are the multipliers for ranks 1 to 13.
// A top rank earns roughly 150 to 250 times what a Scum does, so a drink costs a similar share at every rank.
const RANK_PRICE = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 40, 60, 90, 140, 200];
const rankOf = (rankLevel: number) => Math.min(13, Math.max(1, Math.floor(Number(rankLevel) || 1)));
export function cashPrice(base: number, rankLevel: number): number {
  return Math.max(5, Math.round((base * RANK_PRICE[rankOf(rankLevel) - 1]) / 5) * 5);
}

// Gold drinks step up by tier, the same rank groups as the Major crimes: ranks 1-3, 4-6, 7-11 and 12-13.
export function rankTier(rankLevel: number): number {
  const r = rankOf(rankLevel);
  return r <= 3 ? 0 : r <= 6 ? 1 : r <= 11 ? 2 : 3;
}

// What a drink costs this player, and in what.
export function drinkPrice(d: Drink, rankLevel: number): { amount: number; currency: "cash" | "gold" } {
  if (d.gold) return { amount: d.gold[rankTier(rankLevel)], currency: "gold" };
  return { amount: cashPrice(d.price, rankLevel), currency: "cash" };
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

// Seconds left on a drink's boost (0 when it has worn off).
export function drinkBoostLeft(raw: unknown, d: Drink, now = Date.now()): number {
  const at = barUsedAt(raw, d.key);
  if (!at) return 0;
  return Math.max(0, Math.ceil((at + d.boostMin * 60_000 - now) / 1000));
}

// How strong a boost is right now: the drink's amount while it is working, 0 otherwise.
export function boostNow(raw: unknown, kind: BoostKind, now = Date.now()): number {
  const d = DRINKS.find((x) => x.boost === kind);
  if (!d || drinkBoostLeft(raw, d, now) <= 0) return 0;
  return d.amount;
}

// The player's own timezone, as their browser reports it (e.g. "America/New_York"). Anything missing or not a real
// timezone falls back to UK time.
export function safeZone(tz: unknown): string {
  if (typeof tz !== "string" || tz.length > 64 || !/^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+)*$/.test(tz)) return "Europe/London";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return tz;
  } catch {
    return "Europe/London";
  }
}

// The hour where the player lives right now, with minutes as a fraction (19.5 = half past seven in the evening).
function localHour(now: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", hour12: false, timeZone: safeZone(tz) }).formatToParts(new Date(now));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h + m / 60;
}

// Is Eddie serving right now? Open from OPEN_HOUR until CLOSE_HOUR the next morning, in the player's own local time.
export function barOpenNow(now = Date.now(), tz = "Europe/London"): boolean {
  if (!SPEAKEASY_OPEN) return false;
  const h = localHour(now, tz);
  return OPEN_HOUR > CLOSE_HOUR ? h >= OPEN_HOUR || h < CLOSE_HOUR : h >= OPEN_HOUR && h < CLOSE_HOUR;
}

// Seconds until the bar next opens or shuts for this player, whichever comes next.
export function barChangeIn(now = Date.now(), tz = "Europe/London"): number {
  const h = localHour(now, tz);
  const target = barOpenNow(now, tz) ? CLOSE_HOUR : OPEN_HOUR;
  let diff = target - h;
  if (diff <= 0) diff += 24;
  return Math.max(60, Math.round(diff * 3600));
}

const clock = (h: number) => (h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h}am` : `${h - 12}pm`);
export const HOURS_TEXT = `Open ${clock(OPEN_HOUR)} till ${clock(CLOSE_HOUR)}, your local time.`;
export const SHUT_TEXT = `We're shut, pal. Doors open at ${clock(OPEN_HOUR)}. Come back after dark.`;

// What Eddie says when you walk up to the bar.
export const EDDIE_GREETINGS = [
  "What'll it be, pal?",
  "Keep your voice down. The walls have ears.",
  "Evening. First one's not free, mind.",
  "You look like a man who needs a drink.",
  "Sit yourself down. I'll see you right."
];
