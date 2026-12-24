import { NextResponse } from "next/server";
import { userTag } from "@/lib/mailtext";
import { lockPlayer } from "@/lib/lock";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { ABSOLUTE_MAX_BET, HOUSE_MAX_BET, MIN_BET, MIN_OWNER_MAX_BET, OPENING_WINDOW_MS, houseMaxBet, isHouseOnly } from "@/lib/venues";
import { expireEscrowIfStale } from "@/lib/escrow";
import { getPlinkoSettings } from "@/lib/plinko-settings";
import { STAFF_ONLY_CASINO_CITIES, staffLevel } from "@/lib/staff";
import { pushCasino } from "@/lib/casino-live";
import { FREE_RESET } from "@/lib/freechips";
// Casinos in STAFF_ONLY_CASINO_CITIES (see src/lib/staff.ts) belong to the staff. Admins and moderators may only gamble
// there, and everyone else is turned away at the door. Every other city is for players only.

type Tx = Prisma.TransactionClient;

// Cash and chips are stored as whole numbers that stay exact up to about 9 quadrillion. Nothing may be pushed past that.
const INT_MAX = Number.MAX_SAFE_INTEGER;
const INT_MIN = -Number.MAX_SAFE_INTEGER;
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const room = (current: number, add: number) =>
  Math.max(INT_MIN - current, Math.min(INT_MAX - current, add));

export function validBet(bet: number) {
  return Number.isSafeInteger(bet) && bet >= MIN_BET && bet <= ABSOLUTE_MAX_BET;
}

// Finds (or creates) the casino in the player's city and checks they may play there.
async function openTable(tx: Tx, userId: string, game: string, bet: number) {
  const player = await tx.player.findUnique({ where: { userId } });
  if (!player) throw new Error("PLAYER_NOT_FOUND");
  if (player.jailUntil && player.jailUntil.getTime() > Date.now()) throw new Error("JAILED");

  const city = player.currentCity || "London";
  const user = await tx.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } });
  const staff = staffLevel(user) >= 2;
  const staffCity = STAFF_ONLY_CASINO_CITIES.includes(city);
  if (staffCity && !staff) throw new Error("STAFF_ONLY_CITY");
  if (!staffCity && staff) throw new Error("PLAYERS_ONLY_CITY");
  await tx.casino.createMany({ data: [{ city, game, maxBet: houseMaxBet(game) }], skipDuplicates: true });
  const found = await tx.casino.findUnique({ where: { city_game: { city, game } } });
  if (!found) throw new Error("CASINO_NOT_FOUND");

  // War is always the house: no owner, no escrow, a fixed limit.
  if (isHouseOnly(game)) {
    // Plinko's switch and limit are set by the head administrator and cover every city.
    let limit = houseMaxBet(game);
    if (game === "Plinko") {
      const plinko = await getPlinkoSettings();
      if (!plinko.open) throw new Error("PLINKO_CLOSED");
      limit = plinko.maxBet;
    }
    if (bet > limit) throw new Error("OVER_MAX_BET:" + limit);
    return { player, casino: { ...found, ownerId: null, escrowId: null }, city };
  }

  const casino = found;
  if (casino.ownerId === player.id) throw new Error("OWN_CASINO");

  // A casino nobody owns is shut: it can only be bought, never played.
  if (!casino.ownerId) throw new Error("NO_OWNER");

  // A casino held by the Escrow agent is shut. If its trade has run out of time it is released first.
  // One held for a live auction stays shut until the auction is over.
  if (casino.escrowId && (casino.escrowId.startsWith("auction:") || casino.escrowId.startsWith("market:"))) throw new Error("IN_ESCROW");
  if (casino.escrowId) {
    const released = await expireEscrowIfStale(tx, casino.escrowId);
    if (!released) throw new Error("IN_ESCROW");
  }

  // A player-owned casino stays shut for a few minutes after a change of owner.
  // Any bet up to its limit is taken. If a win is bigger than its chips, the winner is
  // paid what is left and takes the casino over (see settle).
  if (casino.ownerId) {
    if (casino.openAt && casino.openAt.getTime() > Date.now()) {
      throw new Error("CASINO_OPENING:" + Math.ceil((casino.openAt.getTime() - Date.now()) / 1000));
    }
  }

  const limit = casino.ownerId ? casino.maxBet : HOUSE_MAX_BET;
  if (bet > limit) throw new Error("OVER_MAX_BET:" + limit);

  return { player, casino, city };
}

