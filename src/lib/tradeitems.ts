// Found items: things a player picks up in the game and can sell to other players at the Auction House.
// Today that is the witness statement. Rings and the like can be added here later: give each a kind,
// say how to find one a player owns, how to describe it, and how to hand it over.
// Guns, protection and garage space come from the Store and are never traded.

import type { Prisma } from "@prisma/client";
import { casinoDef, FACTORY, MIN_OWNER_MAX_BET, OPENING_WINDOW_MS } from "@/lib/venues";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof import("@/lib/prisma").prisma;

export type ItemInfo = {
  kind: string;
  id: string;
  name: string; // "Witness statement"
  line: string; // a short second line, with nothing secret in it
  state: string; // "Closed" or "Opened"
};

export const ITEM_KINDS = ["statement"] as const;
// Properties can only be sold at the live auction, never on the fixed-price market.
export const PROPERTY_KINDS = ["casino", "factory"] as const;
export const AUCTION_KINDS = [...ITEM_KINDS, ...PROPERTY_KINDS] as const;
export const isProperty = (kind: string) => (PROPERTY_KINDS as readonly string[]).includes(kind);

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const infoOfCasino = (c: { id: string; city: string; game: string; maxBet: number; plays: number }): ItemInfo => ({
  kind: "casino",
  id: c.id,
  name: `${casinoDef(c.game).label} casino`,
  line: c.city,
  state: `Max bet ${gbp(c.maxBet)}`
});

const infoOfFactory = (f: { id: string; city: string; pricePerBullet: number }): ItemInfo => ({
  kind: "factory",
  id: f.id,
  name: "Bullet factory",
  line: f.city,
  state: `${gbp(f.pricePerBullet)} a bullet`
});

// A casino going up for auction shuts at once. Anyone halfway through a hand gets their whole stake back.
async function refundOpenHands(tx: Tx, city: string, game: string) {
  const refunds: { playerId: string; stake: number }[] = [];
  if (game === "Blackjack") {
    const hands = await tx.blackjackHand.findMany({ where: { city } });
    for (const h of hands) {
      const st = h.state as { hands?: { bet: number }[]; insurance?: number } | null;
      const stake = st && Array.isArray(st.hands) ? st.hands.reduce((n, x) => n + x.bet, 0) + (st.insurance ?? 0) : h.bet;
      const gone = await tx.blackjackHand.deleteMany({ where: { id: h.id } });
      if (gone.count === 1) refunds.push({ playerId: h.playerId, stake });
    }
  } else if (game === "Poker") {
    const hands = await tx.pokerHand.findMany({ where: { city } });
    for (const h of hands) {
      const gone = await tx.pokerHand.deleteMany({ where: { id: h.id } });
      if (gone.count === 1) refunds.push({ playerId: h.playerId, stake: h.bet });
    }
  }
  for (const r of refunds) {
    await tx.player.update({ where: { id: r.playerId }, data: { money: { increment: r.stake } } });
    await tx.message.create({
      data: {
        toId: r.playerId,
        fromName: "The Casino",
        subject: "Your hand was refunded",
        body: `The ${game} casino in ${city} was put up for auction, so it closed. Your unfinished hand has been cancelled and your bet of ${gbp(Math.round(r.stake))} is back in your pocket.`
      }
    });
  }
}

const infoOfStatement = (st: { id: string; victimName: string; city: string; opened: boolean }): ItemInfo => ({
  kind: "statement",
  id: st.id,
  name: "Witness statement",
  line: `${st.victimName}, ${st.city}`,
  state: st.opened ? "Opened" : "Closed"
});

// Describes an item (the killer's name is never shown). Null if it no longer exists.
export async function describeItem(tx: Db, kind: string, id: string): Promise<ItemInfo | null> {
  if (kind === "casino") {
    const c = await tx.casino.findUnique({ where: { id } });
    return c ? infoOfCasino(c) : null;
  }
  if (kind === "factory") {
    const f = await tx.bulletFactory.findUnique({ where: { id } });
    return f ? infoOfFactory(f) : null;
  }
  if (kind !== "statement") return null;
  const st = await tx.statement.findUnique({ where: { id } });
  return st ? infoOfStatement(st) : null;
}

// Does this player own the item, held by the given mark (null = not held by anything)?
export async function ownsItem(tx: Tx, kind: string, id: string, ownerId: string, mark: string | null): Promise<boolean> {
  if (kind === "casino") return !!(await tx.casino.findFirst({ where: { id, ownerId, escrowId: mark } }));
  if (kind === "factory") return !!(await tx.bulletFactory.findFirst({ where: { id, ownerId, escrowId: mark } }));
  if (kind !== "statement") return false;
  const st = await tx.statement.findFirst({ where: { id, ownerId, escrowId: mark } });
  return !!st;
}

