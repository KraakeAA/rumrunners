// Gifts that admins put on forum topics for players to claim. Pure data, safe for server and browser.
// A gift is cash, bullets, gold or one of the supplies (a loot box, coffee and so on).
import { SUPPLIES, supplyImage, supplyOf, type SupplyKey } from "@/lib/supplies";

export type GiftKind = "cash" | "bullets" | "gold" | "supply";

export type GiftInput = { kind: GiftKind; key?: string | null; amount: number; claims: number };

// What a player sees on the topic.
export type GiftView = {
  kind: GiftKind;
  key: string | null;
  amount: number;
  label: string;
  image: string | null;
  claims: number; // how many players can claim it
  claimed: number; // how many have
  mine: boolean; // this player has already claimed it
};

// The most an admin can put on one gift, to stop a slip of the finger.
export const GIFT_MAX = { cash: 100_000_000, bullets: 1_000_000, gold: 10_000, supply: 100, claims: 1000 };

export const GIFT_SUPPLIES = SUPPLIES.map((s) => ({ key: s.key, name: s.name }));

export function giftLabel(kind: string, key: string | null, amount: number): string {
  if (kind === "cash") return `£${amount.toLocaleString("en-GB")}`;
  if (kind === "bullets") return `${amount.toLocaleString("en-GB")} bullets`;
  if (kind === "gold") return `${amount.toLocaleString("en-GB")} gold`;
  const s = key ? supplyOf(key) : undefined;
  const name = s?.name ?? "Item";
  return amount > 1 ? `${amount} × ${name}` : name;
}

export function giftImage(kind: string, key: string | null): string | null {
  if (kind === "cash") return "/icons/cash-256.webp";
  if (kind === "bullets") return "/icons/bullets-256.webp";
  if (kind === "gold") return "/icons/gold-256.webp";
  const s = key ? supplyOf(key) : undefined;
  return s ? supplyImage(s) : null;
}

// Checks what an admin sent. Returns the cleaned gift, or an error to show them.
export function cleanGift(raw: unknown): { gift: GiftInput } | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "Choose what to give." };
  const g = raw as Record<string, unknown>;
  const kind = g.kind;
  if (kind !== "cash" && kind !== "bullets" && kind !== "gold" && kind !== "supply") return { error: "Choose what to give." };
  const amount = Math.floor(Number(g.amount));
  const claims = Math.floor(Number(g.claims ?? 1));
  if (!Number.isFinite(amount) || amount < 1 || amount > GIFT_MAX[kind]) {
    return { error: `The amount must be between 1 and ${GIFT_MAX[kind].toLocaleString("en-GB")}.` };
  }
  if (!Number.isFinite(claims) || claims < 1 || claims > GIFT_MAX.claims) {
    return { error: `The number of claims must be between 1 and ${GIFT_MAX.claims.toLocaleString("en-GB")}.` };
  }
  let key: SupplyKey | null = null;
  if (kind === "supply") {
    const s = typeof g.key === "string" ? supplyOf(g.key) : undefined;
    if (!s) return { error: "Choose which item to give." };
    key = s.key;
  }
  return { gift: { kind, key, amount, claims } };
}
