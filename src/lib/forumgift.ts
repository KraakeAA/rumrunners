// Drops that admins put on forum topics and replies for players to claim. Pure data, safe for server and browser.
// A drop holds up to MAX_ITEMS things: cash, bullets, gold or supplies (a loot box, coffee and so on).
import { SUPPLIES, supplyImage, supplyOf, type SupplyKey } from "@/lib/supplies";

export type GiftKind = "cash" | "bullets" | "gold" | "supply" | "ornament";

export type GiftInput = { kind: GiftKind; key?: string | null; amount: number };

// One thing in a drop, as a player sees it.
export type GiftItemView = { kind: GiftKind; key: string | null; amount: number; label: string; image: string | null };

// What a player sees on the topic or reply.
export type GiftView = {
  id: string;
  kind: GiftKind;
  key: string | null;
  amount: number;
  label: string;
  image: string | null;
  items: GiftItemView[];
  claimed: number; // how many players have claimed it
  mine: boolean; // this player has already claimed it
};

// The most an admin can put on one item, to stop a slip of the finger.
export const GIFT_MAX = { cash: 100_000_000_000, bullets: 1_000_000, gold: 10_000, supply: 100, ornament: 10_000 };

// The most different things in one drop.
export const MAX_ITEMS = 8;

export const GIFT_SUPPLIES = SUPPLIES.map((s) => ({ key: s.key, name: s.name }));

export function giftLabel(kind: string, key: string | null, amount: number): string {
  if (kind === "cash") return `£${amount.toLocaleString("en-GB")}`;
  if (kind === "bullets") return `${amount.toLocaleString("en-GB")} bullets`;
  if (kind === "gold") return `${amount.toLocaleString("en-GB")} gold`;
  if (kind === "ornament") return `${amount.toLocaleString("en-GB")} ${amount === 1 ? "ornament" : "ornaments"}`;
  const s = key ? supplyOf(key) : undefined;
  const name = s?.name ?? "Item";
  return amount > 1 ? `${amount} × ${name}` : name;
}

export function giftImage(kind: string, key: string | null): string | null {
  if (kind === "cash") return "/icons/cash-256.webp";
  if (kind === "bullets") return "/icons/bullets-256.webp";
  if (kind === "gold") return "/icons/gold-256.webp";
  if (kind === "ornament") return null;
  const s = key ? supplyOf(key) : undefined;
  return s ? supplyImage(s) : null;
}

// Checks one item an admin sent. Returns the cleaned item, or an error to show them.
export function cleanGift(raw: unknown): { gift: GiftInput } | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "Choose what to give." };
  const g = raw as Record<string, unknown>;
  const kind = g.kind;
  if (kind !== "cash" && kind !== "bullets" && kind !== "gold" && kind !== "supply" && kind !== "ornament") return { error: "Choose what to give." };
  const amount = Math.floor(Number(g.amount));
  if (!Number.isFinite(amount) || amount < 1 || amount > GIFT_MAX[kind]) {
    return { error: `The amount must be between 1 and ${GIFT_MAX[kind].toLocaleString("en-GB")}.` };
  }
  let key: SupplyKey | null = null;
  if (kind === "supply") {
    const s = typeof g.key === "string" ? supplyOf(g.key) : undefined;
    if (!s) return { error: "Choose which item to give." };
    key = s.key;
  }
  return { gift: { kind, key, amount } };
}

// Checks a whole drop: { items: [...] }, or a single item the old way. The same thing twice is added together.
export function cleanDrop(raw: unknown): { items: GiftInput[] } | { error: string } {
  const r = raw as { items?: unknown } | null;
  const list = r && typeof r === "object" && Array.isArray(r.items) ? r.items : raw ? [raw] : [];
  if (list.length < 1) return { error: "Add at least one item to the drop." };
  if (list.length > MAX_ITEMS * 2) return { error: `A drop can hold at most ${MAX_ITEMS} different things.` };
  const merged: GiftInput[] = [];
  for (const one of list) {
    const c = cleanGift(one);
    if ("error" in c) return c;
    const hit = merged.find((m) => m.kind === c.gift.kind && (m.key ?? null) === (c.gift.key ?? null));
    if (hit) hit.amount += c.gift.amount;
    else merged.push({ kind: c.gift.kind, key: c.gift.key ?? null, amount: c.gift.amount });
  }
  if (merged.length > MAX_ITEMS) return { error: `A drop can hold at most ${MAX_ITEMS} different things.` };
  for (const m of merged) {
    if (m.amount > GIFT_MAX[m.kind]) return { error: `The amount must be between 1 and ${GIFT_MAX[m.kind].toLocaleString("en-GB")}.` };
  }
  return { items: merged };
}

// The items of a stored drop. Older drops have only kind, key and amount.
export function itemsOf(g: { kind: string; key: string | null; amount: number; items?: unknown }): GiftInput[] {
  if (Array.isArray(g.items) && g.items.length) {
    const out: GiftInput[] = [];
    for (const x of g.items as Record<string, unknown>[]) {
      const kind = x?.kind;
      if (kind !== "cash" && kind !== "bullets" && kind !== "gold" && kind !== "supply" && kind !== "ornament") continue;
      out.push({ kind, key: typeof x.key === "string" ? x.key : null, amount: Number(x.amount) || 0 });
    }
    if (out.length) return out;
  }
  return [{ kind: g.kind as GiftKind, key: g.key, amount: g.amount }];
}

export function dropLabel(items: GiftInput[]): string {
  return items.map((i) => giftLabel(i.kind, i.key ?? null, i.amount)).join(", ");
}