// Takes a bet. At a player-owned casino the player's free chips for that casino are bet first, then their cash.
// If there is not enough of both together, nothing is taken (the caller's transaction is rolled back).
async function takeBet(tx: Tx, playerId: string, bet: number, casinoId?: string | null) {
  let rest = bet;
  if (casinoId) {
    const row = await tx.casinoFreeChip.findUnique({ where: { casinoId_playerId: { casinoId, playerId } } });
    const use = Math.min(row?.balance ?? 0, bet);
    if (row && use > 0) {
      const took = await tx.casinoFreeChip.updateMany({
        where: { casinoId, playerId, balance: { gte: use } },
        data: { balance: { decrement: use } }
      });
      if (took.count === 1) rest = bet - use;
    }
  }
  if (rest <= 0) return;
  const debit = await tx.player.updateMany({
    where: { id: playerId, money: { gte: rest } },
    data: { money: { decrement: rest } }
  });
  if (debit.count !== 1) throw new Error("INSUFFICIENT_FUNDS");
}

// Pays out a finished game. If `prepaid` the bet has already been taken from the player.
async function settle(
  tx: Tx,
  player: { id: string },
  casino: { id: string; ownerId: string | null },
  game: string,
  bet: number,
  multiplier: number,
  outcome: Record<string, unknown>,
  prepaid: boolean,
  city: string,
  fixedPayout?: number
) {
  if (!prepaid) await takeBet(tx, player.id, bet, casino.ownerId ? casino.id : null);
    // Tell the owner's page (if it is open) that something happened at their casino.
  if (casino.ownerId) pushCasino(city, game);

  // A win can never push the player's cash past the largest number the game can hold.
  const holding = await tx.player.findUnique({ where: { id: player.id }, select: { money: true } });
  const cashRoom = Math.max(0, INT_MAX - (holding?.money ?? 0));

  // What the game says the player won. If the casino cannot cover it, the player is paid less (see below).
  const fullPayout = Math.min(fixedPayout ?? Math.floor(bet * multiplier), cashRoom);
  let payout = fullPayout;
  let takeover = false;
  let previousOwner: string | null = null;

  if (casino.ownerId) {
    // The casino's chips are the bank. The stake goes into the chips first.
    const bank = await tx.casino.findUnique({
      where: { id: casino.id },
      select: { chips: true, profit: true, wagered: true }
    });
    await tx.casino.update({
      where: { id: casino.id },
      data: { chips: { increment: Math.max(0, room(bank?.chips ?? 0, bet)) } }
    });

    if (payout > 0) {
      const covered = await tx.casino.updateMany({
        where: { id: casino.id, chips: { gte: payout } },
        data: { chips: { decrement: payout } }
      });

      // The casino is bust if it could not pay the win, or if paying it left the chips at nothing.
      const paidInFull = covered.count === 1;
      const chipsAfter = paidInFull
        ? (await tx.casino.findUnique({ where: { id: casino.id }, select: { chips: true } }))?.chips ?? 0
        : 0;

      // A push (stake returned) never counts as a bust.
      if (!paidInFull || (payout > bet && chipsAfter <= 0)) {
        // If the chips could not cover the win, the player takes whatever is left.
        if (!paidInFull) {
          const left = await tx.casino.findUnique({ where: { id: casino.id }, select: { chips: true } });
          payout = Math.min(left?.chips ?? 0, cashRoom);
        }

        // The owner could not pay in full, so the player takes the casino over.
        const oldOwner = await tx.player.findUnique({ where: { id: casino.ownerId }, select: { id: true, username: true } });
        const winner = await tx.player.findUnique({ where: { id: player.id }, select: { username: true } });
        const freeBank = await tx.casino.findUnique({ where: { id: casino.id }, select: { freePool: true } });
        const freePoolLeft = freeBank?.freePool ?? 0;
        takeover = true;
        previousOwner = oldOwner?.username ?? null;
        await tx.casino.update({
          where: { id: casino.id },
          data: {
            ownerId: player.id,
            ownedSince: new Date(),
            chips: 0,
            openAt: new Date(Date.now() + OPENING_WINDOW_MS),
            maxBet: MIN_OWNER_MAX_BET,
            profit: 0,
            plays: 0,
            wagered: 0,
            ...FREE_RESET
          }
        });
        // Whatever was left in the old owner's free chip pool goes back to them as cash.
        if (oldOwner && freePoolLeft > 0) {
                    await tx.player.update({ where: { id: oldOwner.id }, data: { money: { increment: freePoolLeft } } });
        }
        if (oldOwner) {
          const who = userTag(winner?.username ?? "A player");
          await tx.message.create({
            data: {
              toId: oldOwner.id,
              fromName: "The Casino",
              subject: "You lost your casino",
              body:
                `Your ${game} casino in ${city} has gone bust.\n\n` +
                `Taken by: ${who}\n` +
                `Busted: ${new Date().toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(",", " at")}\n` +
                `Their bet: ${gbp(bet)}\n` +
                                `Their win: ${gbp(fullPayout)}\n` +
                (paidInFull
                  ? `Paid out: ${gbp(payout)} (every chip the casino had)\n\n`
                  : `Paid out: ${gbp(payout)} (all the casino had left)\n\n`) +
                `${who} now owns the casino.`
            }
          });
        }
      }
    }

    if (!takeover) {
      const net = bet - payout;
      await tx.casino.update({
        where: { id: casino.id },
        data: {
          profit: { increment: room(bank?.profit ?? 0, net) },
          plays: { increment: 1 },
          wagered: { increment: Math.max(0, room(bank?.wagered ?? 0, bet)) }
        }
      });
    }
  } else {
    await tx.casino.update({
      where: { id: casino.id },
      data: { plays: { increment: 1 }, wagered: { increment: bet } }
    });
  }

  const updated = await tx.player.update({
    where: { id: player.id },
    data: { money: { increment: payout } }
  });

  await tx.casinoLog.create({
    data: { playerId: player.id, game, bet, payout, outcome: { ...outcome, city } as unknown as Prisma.InputJsonValue }
  });

  return { money: updated.money, bet, payout, fullPayout, net: payout - bet, takeover, previousOwner, city };
}
export function wagerError(error: unknown, game: string) {
  const message = error instanceof Error ? error.message : "";

  if (message === "JAILED")
    return NextResponse.json({ error: "There is no gambling from a prison cell." }, { status: 403 });
  if (message === "STAFF_ONLY_CITY")
    return NextResponse.json({ error: "The Glasgow casinos are closed to the public. Try your luck in another city." }, { status: 403 });
  if (message === "PLAYERS_ONLY_CITY")
    return NextResponse.json({ error: `Staff can't gamble here. Staff tables are in ${STAFF_ONLY_CASINO_CITIES.join(", ")}.` }, { status: 403 });
  if (message === "INSUFFICIENT_FUNDS")
    return NextResponse.json({ error: "You do not have enough cash." }, { status: 400 });
  if (message === "OWN_CASINO")
    return NextResponse.json({ error: "You own this casino. Open its control page instead." }, { status: 400 });
  if (message === "NO_OWNER")
    return NextResponse.json({ error: "Nobody owns this casino. It is shut until someone buys it." }, { status: 400 });
  if (message === "IN_ESCROW")
    return NextResponse.json({ error: "This casino is held for a trade or an auction and is closed until that ends." }, { status: 400 });
  if (message === "HAND_IN_PLAY")
    return NextResponse.json({ error: "Finish your current hand first." }, { status: 400 });
  if (message === "NO_HAND")
    return NextResponse.json({ error: "There is no hand in play." }, { status: 400 });
  if (message.startsWith("CASINO_OPENING:")) {
    const secs = Number(message.split(":")[1]) || 0;
    return NextResponse.json(
      { error: `This casino has a new owner and is still being stocked. It opens in ${Math.floor(secs / 60)}m ${secs % 60}s.` },
      { status: 400 }
    );
  }
  if (message === "CASINO_BROKE")
    return NextResponse.json({ error: "The casino doesn't have enough chips to cover that bet." }, { status: 400 });
  if (message.startsWith("OVER_MAX_BET:")) {
    const limit = Number(message.split(":")[1]);
    return NextResponse.json(
      { error: `The maximum bet here is £${limit.toLocaleString("en-GB")}.` },
      { status: 400 }
    );
  }
  if (message === "PLINKO_CLOSED")
    return NextResponse.json({ error: "Plinko is closed at the moment. Try again later." }, { status: 400 });
  if (message === "HOUSE_ONLY")
    return NextResponse.json({ error: "This table is always run by the house." }, { status: 400 });
  if (message === "PLAYER_NOT_FOUND")
    return NextResponse.json({ error: "Player not found." }, { status: 404 });

  console.error(`${game} wager failed:`, error);
  return NextResponse.json(
    { error: "The game could not be completed. Your cash has not been charged." },
    { status: 500 }
  );
}

