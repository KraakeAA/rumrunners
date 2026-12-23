// The Store catalogue. Pure data, shared by the server and the browser.

export type StoreKind = "gun" | "protection" | "garage";

export type StoreItem = {
  key: string;
  kind: StoreKind;
  name: string;
  note: string;
  // Price in pounds. Items with a gold price cost gold instead (price is 0).
  price: number;
  gold?: number;
  // Guns: attack rating. Protection: protection rating (10 to 70). Garage: extra car spaces.
  value: number;
  detail?: string;
  // Guns: the Strength level needed to hold it.
  strength?: number;
};

// Protection is a rating from 10 to 70, not a percentage. Only one protection can be worn at a time, and every
// 10 points makes you harder to kill: it multiplies the bullets needed by (1 + rating / 10), so 70 takes 8 times as many.
export const PROTECTION_CAP = 70;
export const PROTECTION_UNIT = 10;
// The rating as a step from 0 to 7, for tables and formulas that work in whole steps.
export function protectionTier(rating: number): number {
  return Math.round(Math.max(0, Math.min(PROTECTION_CAP, Number(rating) || 0)) / PROTECTION_UNIT);
}
export function protectionMultiplier(rating: number): number {
  return 1 + protectionTier(rating);
}
export const GARAGE_CAP = 41;

export const GUNS: StoreItem[] = [
  { key: "webley", kind: "gun", name: "Webley Mk VI Revolver", note: "The old army sidearm, still carried by many.", price: 50, value: 5, detail: ".455", strength: 0 },
  { key: "colt", kind: "gun", name: "Colt M1911", note: "American automatic pistol, smuggled in from across the Atlantic.", price: 200, value: 12, detail: ".45 ACP", strength: 5 },
  { key: "greener", kind: "gun", name: "Greener Police Shotgun", note: "A Birmingham-made shotgun, used by police and gangs alike.", price: 500, value: 20, detail: "12-bore", strength: 11 },
  { key: "lee_enfield", kind: "gun", name: "Short Magazine Lee-Enfield", note: "The army rifle of two wars.", price: 800, value: 30, detail: ".303", strength: 15 },
  { key: "thompson", kind: "gun", name: "Thompson Submachine Gun", note: "The 'Tommy gun'. Rare and feared.", price: 2_500, value: 50, detail: ".45 ACP", strength: 20 },
  { key: "browning", kind: "gun", name: "Browning Automatic Rifle", note: "Five hundred rounds a minute. The gun that made Chicago famous.", price: 0, gold: 50, value: 80, detail: ".30-06", strength: 25 },
  { key: "hit_squad", kind: "gun", name: "The Hit Squad", note: "Four men in a black Daimler, four Tommy guns and no questions asked.", price: 0, gold: 100, value: 120, detail: "Contract", strength: 30 }
];

export const PROTECTION: StoreItem[] = [
  { key: "guard_dog", kind: "protection", name: "Guard Dog", note: "An Alsatian that doesn't like strangers.", price: 100, value: 10 },
  { key: "leather_coat", kind: "protection", name: "Padded Leather Coat", note: "Thick enough to turn a blade and soften a cosh.", price: 400, value: 20 },
  { key: "iron_door", kind: "protection", name: "Reinforced Front Door", note: "Oak and iron. Nobody kicks this in.", price: 1_000, value: 30 },
  { key: "bodyguard", kind: "protection", name: "Hired Heavy", note: "A former boxer who works for beer and wages.", price: 2_500, value: 40 },
  { key: "plated_jacket", kind: "protection", name: "Steel-plated Jacket", note: "Heavy, hot and worth it.", price: 6_000, value: 50 },
  { key: "limousine", kind: "protection", name: "Armoured Limousine", note: "A bank van in a dinner jacket.", price: 0, gold: 100, value: 60 },
  { key: "vest", kind: "protection", name: "Experimental Bulletproof Vest", note: "Silk and steel. Heavy, but it works.", price: 0, gold: 200, value: 70 }
];

export const GARAGES: StoreItem[] = [
  { key: "lockup", kind: "garage", name: "Lock-up Under the Arches", note: "A damp railway arch with a padlock.", price: 500, value: 3 },
  { key: "yard", kind: "garage", name: "Scrapyard", note: "Nobody asks what's under the tarpaulin.", price: 1_500, value: 6 },
  { key: "warehouse", kind: "garage", name: "Dockside Warehouse", note: "Plenty of room and a night watchman on the payroll.", price: 5_000, value: 12 },
  { key: "depot", kind: "garage", name: "Old Tram Depot", note: "Room for a small army of motors.", price: 15_000, value: 20 }
];

