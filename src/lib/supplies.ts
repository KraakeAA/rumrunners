// Supplies: things found on crimes that a player can use from the Items tab.
// Pure data, safe for server and browser.
// Each one is kept as an inventory item with itemType "supply:<key>". The quantity is how many uses are left:
// a packet of cigarettes adds 20 (one smoke a use), everything else adds 1.

export type SupplyKey = "cigarette" | "cigarettes" | "coffee" | "beer" | "joint" | "ticket" | "lootbox" | "birthday";

export type SupplyEffect =
  | { kind: "energy"; amount: number } // energy, never past the top of the tank
  | { kind: "health"; amount: number } // health, never past 100
  | { kind: "jail"; share: number; minutes: number } // for this many minutes, every jail sentence is cut by this share
  | { kind: "travel" } // clears the railway and driving waits
  | { kind: "crimes" } // every crime wait finishes at once (not major crimes)
  | { kind: "lootbox" } // 2 or 3 different prizes: cash, bullets, gold or an item
  | { kind: "gift"; cash: number; bullets: number; gold: number; car?: string }; // a set present: this cash, bullets, gold and maybe a car (a car key from lib/era.ts)

export type Supply = {
  key: SupplyKey;
  name: string;
  note: string;
  effect: SupplyEffect;
  uses: number; // uses added when one is found
  wait: string; // items that share a wait share this name
  waitMs: number; // wait after a use before that group can be used again (0 = none)
  button: string; // the word on the button
  image: string; // file name in public/images/items/supplies/
  found: string; // the line added to the crime result
};

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export const SUPPLIES: Supply[] = [
  {
    key: "cigarette",
    name: "Cigarette",
    note: "A single smoke to steady the nerves. Gives 200 energy.",
    effect: { kind: "energy", amount: 200 },
    uses: 1,
    wait: "smoke",
    waitMs: 2 * MINUTE,
    button: "Smoke",
    image: "cigarette",
    found: "You found a cigarette. It's in your Items."
  },
  {
    key: "cigarettes",
    name: "Packet of Cigarettes",
    note: "A packet of 20. Each smoke gives 200 energy. The packet is gone once all 20 are smoked.",
    effect: { kind: "energy", amount: 200 },
    uses: 20,
    wait: "smoke",
    waitMs: 2 * MINUTE,
    button: "Smoke one",
    image: "cigarettes",
    found: "You found a packet of 20 cigarettes. It's in your Items."
  },
  {
    key: "coffee",
    name: "Strong Coffee",
    note: "Black, strong and scalding. Gives 400 energy.",
    effect: { kind: "energy", amount: 400 },
    uses: 1,
    wait: "coffee",
    waitMs: 10 * MINUTE,
    button: "Drink",
    image: "coffee",
    found: "You found a strong coffee. It's in your Items."
  },
  {
    key: "beer",
    name: "Pint of Beer",
    note: "A quick pint and you're straight back out. Every crime wait finishes at once (not major crimes). Once an hour.",
    effect: { kind: "crimes" },
    uses: 1,
    wait: "beer",
    waitMs: HOUR,
    button: "Drink",
    image: "beer",
    found: "You found a pint of beer. It's in your Items."
  },
  {
    key: "joint",
    name: "Joint",
    note: "Calms you right down. For the next 10 minutes any jail time you get is cut in half, and if you're already inside, your time left is halved too. Once an hour.",
    effect: { kind: "jail", share: 0.5, minutes: 10 },
    uses: 1,
    wait: "joint",
    waitMs: HOUR,
    button: "Smoke",
    image: "joint",
    found: "You found a joint. It's in your Items."
  },
  {
    key: "ticket",
    name: "Free Railway Pass",
    note: "Clears your travel wait so you can travel again straight away.",
    effect: { kind: "travel" },
    uses: 1,
    wait: "ticket",
    waitMs: 0,
    button: "Use",
    image: "ticket",
    found: "You found a free railway pass. It's in your Items."
  },
  {
    key: "lootbox",
    name: "Loot Box",
    note: "A locked crate. Break it open for 2 or 3 different prizes: cash, bullets, gold or a useful item. The higher your rank, the more cash and bullets inside.",
    effect: { kind: "lootbox" },
    uses: 1,
    wait: "lootbox",
    waitMs: 0,
    button: "Open",
    image: "lootbox",
    found: "You found a locked loot box. It's in your Items."
  },
  {
    // The boss's birthday present to the city. Never found on crimes or in loot boxes: an admin hands it out
    // as a gift on a forum post (pick "Birthday Present" as the item). Change the amounts on the effect line.
    key: "birthday",
    name: "Birthday Present",
    note: "It's Lawyer's birthday, and everyone gets a present. Unwrap it for cash, bullets, gold and Lawyer's Birthday Bentley: drive it on one organised crime that can't fail, with £3,000,000 in the vault.",
    effect: { kind: "gift", cash: 100_000, bullets: 1_000, gold: 10, car: "birthday_bentley" },
    uses: 1,
    wait: "birthday",
    waitMs: 0,
    button: "Unwrap",
    image: "birthday",
    found: "You got a birthday present. It's in your Items."
  }
];

