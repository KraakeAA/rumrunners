// Supplies: things found on crimes that a player can use from the Items tab.
// Pure data, safe for server and browser.
// Each one is kept as an inventory item with itemType "supply:<key>". The quantity is how many uses are left:
// a packet of cigarettes adds 20 (one smoke a use), everything else adds 1.

export type SupplyKey = "cigarette" | "cigarettes" | "coffee" | "beer" | "joint" | "ticket" | "lootbox";

export type SupplyEffect =
  | { kind: "energy"; amount: number } // energy, never past the top of the tank
  | { kind: "health"; amount: number } // health, never past 100
  | { kind: "jail"; share: number } // takes this share off the time left in jail
  | { kind: "travel" } // clears the railway and driving waits
  | { kind: "lootbox" }; // 2 or 3 random prizes: cash, bullets, gold or items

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

export const SUPPLIES: Supply[] = [
  {
    key: "cigarette",
    name: "Cigarette",
    note: "A single smoke to steady the nerves. Gives 200 energy.",
    effect: { kind: "energy", amount: 200 },
    uses: 1,
    wait: "smoke",
    waitMs: HOUR,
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
    waitMs: HOUR,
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
    waitMs: 2 * HOUR,
    button: "Drink",
    image: "coffee",
    found: "You found a strong coffee. It's in your Items."
  },
  {
    key: "beer",
    name: "Pint of Beer",
    note: "A cold pint takes the sting out of a beating. Heals 30 health.",
    effect: { kind: "health", amount: 30 },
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
    note: "Calms you right down inside. Use it in jail to take half off the time you have left.",
    effect: { kind: "jail", share: 0.5 },
    uses: 1,
    wait: "joint",
    waitMs: 0,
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
    note: "A locked crate. Break it open for 2 or 3 random prizes: cash, bullets, gold or useful items. The higher your rank, the more cash and bullets inside.",
    effect: { kind: "lootbox" },
    uses: 1,
    wait: "lootbox",
    waitMs: 0,
    button: "Open",
    image: "lootbox",
    found: "You found a locked loot box. It's in your Items."
  }
];

// Which item each crime can turn up, and the chance on a successful job. Every crime has one.
export const CRIME_FINDS: Record<string, { key: SupplyKey; chance: number }> = {
  pickpocket: { key: "cigarette", chance: 0.04 },
  street_robbery: { key: "cigarette", chance: 0.04 },
  shop_job: { key: "coffee", chance: 0.03 },
  car_breakin: { key: "cigarettes", chance: 0.015 },
  warehouse: { key: "beer", chance: 0.03 },
  pub_shakedown: { key: "beer", chance: 0.04 },
  lorry_hijack: { key: "ticket", chance: 0.03 },
  armoured: { key: "lootbox", chance: 0.02 },
  jewellery: { key: "coffee", chance: 0.03 },
  dockside_run: { key: "joint", chance: 0.03 },
  bank_job: { key: "lootbox", chance: 0.02 },
  train_robbery: { key: "ticket", chance: 0.04 },
  casino_heist: { key: "joint", chance: 0.03 },
  bullion_heist: { key: "lootbox", chance: 0.025 }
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
  if (e.kind === "jail") return `Halves your time left in jail`;
  if (e.kind === "travel") return "Clears your travel wait";
  return "2 or 3 prizes: cash, bullets, gold or items";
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

// After a successful crime: maybe the item that crime turns up.
export function rollSupplyFind(crimeId: string, rng: () => number = Math.random): Supply | null {
  const find = CRIME_FINDS[crimeId];
  if (!find || rng() >= find.chance) return null;
  return supplyOf(find.key) ?? null;
}

// What a loot box holds: 2 or 3 prizes (2 more often), each picked on its own, so it is never the same twice.
// Cash and bullets grow with rank (1 to 13). Each prize is one of:
//   40%: cash, from about £500-£1,500 at Scum up to £21,500-£64,500 at the top rank.
//   27%: bullets, from about 60-180 at Scum up to 420-1,260 at the top.
//   25%: an item, the same kinds found on crimes (a cigarette, a packet of 20, coffee, beer, a railway pass or a joint).
//    8%: gold, 1 to 3 (and 1 time in 10 of those, 10 gold).
export type LootPrize =
  | { kind: "cash"; amount: number }
  | { kind: "bullets"; amount: number }
  | { kind: "gold"; amount: number }
  | { kind: "item"; key: SupplyKey; amount: number };

const LOOT_ITEMS: { key: SupplyKey; weight: number }[] = [
  { key: "cigarette", weight: 30 },
  { key: "coffee", weight: 22 },
  { key: "beer", weight: 20 },
  { key: "ticket", weight: 12 },
  { key: "joint", weight: 10 },
  { key: "cigarettes", weight: 6 }
];

function rollOne(r: number, rng: () => number): LootPrize {
  const roll = rng();
  const spread = 0.5 + rng(); // 0.5 to 1.5
  if (roll < 0.4) {
    const base = 1000 + 3500 * (r - 1);
    return { kind: "cash", amount: Math.max(100, Math.round((base * spread) / 100) * 100) };
  }
  if (roll < 0.67) {
    const base = 100 + 50 * (r - 1); // 100 at Scum, 700 at the top
    return { kind: "bullets", amount: Math.max(10, Math.round((base * (0.6 + 1.2 * (spread - 0.5))) / 10) * 10) };
  }
  if (roll < 0.92) {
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
  return Array.from({ length: count }, () => rollOne(r, rng));
}