// One-shot games (slots, keno, roulette, war): stake, result and payout in one go.
export type WagerHook = (
  tx: Tx,
  ctx: { bet: number; casinoId: string; takeover: boolean }
) => Promise<{ extra: number; info: Record<string, unknown> }>;

export async function runWager(
  game: string,
  bet: number,
  outcome: Record<string, unknown>,
  multiplier: number,
  fixedPayout?: number,
  hook?: WagerHook
) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  if (!validBet(bet))
    return NextResponse.json({ error: "The minimum bet is £100." }, { status: 400 });
  if (!Number.isFinite(multiplier) || multiplier < 0)
    return NextResponse.json({ error: "Invalid game result." }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const { player, casino, city } = await openTable(tx, userId, game, bet);
      const base = await settle(tx, player, casino, game, bet, multiplier, outcome, false, city, fixedPayout);
      if (!hook) return base;
      // A game can add a prize paid from somewhere other than the casino's chips (the slot jackpots).
      const more = await hook(tx, { bet, casinoId: casino.id, takeover: base.takeover });
      if (more.extra <= 0) return { ...base, ...more.info };
      const paid = await tx.player.update({ where: { id: player.id }, data: { money: { increment: more.extra } } });
      return {
        ...base,
        money: paid.money,
        payout: base.payout + more.extra,
        fullPayout: base.fullPayout + more.extra,
        net: base.net + more.extra,
        ...more.info
      };
    });
    return NextResponse.json({ ...result, ...outcome });
  } catch (error) {
    return wagerError(error, game);
  }
}