// Which item each crime can turn up, and the chance on a successful job. Every crime has one.
// Bigger crimes cost more energy, so a full tank buys fewer of them (about 33 pickpockets but only about 12 bullion
// heists). Their chances are higher to match, so every crime finds about the same number of items per full tank:
//   cigarettes about 2 a tank, coffee about 1.5, a packet of 20 about 0.8, a railway pass about 0.8,
//   a joint about 0.8, a loot box about 1, and beer (kept rare) about 0.45.
// "extra" is a second, rarer find a crime can turn up instead (the rank 4 to 6 crimes can turn up a loot box).
export const CRIME_FINDS: Record<string, { key: SupplyKey; chance: number; extra?: { key: SupplyKey; chance: number } }> = {
  pickpocket: { key: "cigarette", chance: 0.06 },
  street_robbery: { key: "cigarette", chance: 0.07 },
  shop_job: { key: "coffee", chance: 0.06 },
  car_breakin: { key: "cigarettes", chance: 0.035 },
  warehouse: { key: "beer", chance: 0.02, extra: { key: "lootbox", chance: 0.004 } },
  pub_shakedown: { key: "beer", chance: 0.022, extra: { key: "lootbox", chance: 0.004 } },
  lorry_hijack: { key: "ticket", chance: 0.045, extra: { key: "lootbox", chance: 0.004 } },
  armoured: { key: "lootbox", chance: 0.06 },
  jewellery: { key: "coffee", chance: 0.09 },
  dockside_run: { key: "joint", chance: 0.05 },
  bank_job: { key: "lootbox", chance: 0.07 },
  train_robbery: { key: "ticket", chance: 0.06 },
  casino_heist: { key: "joint", chance: 0.06 },
  bullion_heist: { key: "lootbox", chance: 0.08 }
};

export const supplyType = (key: SupplyKey) => `supply:${key}`;
export const isSupplyType = (type: string) => type.startsWith("supply:");
export function supplyOf(type: string): Supply | undefined {
  return SUPPLIES.find((s) => supplyType(s.key) === type || s.key === type);
}

// The picture for a supply tile.
export const supplyImage = (s: Supply) => `/images/items/supplies/${s.image}.webp`;

// The line under the name that says what it does.
export function effectText(s: Supply): string {
  const e = s.effect;
  if (e.kind === "energy") return `+${e.amount.toLocaleString("en-GB")} energy`;
  if (e.kind === "health") return `+${e.amount} health`;
  if (e.kind === "jail") return `Half jail time for ${e.minutes} minutes`;
  if (e.kind === "travel") return "Clears your travel wait";
  if (e.kind === "crimes") return "Clears your crime waits";
  if (e.kind === "gift") return `£${e.cash.toLocaleString("en-GB")}, ${e.bullets.toLocaleString("en-GB")} bullets, ${e.gold} gold${e.car ? " and a car" : ""}`;
  return "2 or 3 different prizes: cash, bullets, gold or an item";
}

// When each wait group was last used, from the player's suppliesUsedAt record.
function usedAtOf(raw: unknown, wait: string): number {
  if (!raw || typeof raw !== "object") return 0;
  const v = (raw as Record<string, unknown>)[wait];
  const t = typeof v === "string" || typeof v === "number" ? new Date(v).getTime() : 0;
  return Number.isFinite(t) ? t : 0;
}

// Seconds left before this supply can be used again (0 when it can).
export function supplyWaitLeft(raw: unknown, s: Supply, now = Date.now()): number {
  if (s.waitMs <= 0) return 0;
  const at = usedAtOf(raw, s.wait);
  if (!at) return 0;
  return Math.max(0, Math.ceil((at + s.waitMs - now) / 1000));
}

// When a pint of beer was last drunk. Any crime done before this has no wait left (major crimes are not touched).
export function crimesClearedAt(raw: unknown): number {
  return usedAtOf(raw, "beer");
}