// Holds a free item under a mark. False if it isn't the player's, or isn't free.
export async function holdItem(tx: Tx, kind: string, id: string, ownerId: string, mark: string): Promise<boolean> {
  if (kind === "casino") {
    const c = await tx.casino.findFirst({ where: { id, ownerId, escrowId: null, game: { not: "War" } } });
    if (!c) return false;
    const r = await tx.casino.updateMany({ where: { id, ownerId, escrowId: null }, data: { escrowId: mark } });
    if (r.count !== 1) return false;
    await refundOpenHands(tx, c.city, c.game);
    return true;
  }
  if (kind === "factory") {
    const r = await tx.bulletFactory.updateMany({ where: { id, ownerId, escrowId: null }, data: { escrowId: mark } });
    return r.count === 1;
  }
  if (kind !== "statement") return false;
  const r = await tx.statement.updateMany({ where: { id, ownerId, escrowId: null }, data: { escrowId: mark } });
  return r.count === 1;
}

// Gives a held item back to its owner.
export async function releaseItem(tx: Tx, kind: string, id: string, ownerId: string, mark: string): Promise<boolean> {
  // A property that goes back to its owner picks up where it left off. Nothing is made while it is held.
  if (kind === "casino") {
    const r = await tx.casino.updateMany({ where: { id, ownerId, escrowId: mark }, data: { escrowId: null } });
    return r.count === 1;
  }
  if (kind === "factory") {
    const r = await tx.bulletFactory.updateMany({ where: { id, ownerId, escrowId: mark }, data: { escrowId: null, lastProducedAt: new Date() } });
    return r.count === 1;
  }
  if (kind !== "statement") return false;
  const r = await tx.statement.updateMany({ where: { id, ownerId, escrowId: mark }, data: { escrowId: null } });
  return r.count === 1;
}

// Hands a held item to its buyer.
export async function transferItem(tx: Tx, kind: string, id: string, fromId: string, toId: string, mark: string): Promise<boolean> {
  if (kind === "casino") {
    // The chips inside go back to the seller as cash. The buyer starts with an empty casino and
    // a few minutes to stock it.
    const held = await tx.casino.findFirst({ where: { id, ownerId: fromId, escrowId: mark }, select: { chips: true } });
    if (!held) return false;
    const r = await tx.casino.updateMany({
      where: { id, ownerId: fromId, escrowId: mark },
      data: {
        ownerId: toId,
        escrowId: null,
        ownedSince: new Date(),
        chips: 0,
        maxBet: MIN_OWNER_MAX_BET,
        openAt: new Date(Date.now() + OPENING_WINDOW_MS),
        profit: 0,
        plays: 0,
        wagered: 0
      }
    });
    if (r.count !== 1) return false;
    if (held.chips > 0) await tx.player.update({ where: { id: fromId }, data: { money: { increment: held.chips } } });
    return true;
  }
  if (kind === "factory") {
    // The bullets in stock go back to the seller. The buyer starts with an empty, fresh factory.
    const held = await tx.bulletFactory.findFirst({ where: { id, ownerId: fromId, escrowId: mark }, select: { stock: true } });
    if (!held) return false;
    const r = await tx.bulletFactory.updateMany({
      where: { id, ownerId: fromId, escrowId: mark },
      data: {
        ownerId: toId,
        escrowId: null,
        stock: 0,
        pricePerBullet: FACTORY.defaultPrice,
        totalProduced: 0,
        revenue: 0,
        meltEarned: 0,
        lastProducedAt: new Date()
      }
    });
    if (r.count !== 1) return false;
    if (held.stock > 0) await tx.player.update({ where: { id: fromId }, data: { bullets: { increment: Math.floor(held.stock) } } });
    return true;
  }
  if (kind !== "statement") return false;
  const r = await tx.statement.updateMany({ where: { id, ownerId: fromId, escrowId: mark }, data: { ownerId: toId, escrowId: null } });
  return r.count === 1;
}

// The free items a player could put up for sale.
export async function sellableItems(tx: Db, ownerId: string): Promise<ItemInfo[]> {
  const rows = await tx.statement.findMany({ where: { ownerId, escrowId: null }, orderBy: { createdAt: "asc" }, take: 100 });
  return rows.map(infoOfStatement);
}

// The properties a player could put up at the live auction: free casinos and bullet factories they own.
export async function sellableProperties(tx: Db, ownerId: string): Promise<ItemInfo[]> {
  const [casinos, factories] = await Promise.all([
    tx.casino.findMany({ where: { ownerId, escrowId: null, game: { not: "War" } }, orderBy: { city: "asc" } }),
    tx.bulletFactory.findMany({ where: { ownerId, escrowId: null }, orderBy: { city: "asc" } })
  ]);
  return [...casinos.map(infoOfCasino), ...factories.map(infoOfFactory)];
}
