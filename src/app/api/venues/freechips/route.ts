import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { CASINO_GAMES, CITIES, isHouseOnly } from "@/lib/venues";
import { staffLevel } from "@/lib/staff";
import { FREE_MAX_AMOUNT, FREE_MIN_RANK, type FreeInfo } from "@/lib/freechips";

// Free chips at a casino. GET shows the offer and the player's own free chips. POST: players claim; owners switch the
// offer on or off, set the amount each player can claim, add to or take out of the pool, and open a new round of claims.

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

function valid(city: string, game: string) {
  return CITIES.includes(city) && CASINO_GAMES.some((g) => g.key === game);
}

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const url = new URL(req.url);
  const city = String(url.searchParams.get("city") ?? "");
  const game = String(url.searchParams.get("game") ?? "");
  if (!valid(city, game)) return NextResponse.json({ error: "Unknown casino." }, { status: 400 });

  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const casino = await prisma.casino.findUnique({ where: { city_game: { city, game } } });
  if (!casino || isHouseOnly(game) || !casino.ownerId) {
    return NextResponse.json({ on: false, amount: 0, left: 0, isOwner: false, balance: 0, claimed: false } satisfies FreeInfo);
  }

  const row = await prisma.casinoFreeChip.findUnique({ where: { casinoId_playerId: { casinoId: casino.id, playerId: player.id } } });
  const isOwner = casino.ownerId === player.id;
  const amount = casino.freeAmount;
  const info: FreeInfo = {
    on: casino.freeOn && amount >= 1,
    amount,
    left: amount >= 1 ? Math.floor(casino.freePool / amount) : 0,
    isOwner,
    balance: row?.balance ?? 0,
    claimed: !!row && row.round === casino.freeRound,
    ...(isOwner ? { pool: casino.freePool, claims: casino.freeClaims, claimedTotal: casino.freeClaimed, switchedOn: casino.freeOn } : {})
  };
  return NextResponse.json(info, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? "");
  const city = String(body?.city ?? "");
  const game = String(body?.game ?? "");
  if (!valid(city, game)) return NextResponse.json({ error: "Unknown casino." }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");
      const casino = await tx.casino.findUnique({ where: { city_game: { city, game } } });
      if (!casino || isHouseOnly(game) || !casino.ownerId) throw new Error("NO_OWNER");

      if (action === "claim") {
        if (casino.ownerId === player.id) throw new Error("OWN_CASINO");
        if (casino.escrowId) throw new Error("IN_ESCROW");
        if (casino.openAt && casino.openAt.getTime() > Date.now()) throw new Error("OPENING");
        if (!casino.freeOn || casino.freeAmount < 1) throw new Error("OFF");
        if (player.currentCity !== city) throw new Error("NOT_IN_CITY");
        if (player.rankLevel < FREE_MIN_RANK) throw new Error("RANK");
        const user = await tx.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } });
        if (staffLevel(user) >= 2) throw new Error("STAFF");

        const prev = await tx.casinoFreeChip.findUnique({ where: { casinoId_playerId: { casinoId: casino.id, playerId: player.id } } });
        if (prev && prev.round === casino.freeRound) throw new Error("CLAIMED");

        // Take it from the pool only if it is still there, so two players cannot both get the last claim.
        const amount = casino.freeAmount;
        const took = await tx.casino.updateMany({
          where: { id: casino.id, ownerId: casino.ownerId, freeOn: true, freeAmount: amount, freeRound: casino.freeRound, freePool: { gte: amount } },
          data: { freePool: { decrement: amount }, freeClaims: { increment: 1 }, freeClaimed: { increment: amount } }
        });
        if (took.count !== 1) throw new Error("GONE");

        const row = await tx.casinoFreeChip.upsert({
          where: { casinoId_playerId: { casinoId: casino.id, playerId: player.id } },
          create: { casinoId: casino.id, playerId: player.id, balance: amount, round: casino.freeRound },
          update: { balance: { increment: amount }, round: casino.freeRound, claimedAt: new Date() }
        });
        return { message: `You claimed ${gbp(amount)} in free chips. They are bet before your cash, and winnings are paid as cash.`, balance: row.balance };
      }

      // Everything below is for the owner.
      if (casino.ownerId !== player.id) throw new Error("NOT_OWNER");
      if (casino.escrowId) throw new Error("IN_ESCROW");

      if (action === "setOn") {
        const on = body?.on === true;
        if (on && casino.freeAmount < 1) throw new Error("NO_AMOUNT");
        await tx.casino.update({ where: { id: casino.id }, data: { freeOn: on } });
        return { message: on ? "Free chips are on. Players can claim them." : "Free chips are off. Nobody can claim more." };
      }

      if (action === "setAmount") {
        const amount = Number(body?.amount);
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > FREE_MAX_AMOUNT) throw new Error("BAD_AMOUNT");
        await tx.casino.update({ where: { id: casino.id }, data: { freeAmount: amount } });
        return { message: `Each player can now claim ${gbp(amount)}.` };
      }

      if (action === "fund") {
        const amount = Number(body?.amount);
        if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("BAD_AMOUNT");
        const paid = await tx.player.updateMany({ where: { id: player.id, money: { gte: amount } }, data: { money: { decrement: amount } } });
        if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");
        await tx.casino.update({ where: { id: casino.id }, data: { freePool: { increment: amount } } });
        return { message: `You put ${gbp(amount)} into the free chip pool.` };
      }

      if (action === "unfund") {
        const amount = Number(body?.amount);
        if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("BAD_AMOUNT");
        const taken = await tx.casino.updateMany({
          where: { id: casino.id, ownerId: player.id, freePool: { gte: amount } },
          data: { freePool: { decrement: amount } }
        });
        if (taken.count !== 1) throw new Error("NOT_ENOUGH_POOL");
        await tx.player.update({ where: { id: player.id }, data: { money: { increment: amount } } });
        return { message: `You took ${gbp(amount)} out of the pool.` };
      }

      if (action === "newRound") {
        await tx.casino.update({ where: { id: casino.id }, data: { freeRound: { increment: 1 }, freeClaims: 0, freeClaimed: 0 } });
        return { message: "A new round has started. Every player can claim again while the pool lasts." };
      }

      throw new Error("BAD_ACTION");
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    const map: Record<string, [string, number]> = {
      NO_OWNER: ["Nobody owns this casino.", 400],
      OWN_CASINO: ["You own this casino.", 400],
      IN_ESCROW: ["This casino is held for a trade or an auction right now.", 400],
      OPENING: ["This casino is still being stocked. Try again when it opens.", 400],
      OFF: ["The owner isn't giving out free chips right now.", 400],
      NOT_IN_CITY: ["You need to be in this city to claim the free chips.", 400],
      RANK: [`You need to reach rank ${FREE_MIN_RANK} to claim free chips.`, 403],
      STAFF: ["Staff can't claim free chips.", 403],
      CLAIMED: ["You have already claimed your free chips here.", 400],
      GONE: ["The free chips have all been claimed.", 400],
      NOT_OWNER: ["You do not own this casino.", 403],
      NO_AMOUNT: ["Set how much each player can claim first.", 400],
      BAD_AMOUNT: ["Enter a whole number, at least 1 (and not an enormous one).", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash.", 400],
      NOT_ENOUGH_POOL: ["The pool doesn't hold that much.", 400],
      BAD_ACTION: ["Unknown action.", 400],
      PLAYER_NOT_FOUND: ["Player not found.", 404]
    };
    if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    console.error("Free chips action failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