// A joint smoked in the last 10 minutes: any jail time is cut in half. Returns the share to keep (1 = no joint, 0.5 = half).
export function jailShareNow(raw: unknown, now = Date.now()): number {
  const joint = SUPPLIES.find((s) => s.key === "joint");
  if (!joint || joint.effect.kind !== "jail") return 1;
  const at = usedAtOf(raw, joint.wait);
  if (!at || now - at > joint.effect.minutes * 60_000) return 1;
  return 1 - joint.effect.share;
}

// Seconds left on a joint that is still working (0 when none is).
export function jointLeft(raw: unknown, now = Date.now()): number {
  const joint = SUPPLIES.find((s) => s.key === "joint");
  if (!joint || joint.effect.kind !== "jail") return 0;
  const at = usedAtOf(raw, joint.wait);
  if (!at) return 0;
  return Math.max(0, Math.ceil((at + joint.effect.minutes * 60_000 - now) / 1000));
}

// After a successful crime: maybe the item that crime turns up. "times" multiplies the chance (2 = twice as likely).
export function rollSupplyFind(crimeId: string, rng: () => number = Math.random, times = 1): Supply | null {
  const find = CRIME_FINDS[crimeId];
  if (!find) return null;
  const boost = Math.max(1, times);
  if (rng() < find.chance * boost) return supplyOf(find.key) ?? null;
  if (find.extra && rng() < find.extra.chance * boost) return supplyOf(find.extra.key) ?? null;
  return null;
}

// What a loot box holds: 2 or 3 different prizes (2 more often), never two of the same kind.
// Cash and bullets grow with rank (1 to 13). The kinds are drawn by these weights:
//   40: cash, from about £500-£1,500 at Scum up to £21,500-£64,500 at the top rank.
//   27: bullets, from about 60-180 at Scum up to 420-1,260 at the top.
//   25: an item, the same kinds found on crimes (a cigarette, a packet of 20, coffee, beer, a railway pass or a joint).
//    8: gold, 1 to 3 (and 1 time in 10 of those, 10 gold).
export type LootPrize =
  | { kind: "cash"; amount: number }
  | { kind: "bullets"; amount: number }
  | { kind: "gold"; amount: number }
  | { kind: "item"; key: SupplyKey; amount: number };

const LOOT_ITEMS: { key: SupplyKey; weight: number }[] = [
  { key: "cigarette", weight: 30 },
  { key: "coffee", weight: 22 },
  { key: "beer", weight: 8 },
  { key: "ticket", weight: 12 },
  { key: "joint", weight: 10 },
  { key: "cigarettes", weight: 6 }
];

type LootKind = LootPrize["kind"];
const LOOT_KINDS: { kind: LootKind; weight: number }[] = [
  { kind: "cash", weight: 40 },
  { kind: "bullets", weight: 27 },
  { kind: "item", weight: 25 },
  { kind: "gold", weight: 8 }
];

function prizeOf(kind: LootKind, r: number, rng: () => number): LootPrize {
  const spread = 0.5 + rng(); // 0.5 to 1.5
  if (kind === "cash") {
    const base = 1000 + 3500 * (r - 1);
    return { kind: "cash", amount: Math.max(100, Math.round((base * spread) / 100) * 100) };
  }
  if (kind === "bullets") {
    const base = 100 + 50 * (r - 1); // 100 at Scum, 700 at the top
    return { kind: "bullets", amount: Math.max(10, Math.round((base * (0.6 + 1.2 * (spread - 0.5))) / 10) * 10) };
  }
  if (kind === "item") {
    let w = rng() * LOOT_ITEMS.reduce((n, x) => n + x.weight, 0);
    for (const it of LOOT_ITEMS) {
      if (w < it.weight) return { kind: "item", key: it.key, amount: 1 };
      w -= it.weight;
    }
    return { kind: "item", key: "cigarette", amount: 1 };
  }
  return { kind: "gold", amount: rng() < 0.1 ? 10 : 1 + Math.floor(rng() * 3) };
}

export function rollLoot(rankLevel: number, rng: () => number = Math.random): LootPrize[] {
  const r = Math.min(13, Math.max(1, Math.floor(rankLevel)));
  const count = rng() < 0.6 ? 2 : 3;
  // Draw the kinds one at a time without putting them back, so each kind turns up at most once.
  const left = [...LOOT_KINDS];
  const prizes: LootPrize[] = [];
  while (prizes.length < count && left.length > 0) {
    let w = rng() * left.reduce((n, x) => n + x.weight, 0);
    let pickAt = left.length - 1;
    for (let i = 0; i < left.length; i++) {
      if (w < left[i].weight) {
        pickAt = i;
        break;
      }
      w -= left[i].weight;
    }
    const [k] = left.splice(pickAt, 1);
    prizes.push(prizeOf(k.kind, r, rng));
  }
  return prizes;
}
