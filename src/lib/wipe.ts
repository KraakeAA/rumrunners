import { FREE_RESET } from "@/lib/freechips";
// The full game reset, used by the "Reset the whole game" button in the Admin tools (head administrator only).
//
// Every player goes back to how a brand new account starts, except with no money at all: rank Scum (level 1),
// no experience, no cash or bank, no bullets, no guns or protection, no cars or garage space, no booze or smokes,
// no gym training, no crime practice (so every crime and major job is locked again), no rackets, no stocks,
// no titles (every City Don and the Nation Don are removed), no crews, and every lifetime counter back to 0.
// Every casino and bullet factory goes back to the house, and everything held for a trade, auction, bet or hand is gone.
// The game statistics start again from 0 straight away.
//
// Game admins (and the head administrator) are left exactly as they are: rank, money, gold, cars, guns, casinos,
// crew, everything. Only trades, listings and auctions are cancelled for them too, and whatever of theirs
// was in one comes back to them.
//
// Racket Pass: a new season starts, but permanent pass rewards (safe house, titles, glow, pass cars and protection) are kept.
// What stays for everyone: accounts, usernames, staff roles and bans, profile pictures and quotes, letters, the forums
// (apart from disbanded crews' boards), the global and private chat, friends, the Graveyard, polls, updates, help tickets,
// referrals and the admin log. Players' gold stays too unless wipeGold is set.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { FACTORY, HOUSE_MAX_BET } from "@/lib/venues";
import { rankForLevel } from "@/lib/ranks";
import { getGameStats, STATS_RESET_KEY } from "@/lib/gamestats";
import { nextSeason, regrantAfterWipe } from "@/lib/racketpass-server";

const SHIELD_MS = 7 * 24 * 60 * 60 * 1000; // the same new-player shield a sign-up or a rebirth gets

export type WipeCounts = { players: number; admins: number; crews: number; cars: number; titles: number; casinos: number; factories: number };

