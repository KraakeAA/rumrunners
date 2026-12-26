import { FREE_RESET } from "@/lib/freechips";
import { NextResponse } from "next/server";
import { fileGrave } from "@/lib/grave";
import { lockPlayer } from "@/lib/lock";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isContactName } from "@/lib/missions";
import { SCRIPT_JAIL_REASON } from "@/lib/scripters";

import { cancelEscrowsFor } from "@/lib/escrow";
import { dropPokerSeatsForRebirth } from "@/lib/holdem/server";
import { chaosOn, giveChaosKit } from "@/lib/chaos";
import { regrantFor } from "@/lib/racketpass-server";

const SHIELD_MS = 7 * 24 * 60 * 60 * 1000;
const NAME = /^[a-zA-Z0-9_]{3,18}$/;

class Refuse extends Error {}

export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const mode = String(body.mode ?? "");

    // A seat at a poker table does not survive into the next life.
    await dropPokerSeatsForRebirth(userId);

    await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");
      if (me.health > 0) throw new Refuse("You are still alive.");
      // Dying does not get anyone out of The Sewer: a sentence for a suspected scripter carries over to the new life.
      const sewerKeep = me.jailReason === SCRIPT_JAIL_REASON && !!me.jailUntil && me.jailUntil.getTime() > Date.now();

      // Keep the name that just died, so it stays reserved and can be revived later.
      const deathCrew = me.crewId
        ? await tx.crew.findUnique({ where: { id: me.crewId }, select: { name: true, color: true } })
        : null;
      const graveId = await fileGrave(tx, {
        userId,
        username: me.username,
        rank: me.rank,
        rankLevel: me.rankLevel,
        diedAt: me.diedAt,
        killedBy: me.killedBy,
        currentCity: me.currentCity,
        profilePictureUrl: me.profilePictureUrl ?? null,
        bornAt: me.bornAt,
        crewName: deathCrew?.name ?? null,
        crewColor: deathCrew?.color ?? null
      });

      // Each name has its own garage. The one this name had is kept on its grave: the space, and the cars inside it.
      const garagedNow = await tx.car.findMany({ where: { ownerId: me.id, garaged: true, escrowId: null } });
      await tx.pastLife.update({
        where: { id: graveId },
        data: {
          garageSlots: me.garageSlots,
          garageCars: JSON.parse(
            JSON.stringify(
              garagedNow.map((c) => ({
                model: c.model,
                originCity: c.originCity,
                city: c.city,
                plate: c.plate,
                damage: c.damage,
                plateChanged: c.plateChanged,
                hasShipped: c.hasShipped,
                favourite: c.favourite,
                createdAt: c.createdAt
              }))
            )
          ) as Prisma.InputJsonValue
        }
      });

      let newName = "";

      if (mode === "new") {
        const wanted = String(body.username ?? "").trim();
        if (!NAME.test(wanted)) {
          throw new Refuse("Use 3 to 18 letters, numbers or underscores.");
        }
        const taken = await tx.player.findFirst({
          where: { username: { equals: wanted, mode: "insensitive" } },
          select: { id: true }
        });
        const ghost = await tx.pastLife.findFirst({
          where: { username: { equals: wanted, mode: "insensitive" } },
          select: { id: true }
        });
        if (taken || ghost || isContactName(wanted)) throw new Refuse("That name is already taken.");
        newName = wanted;
      } else if (mode === "revive") {
        const life = await tx.pastLife.findUnique({ where: { id: String(body.id ?? "") } });
        if (!life || life.userId !== userId) throw new Refuse("That name isn't yours to revive.");
        newName = life.username;
        await tx.pastLife.update({ where: { id: life.id }, data: { revivedAt: new Date() } });
      } else {
        throw new Refuse("Choose a new name or revive an old one.");
      }

      // Reviving a name brings back the garage it had when it died (even if other names have lived since).
      // A brand new name starts with no garage.
      type KeptCar = { model: string; originCity: string; city: string; plate: string; damage: number; plateChanged: boolean; hasShipped: boolean; favourite: boolean; createdAt: string };
      let restoredSlots = 0;
      let restoredCars: KeptCar[] = [];
      if (mode === "revive") {
        const stashes = await tx.pastLife.findMany({
          where: { userId, username: { equals: newName, mode: "insensitive" } },
          select: { id: true, garageSlots: true, garageCars: true }
        });
        restoredSlots = stashes.reduce((m, x) => Math.max(m, x.garageSlots), 0);
        restoredCars = stashes.flatMap((x) => (Array.isArray(x.garageCars) ? (x.garageCars as unknown as KeptCar[]) : []));
        await tx.pastLife.updateMany({
          where: { id: { in: stashes.map((x) => x.id) } },
          data: { garageSlots: 0, garageCars: Prisma.DbNull }
        });
      }
            // Any trade in progress is called off and the other side gets their goods back.
      await cancelEscrowsFor(tx, me.id);

      // Keep this life's totals in the game-wide statistics before they are wiped.
      const crimeGroups = await tx.crimeLog.groupBy({
        by: ["success"],
        where: { playerId: me.id },
        _count: { _all: true },
        _sum: { cashChange: true }
      });
      const crimesTotal = crimeGroups.reduce((n, g) => n + g._count._all, 0);
      const won = crimeGroups.find((g) => g.success);
      const crimesWon = won?._count._all ?? 0;
      const crimeCash = Math.max(0, won?._sum.cashChange ?? 0);
      await tx.statRetired.upsert({
        where: { id: "retired" },
        create: {
          id: "retired",
          theftWins: me.theftWins,
          theftFails: me.theftFails,
          ocsLed: me.ocsLed,
          ocEarned: me.ocEarned,
          kills: me.kills,
          boozeSold: me.boozeSold,
          crimesTotal,
          crimesWon,
          crimeCash
        },
        update: {
          theftWins: { increment: me.theftWins },
          theftFails: { increment: me.theftFails },
          ocsLed: { increment: me.ocsLed },
          ocEarned: { increment: me.ocEarned },
          kills: { increment: me.kills },
          boozeSold: { increment: me.boozeSold },
          crimesTotal: { increment: crimesTotal },
          crimesWon: { increment: crimesWon },
          crimeCash: { increment: crimeCash }
        }
      });

      // Wipe everything the old life owned.
      await tx.inventoryItem.deleteMany({ where: { playerId: me.id } });
      await tx.car.deleteMany({ where: { ownerId: me.id } });
      await tx.playerRacket.deleteMany({ where: { playerId: me.id } });
      await tx.crimeLog.deleteMany({ where: { playerId: me.id } });
      await tx.casinoLog.deleteMany({ where: { playerId: me.id } });
      await tx.bustMilestone.deleteMany({ where: { playerId: me.id } });
      await tx.lotteryTicket.deleteMany({ where: { playerId: me.id } });
      await tx.blackjackHand.deleteMany({ where: { playerId: me.id } });
      await tx.pokerHand.deleteMany({ where: { playerId: me.id } });
      await tx.organisedCrime.deleteMany({ where: { leaderId: me.id } });
      await tx.ocSlot.updateMany({
        where: { playerId: me.id },
        data: { playerId: null, state: "empty", percent: null, choice: null, carId: null }
      });
      await tx.message.updateMany({ where: { toId: me.id, receiverHidden: false }, data: { receiverHidden: true } });
      // Witness statements are part of the old life's belongings.
      await tx.statement.deleteMany({ where: { ownerId: me.id } });
      // A crew leader's crew ends with them (it normally ended the moment they were shot). A member keeps their place.
      await tx.crewApplication.deleteMany({ where: { playerId: me.id } });
      const leaderOfCrew = (await tx.crew.count({ where: { leaderId: me.id } })) > 0;
      await tx.crew.deleteMany({ where: { leaderId: me.id } });
      // Detectives he hired, and any still looking for him, die with the old life.
      await tx.hunt.deleteMany({ where: { OR: [{ hunterId: me.id }, { targetId: me.id }] } });
      await tx.crewSpy.deleteMany({ where: { hunterId: me.id } });
      await tx.bounty.updateMany({
        where: { targetId: me.id, status: "active" },
        data: { status: "expired", resolvedAt: new Date() }
      });
      await tx.casino.updateMany({ where: { ownerId: me.id }, data: { ownerId: null, escrowId: null, ownedSince: null, openAt: null, chips: 0, profit: 0, plays: 0, wagered: 0, ...FREE_RESET } });
      await tx.bulletFactory.updateMany({ where: { ownerId: me.id }, data: { ownerId: null, escrowId: null, stock: 0, pricePerBullet: 3 } });
            // Gold held in Marketplace listings goes back to the player; gold is the one thing that survives.
      const listed = await tx.goldListing.findMany({
        where: { sellerId: me.id, status: "active" },
        select: { remaining: true }
      });
      const returned = listed.reduce((n, l) => n + l.remaining, 0);
      await tx.goldListing.updateMany({
        where: { sellerId: me.id, status: "active" },
        data: { status: "removed", remaining: 0 }
      });

      // Back to the start. Gold is the only thing that survives.
      await tx.player.update({
        where: { id: me.id },
        data: {
          username: newName,
          // Back in the crew, but not counted towards its layers for 24 hours. (A leader's crew was deleted above.)
          ...(me.crewId && !leaderOfCrew
            ? { crewRevivedAt: new Date(), crewRole: "member" }
            : { crewId: null, crewRole: "member", crewRevivedAt: null }),
          rank: "Scum",
          rankLevel: 1,
          peakRankLevel: Math.max(me.peakRankLevel ?? 1, me.rankLevel),
          money: 500,
          bank: 0,
          bankSince: null,
          bullets: 0,
          health: 100,
          healthAt: null,
          kills: 0,
          bornAt: new Date(),
          protection: 0,
          equipped: Prisma.DbNull,
          energy: 400,
          maxEnergy: 400,
          experience: 0,
          strengthPts: 0,
          staminaPts: 0,
          agilityPts: 0,
          lastEnergyAt: new Date(),
          lastCrimeAt: null,
          lastTheftAt: null,
          theftTimes: Prisma.DbNull,
          theftPractice: Prisma.DbNull,
          jailUntil: sewerKeep ? me.jailUntil : null,
          jailReason: sewerKeep ? me.jailReason : null,
          jailSecurity: sewerKeep ? me.jailSecurity : 1,
          selfBustUsed: sewerKeep,
          // Safe House time starts fresh with the new life.
          safeEnteredAt: null,
          safeUntil: null,
          safeDay: null,
          safeUsedMs: 0,
          safeLastIn: null,
          safeLastOut: null,
          bustWins: 0,
          bustFails: 0,
          bustStreak: 0,
          bustBest: 0,
          bustWorst: 0,
          garageSlots: restoredSlots,
          cargo: Prisma.DbNull,
          cargoFrom: Prisma.DbNull,
          boozeStock: Prisma.DbNull,
          // Cigarettes and cigars, and the shelves they were bought from, go with the old life too.
          smokes: Prisma.DbNull,
          smokesFrom: Prisma.DbNull,
          smokesStock: Prisma.DbNull,
          equippedCarId: null,
          theftWins: 0,
          theftFails: 0,
          boozeBought: 0,
          boozeSold: 0,
          boozeSpent: 0,
          boozeEarned: 0,
          ocsDone: 0,
          ocsLed: 0,
          ocEarned: 0,
          // A new life starts with no organised crime wait left over from the old one.
          ocResetAt: new Date(),
          currentCity: "London",
          travelDestination: null,
          travelStartedAt: null,
          travelArrivesAt: null,
          driveStartedAt: null,
          driveArrivesAt: null,
          borderHeat: 0,
          borderHeatAt: null,
          profilePictureUrl: null,
          profileQuote: null,
          profileStatus: null,
          statusExpiresAt: null,
          profileViews: 0,
          gold: { increment: returned },
          shieldUntil: new Date(Date.now() + SHIELD_MS),
          diedAt: null,
          killedBy: null
        }
      });
      // Chaos mode: the new life starts with the chaos kit (rank, cash, bullets, best gun and protection, no shield).
      if (await chaosOn()) await giveChaosKit(tx, me.id);
      // The garage this name had comes back: its cars go straight in, safe and green.
      for (const c of restoredCars) {
        await tx.car.create({
          data: {
            ownerId: me.id,
            model: c.model,
            originCity: c.originCity,
            city: c.city,
            plate: c.plate,
            damage: c.damage,
            plateChanged: c.plateChanged,
            hasShipped: c.hasShipped,
            favourite: c.favourite,
            garaged: true,
            heat: 0,
            heatAt: new Date(),
            sweptAt: new Date(),
            createdAt: new Date(c.createdAt)
          }
        });
      }
      // The Racket Pass cars are permanent: they come back with the new life. (The Armoured Limousine is one life only.)
      await regrantFor(tx, me.id, "London");
      // A new life starts the missions again from mission 1.
      await tx.missionRun.updateMany({
        where: { playerId: me.id },
        data: { mission: 1, active: false, startedAt: null, readyAt: null, base: Prisma.DbNull, state: Prisma.DbNull, filmsSeenAt: null, ending: null }
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Refuse) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Rebirth failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
