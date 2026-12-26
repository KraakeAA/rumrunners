// Server-side logic for player-owned casinos and bullet factories.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getPlinkoSettings } from "@/lib/plinko-settings";
import { readFed, readPots } from "@/lib/slot-jackpots";
import { STAFF_ONLY_CASINO_CITIES } from "@/lib/staff";
import {
  CASINO_GAMES,
  CITIES,
  FACTORY,
  HOUSE_MAX_BET,
  HOUSE_ONLY_GAMES,
  casinoDef,
  houseMaxBet,
  MIN_OWNER_MAX_BET,
  isHouseOnly,
  wealthLabel,
  type CasinoView,
  type FactoryView,
  type VenueData
} from "@/lib/venues";

type Tx = Prisma.TransactionClient;

// Makes sure every city has a row for each casino game and a bullet factory.
export async function ensureVenues() {
  const casinoRows = CITIES.flatMap((city) =>
    CASINO_GAMES.map((g) => ({ city, game: g.key, maxBet: houseMaxBet(g.key) }))
  );
  await prisma.casino.createMany({ data: casinoRows, skipDuplicates: true });
  // War is never player-owned: release any that were bought before this rule.
  await prisma.casino.updateMany({
    where: { game: { in: HOUSE_ONLY_GAMES }, ownerId: { not: null }, escrowId: null },
    data: { ownerId: null }
  });
  // No owner may run a casino with a maximum bet under the standard minimum.
  await prisma.casino.updateMany({
    where: { ownerId: { not: null }, maxBet: { lt: MIN_OWNER_MAX_BET } },
    data: { maxBet: MIN_OWNER_MAX_BET }
  });
  // A factory still held by a dead player goes back on the market (one held for an escrow trade is left alone).
  await prisma.bulletFactory.updateMany({
    where: { ownerId: { not: null }, escrowId: null, owner: { is: { health: { lte: 0 } } } },
    data: { ownerId: null, stock: 0, pricePerBullet: FACTORY.defaultPrice, totalProduced: 0, revenue: 0, meltEarned: 0, lastProducedAt: new Date() }
  });
  // An unowned factory holds no bullets.
  await prisma.bulletFactory.updateMany({ where: { ownerId: null, stock: { gt: 0 } }, data: { stock: 0 } });
  await prisma.bulletFactory.createMany({
    data: CITIES.map((city) => ({ city, pricePerBullet: FACTORY.defaultPrice })),
    skipDuplicates: true
  });
}

// Catches a factory up on the batches it should have made since the last visit.
// Every batch costs the owner steel from their cash on hand. If they cannot
// pay, the factory is lost and goes back on the market.
export async function settleFactory(tx: Tx, city: string, now = new Date()) {
  const factory = await tx.bulletFactory.findUnique({ where: { city } });
  if (!factory || !factory.ownerId) return factory;

  // Held for a live auction: nothing is made and no steel is paid for. The clock just stands still.
  if (factory.escrowId) {
    return tx.bulletFactory.update({ where: { city }, data: { lastProducedAt: now } });
  }

  const elapsed = now.getTime() - factory.lastProducedAt.getTime();
  const due = Math.min(
    Math.floor(elapsed / FACTORY.intervalMs),
    FACTORY.maxCatchUpRuns
  );
  if (due < 1) return factory;

  let made = 0;
  let lost = false;
  for (let i = 0; i < due; i++) {
    const paid = await tx.player.updateMany({
      where: { id: factory.ownerId, money: { gte: FACTORY.steelCost } },
      data: { money: { decrement: FACTORY.steelCost } }
    });
    if (paid.count !== 1) {
      lost = true;
      break;
    }
    made++;
  }

  const lastProducedAt = lost
    ? now
    : new Date(factory.lastProducedAt.getTime() + due * FACTORY.intervalMs);

  return tx.bulletFactory.update({
    where: { city },
    data: {
      stock: lost ? 0 : { increment: made * FACTORY.batchSize },
      totalProduced: { increment: made * FACTORY.batchSize },
      lastProducedAt,
      // A factory that is lost goes back on the market empty.
      ...(lost ? { ownerId: null, stock: 0, pricePerBullet: FACTORY.defaultPrice } : {})
    }
  });
}