export async function wipeEverything(opts: { wipeGold: boolean }): Promise<WipeCounts> {
  const now = new Date();

  const counts = await prisma.$transaction(
    async (tx) => {
      // Everyone's "last seen" time is kept as it was. Without this the reset would stamp every player as
      // just seen, so the whole game would show as online and count in "online in the last 24 hours".
      await tx.$executeRawUnsafe(`CREATE TEMP TABLE wipe_seen ON COMMIT DROP AS SELECT "id", "updatedAt" FROM "Player"`);

      // Game admins and the head administrator are not reset.
      const admins = await tx.player.findMany({ where: { user: { is: { isAdmin: true } } }, select: { id: true } });
      const keep = admins.map((a) => a.id);
      const isKept = (id: string | null | undefined) => Boolean(id && keep.includes(id));
      const player = { notIn: keep }; // "belongs to a player being reset"

      // 1. Things held for trades, listings and auctions are given back where they should be, before those are cleared.
      //    Admins always get theirs back. Players get gold back only if gold is being kept (their cash is wiped anyway).
      const refund = async (id: string, cur: string, amount: number) => {
        if (!(amount > 0)) return;
        if (cur === "gold") {
          if (isKept(id) || !opts.wipeGold) await tx.player.updateMany({ where: { id }, data: { gold: { increment: Math.floor(amount) } } });
        } else if (isKept(id)) {
          await tx.player.updateMany({ where: { id }, data: { money: { increment: amount } } });
        }
      };
      const listings = await tx.goldListing.findMany({ where: { status: "active", remaining: { gt: 0 } }, select: { sellerId: true, remaining: true } });
      for (const l of listings) await refund(l.sellerId, "gold", l.remaining);
      const bids = await tx.auctionLot.findMany({
        where: { status: { in: ["queued", "live"] }, bidderId: { not: null }, bid: { gt: 0 } },
        select: { bidderId: true, bid: true, currency: true }
      });
      for (const b of bids) await refund(b.bidderId as string, b.currency, b.bid);
      const openTrades = await tx.escrow.findMany({ where: { status: { in: ["invited", "active"] } }, select: { id: true } });
      if (openTrades.length > 0) {
        const held = await tx.escrowItem.findMany({
          where: { kind: { in: ["cash", "gold"] }, escrowId: { in: openTrades.map((e) => e.id) } },
          select: { ownerId: true, amount: true, kind: true }
        });
        for (const h of held) await refund(h.ownerId, h.kind, h.amount);
      }
      const bounties = await tx.bounty.findMany({ where: { status: "active" }, select: { placerId: true, amount: true } });
      for (const b of bounties) await refund(b.placerId, "cash", b.amount);

      // 2. Trades, markets, auctions, bounties and searches are cleared for everyone.
      await tx.escrow.deleteMany({}); // escrow items go with them
      await tx.auctionLot.deleteMany({});
      await tx.carListing.deleteMany({});
      await tx.itemListing.deleteMany({});
      await tx.goldListing.deleteMany({});
      await tx.bounty.deleteMany({});
      await tx.hunt.deleteMany({});
      await tx.organisedCrime.deleteMany({}); // jobs in progress; their slots go with them
      await tx.pokerRoom.deleteMany({}); // chips sitting on Hold'em tables
      await tx.stockTrade.deleteMany({}); // share prices start again with no buying or selling pressure
      // Anything of an admin's that was held for one of those is free again.
      if (keep.length > 0) {
        await tx.car.updateMany({ where: { ownerId: { in: keep }, escrowId: { not: null } }, data: { escrowId: null } });
        await tx.statement.updateMany({ where: { ownerId: { in: keep }, escrowId: { not: null } }, data: { escrowId: null } });
        await tx.casino.updateMany({ where: { ownerId: { in: keep }, escrowId: { not: null } }, data: { escrowId: null } });
        await tx.bulletFactory.updateMany({ where: { ownerId: { in: keep }, escrowId: { not: null } }, data: { escrowId: null } });
      }

      // 3. Players' belongings and progress. Admins' are left alone.
      const cars = await tx.car.deleteMany({ where: { ownerId: player } });
      // Garages kept on old names are gone too (admins' are left alone).
      const adminUserIds = (await tx.user.findMany({ where: { isAdmin: true }, select: { id: true } })).map((u) => u.id);
      await tx.pastLife.updateMany({ where: { userId: { notIn: adminUserIds } }, data: { garageSlots: 0, garageCars: Prisma.DbNull } });
      await tx.inventoryItem.deleteMany({ where: { playerId: player } }); // guns, protection, found items and anything else from the Store
      await tx.statement.deleteMany({ where: { ownerId: player } });
      await tx.playerRacket.deleteMany({ where: { playerId: player } });
      await tx.stockHolding.deleteMany({ where: { playerId: player } }); // everyone loses their stocks
      await tx.crimeLog.deleteMany({ where: { playerId: player } }); // crime practice: this is what unlocks crimes and major jobs
      await tx.casinoLog.deleteMany({ where: { playerId: player } });
            await tx.casinoFreeChip.deleteMany({ where: { playerId: player } }); // free chips from casino owners
      await tx.bustMilestone.deleteMany({ where: { playerId: player } });
      await tx.brothelVisit.deleteMany({ where: { playerId: player } });
      await tx.lotteryTicket.deleteMany({ where: { playerId: player } });
      await tx.sportsBet.deleteMany({ where: { playerId: player } }); // open bets lose their stake, the same as all other money
      await tx.blackjackHand.deleteMany({ where: { playerId: player } });
      await tx.pokerHand.deleteMany({ where: { playerId: player } });
      await tx.ocRecord.deleteMany({ where: { playerId: player } });
      await tx.transfer.deleteMany({ where: { OR: [{ fromId: player }, { toId: player }] } });
      if (opts.wipeGold) {
        await tx.goldSale.deleteMany({}); // the "recent value" of gold starts again
        await tx.goldSpend.deleteMany({ where: { playerId: player } });
      }

      // 4. Crews: every crew led by a player is disbanded, with its bank, crew board and crew chat.
      //    A crew led by an admin stays, but every player in it is taken out.
      const gone = await tx.crew.findMany({ where: { leaderId: player }, select: { id: true } });
      const goneIds = gone.map((c) => c.id);
      if (goneIds.length > 0) {
        await tx.forumTopic.deleteMany({ where: { category: { in: goneIds.map((id) => `CREW:${id}`) } } });
        await tx.chatMessage.deleteMany({ where: { crewId: { in: goneIds } } });
      }
      await tx.crewApplication.deleteMany({ where: { playerId: player } });
      await tx.player.updateMany({ where: { id: player, crewId: { not: null } }, data: { crewId: null, crewRole: "member" } });
      const crews = await tx.crew.deleteMany({ where: { id: { in: goneIds } } }); // applications and donations go with them

      // 5. Titles: every City Don and the Nation Don are removed (unless an admin holds one), and anyone who once
      //    declined can be offered one again.
      const titles = await tx.title.updateMany({
        where: keep.length > 0 ? { OR: [{ holderId: null }, { holderId: player }] } : {},
        data: { holderId: null, heldSince: null, offeredToId: null, offerEndsAt: null, earned: 0 }
      });
      await tx.titleDecline.deleteMany({ where: { playerId: player } });

      // 6. Casinos and bullet factories go back to the house, as if nobody had ever owned them (unless an admin owns one).
      const notAdminOwned = keep.length > 0 ? { OR: [{ ownerId: null }, { ownerId: player }] } : {};
      const casinos = await tx.casino.updateMany({
        where: notAdminOwned,
        data: { ownerId: null, ownedSince: null, openAt: null, escrowId: null, chips: 0, maxBet: HOUSE_MAX_BET, profit: 0, plays: 0, wagered: 0, ...FREE_RESET }
      });
      const factories = await tx.bulletFactory.updateMany({
        where: notAdminOwned,
        data: { ownerId: null, escrowId: null, stock: 0, pricePerBullet: FACTORY.defaultPrice, totalProduced: 0, revenue: 0, meltEarned: 0, lastProducedAt: now }
      });

      // 7. Christmas ornaments in hand (and any hanging on a screen right now) are gone. They can still be collected.
      await tx.ornament.updateMany({ where: { playerId: player }, data: { count: 0, kind: null, expiresAt: null } });

      // 8. Every player, alive or dead, back to the start.
      const players = await tx.player.updateMany({
        where: { id: player },
        data: {
          rank: rankForLevel(1),
          rankLevel: 1,
          peakRankLevel: 1,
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
          bornAt: now, // bank history from before the reset belongs to the old game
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
          ocResetAt: now, // no organised crime wait carried over
          currentCity: "London",
          travelDestination: null,
          travelStartedAt: null,
          travelArrivesAt: null,
          driveStartedAt: null,
          driveArrivesAt: null,
          borderHeat: 0,
          borderHeatAt: null,
          profileViews: 0,
          introSeenAt: null, // everyone sees the opening scene again at the start of the new round
          suppliesUsedAt: Prisma.DbNull // found-item waits start fresh
        }
      });

      // 8b. The Racket Pass: a new season starts (everyone's tiers and Stars begin again), but permanent rewards carry
      //     over. The safe house and titles simply stay unlocked; the pass cars and protection are handed back now.
      await nextSeason(tx);
      await regrantAfterWipe(tx, keep);
      await tx.player.updateMany({
        where: { id: player },
        data: { safeEnteredAt: null, safeUntil: null, safeDay: null, safeUsedMs: 0, safeLastIn: null, safeLastOut: null, lastShotAt: null, lastFiredAt: null }
      });

      // 9. The game statistics start again from 0: lives that ended before the reset no longer count, saved copies
      //    are thrown away, and nothing from before this moment is counted (see src/lib/gamestats.ts).
      await tx.statRetired.deleteMany({});
      await tx.statSnapshot.deleteMany({});
      await tx.setting.upsert({
        where: { key: STATS_RESET_KEY },
        update: { value: now.toISOString() },
        create: { key: STATS_RESET_KEY, value: now.toISOString() }
      });

      // Put everyone's "last seen" back (see the top).
      await tx.$executeRawUnsafe(`UPDATE "Player" p SET "updatedAt" = w."updatedAt" FROM wipe_seen w WHERE p."id" = w."id"`);

      return {
        players: players.count,
        admins: keep.length,
        crews: crews.count,
        cars: cars.count,
        titles: titles.count,
        casinos: casinos.count,
        factories: factories.count
      };
    },
    // A whole-game reset touches every table, so it gets far longer than the usual 5 seconds.
    { maxWait: 15_000, timeout: 180_000 }
  );

  // The new statistics (all 0) are worked out straight away, so the Statistics page shows the reset at once.
  await getGameStats(true).catch((error) => console.error("Stats refresh after reset failed:", error));
  return counts;
}
