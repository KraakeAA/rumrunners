// The full game reset, used by the "Reset the whole game" button in the Admin tools (head administrator only).
// Every player goes back to the start with nothing. Accounts, names, profiles, letters, forums, chat,
// friends and the Graveyard stay. Gold stays too unless wipeGold is set.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { FACTORY, HOUSE_MAX_BET } from "@/lib/venues";
import { rankForLevel } from "@/lib/ranks";

const SHIELD_MS = 7 * 24 * 60 * 60 * 1000; // the same new-player shield a sign-up or a rebirth gets

export type WipeCounts = { players: number; crews: number; cars: number; titles: number; casinos: number; factories: number };

export async function wipeEverything(opts: { wipeGold: boolean }): Promise<WipeCounts> {
  const now = new Date();

  return prisma.$transaction(
    async (tx) => {
      // 1. If gold is being kept, gold held in listings, auction bids and trades goes back to its owner first.
      if (!opts.wipeGold) {
        const listings = await tx.goldListing.findMany({ where: { status: "active", remaining: { gt: 0 } }, select: { sellerId: true, remaining: true } });
        for (const l of listings) await tx.player.updateMany({ where: { id: l.sellerId }, data: { gold: { increment: l.remaining } } });

        const goldBids = await tx.auctionLot.findMany({
          where: { status: { in: ["queued", "live"] }, currency: "gold", bidderId: { not: null }, bid: { gt: 0 } },
          select: { bidderId: true, bid: true }
        });
        for (const b of goldBids) await tx.player.updateMany({ where: { id: b.bidderId as string }, data: { gold: { increment: Math.floor(b.bid) } } });

        const openTrades = await tx.escrow.findMany({ where: { status: { in: ["invited", "active"] } }, select: { id: true } });
        if (openTrades.length > 0) {
          const goldItems = await tx.escrowItem.findMany({
            where: { kind: "gold", escrowId: { in: openTrades.map((e) => e.id) } },
            select: { ownerId: true, amount: true }
          });
          for (const g of goldItems) await tx.player.updateMany({ where: { id: g.ownerId }, data: { gold: { increment: Math.floor(g.amount) } } });
        }
      }

      // 2. Trades, markets, auctions and transfers.
      await tx.escrow.deleteMany({});
      await tx.auctionLot.deleteMany({});
      await tx.carListing.deleteMany({});
      await tx.itemListing.deleteMany({});
      await tx.goldListing.deleteMany({});
      await tx.transfer.deleteMany({});

      // 3. Belongings and progress.
      const cars = await tx.car.deleteMany({});
      await tx.inventoryItem.deleteMany({}); // guns, protection, store items
      await tx.statement.deleteMany({});
      await tx.playerRacket.deleteMany({});
      await tx.stockHolding.deleteMany({}); // everyone loses their stocks
      await tx.stockTrade.deleteMany({}); // share prices start fresh
      await tx.crimeLog.deleteMany({}); // crime practice: resets crime and major job unlocks
      await tx.casinoLog.deleteMany({});
      await tx.bustMilestone.deleteMany({});
      await tx.brothelVisit.deleteMany({});
      await tx.lotteryTicket.deleteMany({});
      await tx.sportsBet.deleteMany({});
      await tx.blackjackHand.deleteMany({});
      await tx.pokerHand.deleteMany({});
      await tx.pokerRoom.deleteMany({});
      await tx.hunt.deleteMany({});
      await tx.bounty.deleteMany({});
      await tx.organisedCrime.deleteMany({});
      await tx.ocRecord.deleteMany({});
      if (opts.wipeGold) {
        await tx.goldSale.deleteMany({});
        await tx.goldSpend.deleteMany({});
      }

      // 4. Crews: all disbanded, with their crew boards and crew chat.
      const crewList = await tx.crew.findMany({ select: { id: true } });
      if (crewList.length > 0) {
        await tx.forumTopic.deleteMany({ where: { category: { in: crewList.map((c) => `CREW:${c.id}`) } } });
      }
      await tx.chatMessage.deleteMany({ where: { crewId: { not: null } } });
      await tx.player.updateMany({ data: { crewId: null, crewRole: "member" } });
      const crews = await tx.crew.deleteMany({});

      // 5. Titles: every City Don and the Nation Don removed.
      const titles = await tx.title.updateMany({ data: { holderId: null, heldSince: null, offeredToId: null, offerEndsAt: null, earned: 0 } });
      await tx.titleDecline.deleteMany({});

      // 6. Casinos and bullet factories back to the house.
      const casinos = await tx.casino.updateMany({
        data: { ownerId: null, ownedSince: null, openAt: null, escrowId: null, chips: 0, maxBet: HOUSE_MAX_BET, profit: 0, plays: 0, wagered: 0 }
      });
      const factories = await tx.bulletFactory.updateMany({
        data: { ownerId: null, escrowId: null, stock: 0, pricePerBullet: FACTORY.defaultPrice, totalProduced: 0, revenue: 0, meltEarned: 0, lastProducedAt: now }
      });

      // 7. Christmas ornaments in hand.
      await tx.ornament.updateMany({ data: { count: 0, kind: null, expiresAt: null } });

      // 8. Every player back to the start.
      const players = await tx.player.updateMany({
        data: {
          rank: rankForLevel(1),
          rankLevel: 1,
          experience: 0,
          money: 0,
          bank: 0,
          bankSince: null,
          ...(opts.wipeGold ? { gold: 0 } : {}),
          bullets: 0,
          health: 100,
          healthAt: null,
          diedAt: null,
          killedBy: null,
          protection: 0,
          protectionHealth: 100,
          equipped: Prisma.DbNull,
          shieldUntil: new Date(now.getTime() + SHIELD_MS),
          kills: 0,
          bornAt: now,
          strengthPts: 0,
          staminaPts: 0,
          agilityPts: 0,
          energy: 400,
          maxEnergy: 400,
          lastEnergyAt: now,
          lastCrimeAt: null,
          lastTheftAt: null,
          theftTimes: Prisma.DbNull,
          theftPractice: Prisma.DbNull,
          jailUntil: null,
          jailReason: null,
          jailSecurity: 1,
          selfBustUsed: false,
          bustWins: 0,
          bustFails: 0,
          bustStreak: 0,
          bustBest: 0,
          bustWorst: 0,
          garageSlots: 0,
          equippedCarId: null,
          cargo: Prisma.DbNull,
          cargoFrom: Prisma.DbNull,
          smokes: Prisma.DbNull,
          smokesFrom: Prisma.DbNull,
          smokesStock: Prisma.DbNull,
          boozeStock: Prisma.DbNull,
          theftWins: 0,
          theftFails: 0,
          boozeBought: 0,
          boozeSold: 0,
          boozeSpent: 0,
          boozeEarned: 0,
          ocsDone: 0,
          ocsLed: 0,
          ocEarned: 0,
          ocResetAt: now,
          currentCity: "London",
          travelDestination: null,
          travelStartedAt: null,
          travelArrivesAt: null,
          driveStartedAt: null,
          driveArrivesAt: null,
          borderHeat: 0,
          borderHeatAt: null,
          profileViews: 0
        }
      });

      // 9. Game-wide statistics start again.
      await tx.statRetired.deleteMany({});
      await tx.statSnapshot.deleteMany({});

      return { players: players.count, crews: crews.count, cars: cars.count, titles: titles.count, casinos: casinos.count, factories: factories.count };
    },
    { maxWait: 15_000, timeout: 180_000 }
  );
}