export async function loadVenueData(playerId: string): Promise<VenueData | null> {
  await ensureVenues();

  for (const city of CITIES) {
    await prisma.$transaction((tx) => settleFactory(tx, city));
  }

  const me = await prisma.player.findUnique({
        where: { id: playerId },
    select: { money: true, bullets: true, currentCity: true }
  });
  if (!me) return null;

  const [casinos, factories] = await Promise.all([
    prisma.casino.findMany({
      include: { owner: { select: { id: true, money: true, username: true, crew: { select: { color: true } } } } }
    }),
    prisma.bulletFactory.findMany({
      include: { owner: { select: { id: true, money: true, username: true } } }
    })
  ]);

  const cityOrder = (c: string) => CITIES.indexOf(c);
  const gameOrder = (g: string) => CASINO_GAMES.findIndex((x) => x.key === g);

  // The jackpot pots and what this player's slot casinos have paid into them (only needed if they own one).
  const mySlotIds = casinos.filter((c) => c.game === "Slots" && !isHouseOnly(c.game) && c.ownerId === playerId).map((c) => c.id);
  const slotPots = mySlotIds.length > 0 ? await readPots() : null;
  const slotFed = await readFed(mySlotIds);

  // Plinko's limit is set by the head administrator for every city.
  const plinkoMax = (await getPlinkoSettings()).maxBet;
  // Rows left behind by a game that has been removed (War) are ignored.
  const casinoViews: CasinoView[] = casinos
    .filter((c) => CASINO_GAMES.some((g) => g.key === c.game))
    .sort((a, b) => cityOrder(a.city) - cityOrder(b.city) || gameOrder(a.game) - gameOrder(b.game))
    .map((c) => {
      const def = casinoDef(c.game);
      const houseOnly = isHouseOnly(c.game);
      const mine = !houseOnly && c.ownerId === playerId;
      return {
        id: c.id,
        city: c.city,
        game: c.game,
        label: def.label,
        ownerId: houseOnly ? null : c.ownerId,
        ownerName: houseOnly ? null : c.owner?.username ?? null,
        ownerCrewColor: houseOnly ? null : c.owner?.crew?.color ?? null,
        // A casino's wealth is its chips, not the owner's cash. The staff-run casinos (Glasgow) never show theirs.
        ownerWealth: !houseOnly && c.owner && !STAFF_ONLY_CASINO_CITIES.includes(c.city) ? wealthLabel(c.chips) : null,
        openAt: c.openAt && c.openAt.getTime() > Date.now() ? c.openAt.toISOString() : null,
        inEscrow: Boolean(c.escrowId),
        maxBet: c.game === "Plinko" ? plinkoMax : houseOnly ? houseMaxBet(c.game) : c.ownerId ? c.maxBet : HOUSE_MAX_BET,
        price: def.price,
        topMultiplier: def.topMultiplier,
        isMine: mine,
        ...(mine
          ? {
              chips: c.chips,
              profit: c.profit,
              plays: c.plays,
              wagered: c.wagered,
              ownerCash: c.owner?.money ?? 0,
              ownedSince: c.ownedSince ? c.ownedSince.toISOString() : null,
              ...(c.game === "Slots" && slotPots ? { jackpots: { double: slotPots.double, triple: slotPots.triple, fed: slotFed[c.id] ?? 0 } } : {})
            }
          : {})
      };
    });

  const factoryViews: FactoryView[] = factories
    .sort((a, b) => cityOrder(a.city) - cityOrder(b.city))
    .map((f) => {
      const mine = f.ownerId === playerId;
      return {
        id: f.id,
        city: f.city,
        ownerId: f.ownerId,
        ownerName: f.owner?.username ?? null,
        ownerWealth: f.owner ? wealthLabel(f.owner.money) : null,
        stock: f.stock,
        pricePerBullet: f.pricePerBullet,
        price: FACTORY.price,
        steelCost: FACTORY.steelCost,
        batchSize: FACTORY.batchSize,
        intervalMs: FACTORY.intervalMs,
        isMine: mine,
        nextRunAt: f.ownerId
          ? new Date(f.lastProducedAt.getTime() + FACTORY.intervalMs).toISOString()
          : null,
        ...(mine
          ? { ownerCash: f.owner?.money ?? 0, totalProduced: f.totalProduced, revenue: f.revenue, meltEarned: f.meltEarned }
          : {})
      };
    });

  const seats = await prisma.title.findMany({
    where: { holderId: { not: null } },
    select: { kind: true, city: true, holder: { select: { username: true } } }
  });
  const guvnors: Record<string, string> = {};
  let boss: string | null = null;
  for (const t of seats) {
    if (!t.holder) continue;
    if (t.kind === "nation") boss = t.holder.username;
    else guvnors[t.city] = t.holder.username;
  }

  return {
    boss,
    guvnors,
    currentCity: me.currentCity,
    me: { money: me.money, bullets: me.bullets },
    casinos: casinoViews,
    factories: factoryViews,
    plinkoMaxBet: plinkoMax
  };
}