export const CATALOGUE: StoreItem[] = [...GUNS, ...PROTECTION, ...GARAGES];

// The Store buys back guns and protection you no longer want, at a fraction of the price. Protection is worth
// less the more worn it is. Garages can't be sold back. Players can't trade guns or protection with each other.
export const SELLBACK = 0.25;
export function sellValue(item: StoreItem, condition = 100): { cash: number; gold: number } {
  if (item.kind === "garage") return { cash: 0, gold: 0 };
  const wear = item.kind === "protection" ? Math.max(0, Math.min(100, condition)) / 100 : 1;
  return { cash: Math.floor(item.price * SELLBACK * wear), gold: Math.floor((item.gold ?? 0) * SELLBACK * wear) };
}

export const itemKey = (item: { kind: StoreKind; key: string }) => `${item.kind}:${item.key}`;

export function findItem(kind: string, key: string): StoreItem | undefined {
  return CATALOGUE.find((i) => i.kind === kind && i.key === key);
}

// Equipment slots on the Character screen.
export type SlotKey = "protection" | "primary";

export const SLOTS: { key: SlotKey; label: string; side: "left" | "right" }[] = [
  { key: "protection", label: "Protection", side: "left" },
  { key: "primary", label: "Weapon", side: "right" }
];

const SLOT_OF: Record<string, SlotKey> = {
  "gun:webley": "primary",
  "gun:colt": "primary",
  "gun:greener": "primary",
  "gun:lee_enfield": "primary",
  "gun:thompson": "primary",
  "gun:browning": "primary",
  "gun:hit_squad": "primary",
  "protection:leather_coat": "protection",
  "protection:plated_jacket": "protection",
  "protection:vest": "protection",
  "protection:guard_dog": "protection",
  "protection:bodyguard": "protection",
  "protection:iron_door": "protection",
  "protection:limousine": "protection"
};

// Garages are not worn or carried, so they have no slot.
export function slotOf(typeKey: string): SlotKey | null {
  return SLOT_OF[typeKey] ?? null;
}

export function findByType(typeKey: string): StoreItem | undefined {
  return CATALOGUE.find((i) => itemKey(i) === typeKey);
}

// What the Store charges to repair protection that is down to `health` percent (0 to 100).
// Every percent missing costs one hundredth of the item's price. Items bought with gold repair
// with gold (100 and 200 gold, so a percent is a whole 1 or 2 gold); the rest repair with cash.
export function repairCost(typeKey: string, health: number): { cash: number; gold: number } {
  const item = findByType(typeKey);
  if (!item) return { cash: 0, gold: 0 };
  const missing = Math.max(0, Math.min(100, 100 - health));
  if (item.gold) return { cash: 0, gold: Math.ceil((item.gold * missing) / 100) };
  return { cash: Math.ceil((item.price * missing) / 100), gold: 0 };
}

export type Equipped = Partial<Record<SlotKey, string>>;

// Firepower = the guns in hand. Protection = the level of the one protection worn.
// A gun only counts if the player is strong enough to hold it (strengthLevel given).
export function canWield(item: StoreItem, strengthLevel: number): boolean {
  return item.kind !== "gun" || strengthLevel >= (item.strength ?? 0);
}

export function equipmentStats(
  equipped: Equipped,
  strengthLevel: number = Number.POSITIVE_INFINITY
): { firepower: number; protection: number } {
  let firepower = 0;
  let protection = 0;
  for (const typeKey of Object.values(equipped)) {
    if (!typeKey) continue;
    const item = findByType(typeKey);
    if (!item) continue;
    if (item.kind === "gun" && canWield(item, strengthLevel)) firepower = Math.max(firepower, item.value);
    if (item.kind === "protection") protection = Math.max(protection, item.value);
  }
  return { firepower, protection: Math.min(PROTECTION_CAP, protection) };
}

export function cleanEquipped(raw: unknown): Equipped {
  const out: Equipped = {};
  if (!raw || typeof raw !== "object") return out;
  for (const typeKey of Object.values(raw as Record<string, unknown>)) {
    if (typeof typeKey !== "string") continue;
    const item = findByType(typeKey);
    const real = slotOf(typeKey);
    if (!item || !real) continue;
    // Older characters wore several things (hat, body, guard, sidearm...). Keep only the best in each slot.
    const current = out[real] ? findByType(out[real]!) : undefined;
    if (!current || item.value > current.value) out[real] = typeKey;
  }
  return out;
}