// More stake put down in the middle of a hand (a double, a split or insurance).
export async function takeExtra(tx: Tx, playerId: string, amount: number, city?: string, game?: string) {
  let casinoId: string | null = null;
  if (city && game) {
    const c = await tx.casino.findUnique({ where: { city_game: { city, game } }, select: { id: true, ownerId: true } });
    if (c?.ownerId && c.ownerId !== playerId) casinoId = c.id;
  }
  await takeBet(tx, playerId, amount, casinoId);
}

// Multi-step games (blackjack): the bet is taken when the hand starts...
export async function startEscrow(tx: Tx, userId: string, game: string, bet: number) {
  const { player, casino, city } = await openTable(tx, userId, game, bet);
  await takeBet(tx, player.id, bet, casino.ownerId ? casino.id : null);
  return { player, city };
}

// ...and paid out when it ends. The casino is the one in the city where the hand began.
export async function finishEscrow(
  tx: Tx,
  playerId: string,
  game: string,
  city: string,
  bet: number,
  multiplier: number,
  outcome: Record<string, unknown>,
  fixedPayout?: number
) {
  await tx.casino.createMany({ data: [{ city, game, maxBet: HOUSE_MAX_BET }], skipDuplicates: true });
  const casino = await tx.casino.findUnique({ where: { city_game: { city, game } } });
  if (!casino) throw new Error("CASINO_NOT_FOUND");

  // If the owner is the player themselves (bought it mid-hand) treat it as a house game.
  const house = casino.ownerId === playerId ? { id: casino.id, ownerId: null } : casino;
  return settle(tx, { id: playerId }, house, game, bet, multiplier, outcome, true, city, fixedPayout);
}
