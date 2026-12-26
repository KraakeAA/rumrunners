import { NextResponse } from "next/server";
import { sharesConnection, SAME_CONNECTION_MESSAGE } from "@/lib/sameconn";
import { userTag } from "@/lib/mailtext";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { denyIfUnverified } from "@/lib/verified";
import { splitTransfer, TRANSFER_FEE } from "@/lib/fees";
import { carModel, MAX_HELD_CARS } from "@/lib/era";
import { cargoOf, cargoTotal } from "@/lib/booze";

import { casinoDef, MIN_OWNER_MAX_BET, OPENING_WINDOW_MS } from "@/lib/venues";
import { FREE_RESET } from "@/lib/freechips";
import {
  MAX_AMOUNT,
  MAX_CASH_AMOUNT,
  MAX_ITEMS_PER_SIDE,
  MAX_OPEN_ESCROWS,
  cancelEscrow,
  escrowDeadline,
  expireEscrowsFor
} from "@/lib/escrow";
import type { Prisma } from "@prisma/client";

// Crates of booze in a car's boot. The equipped car's load is on the player; a car put away keeps its own.
function crateCount(car: { id: string; cargo: unknown }, player: { equippedCarId: string | null; cargo: unknown }): number {
  if (player.equippedCarId === car.id) return cargoTotal(cargoOf(player.cargo));
  const stash = car.cargo && typeof car.cargo === "object" ? (car.cargo as Record<string, unknown>).cargo : null;
  return cargoTotal(cargoOf(stash));
}

class Refuse extends Error {}
type Tx = Prisma.TransactionClient;


// A casino going into an escrow trade shuts at once. Anyone halfway through a hand there gets their whole stake back.
async function refundOpenHands(tx: Tx, city: string, game: string) {
  const rows: { id: string; playerId: string; stake: number }[] = [];
  if (game === "Blackjack") {
    const hands = await tx.blackjackHand.findMany({ where: { city } });
    for (const h of hands) {
      const st = h.state as { hands?: { bet: number }[]; insurance?: number } | null;
      const stake = st && Array.isArray(st.hands)
        ? st.hands.reduce((n, x) => n + x.bet, 0) + (st.insurance ?? 0)
        : h.bet;
      rows.push({ id: h.id, playerId: h.playerId, stake });
    }
    for (const r of rows) {
      const gone = await tx.blackjackHand.deleteMany({ where: { id: r.id } });
      if (gone.count === 1) await refundOne(tx, r.playerId, r.stake, city, game);
    }
  } else if (game === "Poker") {
    const hands = await tx.pokerHand.findMany({ where: { city } });
    for (const h of hands) rows.push({ id: h.id, playerId: h.playerId, stake: h.bet });
    for (const r of rows) {
      const gone = await tx.pokerHand.deleteMany({ where: { id: r.id } });
      if (gone.count === 1) await refundOne(tx, r.playerId, r.stake, city, game);
    }
  }
}

async function refundOne(tx: Tx, playerId: string, stake: number, city: string, game: string) {
  await tx.player.update({ where: { id: playerId }, data: { money: { increment: stake } } });
  await tx.message.create({
    data: {
      toId: playerId,
      fromName: "The Casino",
      subject: "Your hand was refunded",
      body: `The ${game} casino in ${city} was put up for sale, so it closed. Your unfinished hand has been cancelled and your bet of £${Math.round(stake).toLocaleString("en-GB")} is back in your pocket.`
    }
  });
}

const kindLabel = (kind: string) =>
  kind === "cash" ? "Cash" : kind === "gold" ? "Gold" : kind === "casino" ? "Casino" : kind === "statement" ? "Statement" : "Car";

// ---------- reading ----------

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const who = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!who) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    await expireEscrowsFor(prisma, who.id);
    const me = await prisma.player.findUnique({ where: { userId } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const [escrows, carRows, committed, casinoRows, statementRows] = await Promise.all([
      prisma.escrow.findMany({
        where: { status: { in: ["invited", "active"] }, OR: [{ aId: me.id }, { bId: me.id }] },
        include: { items: { orderBy: { createdAt: "asc" } } },
        orderBy: { updatedAt: "desc" }
      }),
      prisma.car.findMany({ where: { ownerId: me.id, escrowId: null, garaged: false }, orderBy: { createdAt: "asc" } }),
      prisma.ocSlot.findMany({ where: { playerId: me.id, carId: { not: null } }, select: { carId: true } }),
      prisma.casino.findMany({ where: { ownerId: me.id, escrowId: null, game: { not: "War" } }, orderBy: { city: "asc" } }),
      prisma.statement.findMany({ where: { ownerId: me.id, escrowId: null }, orderBy: { createdAt: "asc" } })
    ]);
    const busyCars = new Set(committed.map((c) => c.carId as string));

    return NextResponse.json({
      meName: me.username,
      money: me.money,
      gold: me.gold,
      feePercent: Math.round(TRANSFER_FEE * 100),
      maxItems: MAX_ITEMS_PER_SIDE,
      cars: carRows
        .filter((c) => !busyCars.has(c.id) && !(c.shipArrivesAt && c.shipArrivesAt.getTime() > Date.now()) && crateCount(c, me) === 0)
        .flatMap((c) => {
          const m = carModel(c.model);
          // The birthday car is a present and can't be traded, so it isn't offered here.
          return m && !m.birthday && !m.bound ? [{ id: c.id, name: m.name, plate: c.plate, city: c.city }] : [];
        }),
      casinos: casinoRows.map((c) => ({ id: c.id, name: `${casinoDef(c.game).label} in ${c.city}` })),
      statements: statementRows.map((x) => ({ id: x.id, name: `Witness statement (${x.opened ? "opened" : "closed"}): ${x.victimName}, ${x.city}` })),
      escrows: escrows.map((e) => {
        const mineIsA = e.aId === me.id;
        return {
          id: e.id,
          status: e.status,
          fromMe: mineIsA, // I sent the invitation
          expiresAt: e.expiresAt ? e.expiresAt.toISOString() : null,
          other: mineIsA ? e.bName : e.aName,
          myLocked: mineIsA ? e.aLocked : e.bLocked,
          theirLocked: mineIsA ? e.bLocked : e.aLocked,
          myAgreed: mineIsA ? e.aAgreed : e.bAgreed,
          theirAgreed: mineIsA ? e.bAgreed : e.aAgreed,
          items: e.items.map((i) => ({
            id: i.id,
            mine: i.ownerId === me.id,
            kind: i.kind,
            amount: i.amount,
            carName: i.carName
          }))
        };
      })
    });
  } catch (error) {
    console.error("Escrow load failed:", error);
    return NextResponse.json({ error: "The Escrow office could not be reached." }, { status: 500 });
  }
}

// ---------- finishing a trade ----------

async function complete(tx: Tx, escrowId: string) {
  const e = await tx.escrow.findUnique({ where: { id: escrowId }, include: { items: true } });
  if (!e) throw new Refuse("That escrow has gone.");
    const a = await tx.player.findUnique({ where: { id: e.aId } });
  const b = await tx.player.findUnique({ where: { id: e.bId } });
  if (!a || !b) throw new Refuse("One of you can no longer be found.");
  if (a.health <= 0 || b.health <= 0) throw new Refuse("Both of you need to be alive to finish the trade.");

  // Each player must have room for the cars coming in (cars in a garage don't count).
  const carsFromA = e.items.filter((i) => i.kind === "car" && i.ownerId === a.id).length;
  const carsFromB = e.items.filter((i) => i.kind === "car" && i.ownerId === b.id).length;
  const [ownedA, ownedB] = await Promise.all([
    tx.car.count({ where: { ownerId: a.id, garaged: false } }),
    tx.car.count({ where: { ownerId: b.id, garaged: false } })
  ]);
  if (ownedA - carsFromA + carsFromB > MAX_HELD_CARS) throw new Refuse(`${a.username} has too many cars to take those.`);
  if (ownedB - carsFromB + carsFromA > MAX_HELD_CARS) throw new Refuse(`${b.username} has too many cars to take those.`);

  for (const item of e.items) {
    const to = item.ownerId === a.id ? b : a;
    const from = item.ownerId === a.id ? a : b;

    if (item.kind === "cash") {
      const { received, fee } = splitTransfer(item.amount);
      await tx.player.update({ where: { id: to.id }, data: { money: { increment: received } } });
      await tx.transfer.create({
        data: {
          fromId: from.id,
          fromName: from.username,
          toId: to.id,
          toName: to.username,
          amount: item.amount,
          fee,
          received,
          reference: "Escrow trade",
          kind: "escrow"
        }
      });
    } else if (item.kind === "gold") {
      await tx.player.update({ where: { id: to.id }, data: { gold: { increment: item.amount } } });
    } else if (item.kind === "car" && item.carId) {
      await tx.car.update({ where: { id: item.carId }, data: { ownerId: to.id, escrowId: null } });
    } else if (item.kind === "statement" && item.statementId) {
      // It arrives as it was sold: closed stays closed, opened stays opened.
      await tx.statement.update({ where: { id: item.statementId }, data: { ownerId: to.id, escrowId: null } });
    } else if (item.kind === "casino" && item.casinoId) {
      // The chips inside go back to the seller as cash. The buyer starts with an
      // empty casino and a five minute window to stock it.
      const held = await tx.casino.findUnique({ where: { id: item.casinoId }, select: { chips: true, freePool: true } });
      if (held && held.chips + held.freePool > 0) {
        await tx.player.update({ where: { id: from.id }, data: { money: { increment: held.chips + held.freePool } } });
      }
      await tx.casino.update({
        where: { id: item.casinoId },
        data: {
          ownerId: to.id,
          escrowId: null,
          ownedSince: new Date(),
          chips: 0,
          maxBet: MIN_OWNER_MAX_BET,
          openAt: new Date(Date.now() + OPENING_WINDOW_MS),
          profit: 0,
          plays: 0,
          wagered: 0,
          ...FREE_RESET
        }
      });
    }
  }
  await tx.escrowItem.deleteMany({ where: { escrowId } });
  await tx.escrow.update({
    where: { id: escrowId },
    data: { status: "completed", completedAt: new Date() }
  });
}
// ---------- actions ----------

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const id = String(body.id ?? "");

    // Starting or joining a trade and putting things in it needs a verified e-mail. Declining or cancelling is always allowed.
    if (["invite", "accept", "add", "lock", "agree"].includes(action)) {
      const unverified = await denyIfUnverified(userId);
      if (unverified) return unverified;
    }

    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");

      // ---- Invite someone ----
      if (action === "invite") {
        const name = String(body.username ?? "").trim();
        if (!name) throw new Refuse("Enter who you want to trade with.");
        const other = await tx.player.findFirst({ where: { username: { equals: name, mode: "insensitive" } } });
        if (!other) throw new Refuse("Nobody by that name.");
        if (other.id === me.id) throw new Refuse("You can't trade with yourself.");
        if (other.health <= 0) throw new Refuse("That player is dead.");
        if (await sharesConnection(userId, other.userId)) throw new Refuse(SAME_CONNECTION_MESSAGE);

        const already = await tx.escrow.findFirst({
          where: {
            status: { in: ["invited", "active"] },
            expiresAt: { gt: new Date() },
            OR: [
              { aId: me.id, bId: other.id },
              { aId: other.id, bId: me.id }
            ]
          }
        });
        if (already) throw new Refuse("You already have an escrow open with that player.");

        const open = await tx.escrow.count({
          where: { status: { in: ["invited", "active"] }, expiresAt: { gt: new Date() }, OR: [{ aId: me.id }, { bId: me.id }] }
        });
        if (open >= MAX_OPEN_ESCROWS) throw new Refuse(`You can only have ${MAX_OPEN_ESCROWS} escrows open at once.`);

        await tx.escrow.create({
          data: { aId: me.id, aName: me.username, bId: other.id, bName: other.username, expiresAt: escrowDeadline() }
        });
        await tx.message.create({
          data: {
            toId: other.id,
            fromName: "Escrow Agent",
            subject: `Escrow invitation from ${userTag(me.username)}`,
            body: `${userTag(me.username)} has asked to trade with you through the Escrow office. Open Escrow from the menu to accept or decline.`
          }
        });
        return `Invitation sent to ${other.username}. They need to accept before you can trade.`;
      }

      // Everything below works on one escrow. Lock its row so two quick taps can't clash.
      if (!id) throw new Refuse("Choose an escrow.");
      await tx.$queryRaw`SELECT id FROM "Escrow" WHERE id = ${id} FOR UPDATE`;
      const e = await tx.escrow.findUnique({ where: { id } });
      if (!e || (e.aId !== me.id && e.bId !== me.id)) throw new Refuse("That escrow isn't yours.");
      if (e.status !== "invited" && e.status !== "active") throw new Refuse("That escrow has finished.");

      // Out of time: call it off and hand everything back.
      if (e.expiresAt && e.expiresAt.getTime() <= Date.now()) {
        await cancelEscrow(tx, id);
        return "That escrow ran out of time and was cancelled. Everything has gone back to its owner.";
              }

      const mineIsA = e.aId === me.id;
      const otherName = mineIsA ? e.bName : e.aName;

      if (action === "accept") {
        if (e.status !== "invited" || mineIsA) throw new Refuse("There's no invitation to accept.");
        await tx.escrow.update({ where: { id }, data: { status: "active", expiresAt: escrowDeadline() } });
        return `You accepted. Add what you want to trade with ${otherName}.`;
      }

      if (action === "decline") {
        if (e.status !== "invited" || mineIsA) throw new Refuse("There's no invitation to decline.");
        await tx.escrow.update({ where: { id }, data: { status: "cancelled" } });
        return "Invitation declined.";
      }

      if (action === "cancel") {
        await cancelEscrow(tx, id);
        return "Escrow cancelled. Everything has gone back to its owner.";
      }
      // The rest only make sense once both are in.
      if (e.status !== "active") throw new Refuse("Wait for the invitation to be accepted.");

      if (action === "add") {
        if (mineIsA ? e.aLocked : e.bLocked) throw new Refuse("You've accepted, so your offer is locked in. Cancel the escrow to start again.");
        const kind = String(body.kind ?? "");
        const mine = await tx.escrowItem.count({ where: { escrowId: id, ownerId: me.id } });

        if (kind === "cash" || kind === "gold") {
          const amount = Math.floor(Number(body.amount));
          if (!Number.isSafeInteger(amount) || amount < 1 || amount > (kind === "cash" ? MAX_CASH_AMOUNT : MAX_AMOUNT)) {
            throw new Refuse("Enter a whole amount.");
          }
          const taken =
            kind === "cash"
              ? await tx.player.updateMany({
                  where: { id: me.id, money: { gte: amount } },
                  data: { money: { decrement: amount } }
                })
              : await tx.player.updateMany({
                  where: { id: me.id, gold: { gte: amount } },
                                  data: { gold: { decrement: amount } }
                });
          if (taken.count !== 1) throw new Refuse(kind === "cash" ? "You do not have that much cash on hand." : "You do not have that much gold.");

          const line = await tx.escrowItem.findFirst({ where: { escrowId: id, ownerId: me.id, kind } });
          if (line) {
            await tx.escrowItem.update({ where: { id: line.id }, data: { amount: { increment: amount } } });
          } else {
            if (mine >= MAX_ITEMS_PER_SIDE) throw new Refuse(`You can offer at most ${MAX_ITEMS_PER_SIDE} things.`);
            await tx.escrowItem.create({ data: { escrowId: id, ownerId: me.id, kind, amount } });
          }
        } else if (kind === "car") {
          if (mine >= MAX_ITEMS_PER_SIDE) throw new Refuse(`You can offer at most ${MAX_ITEMS_PER_SIDE} things.`);
          const carId = String(body.carId ?? "");
          const car = await tx.car.findFirst({ where: { id: carId, ownerId: me.id, escrowId: null } });
          const model = car ? carModel(car.model) : undefined;
          if (!car || !model) throw new Refuse("Choose one of your cars.");
          if (model.birthday) throw new Refuse("The birthday car is a present. It can't be traded.");
          if (model.bound) throw new Refuse("A Racket Pass car belongs to your account. It can't be traded.");
          if (car.shipArrivesAt && car.shipArrivesAt.getTime() > Date.now()) {
            throw new Refuse("That car is still on a train. Wait for it to arrive.");
          }
          const inOc = await tx.ocSlot.count({ where: { carId: car.id } });
          if (inOc > 0) throw new Refuse("That car is committed to an organised crime.");
          if (car.garaged) throw new Refuse("That car is in your garage. Take it out first.");
          if (crateCount(car, me) > 0) throw new Refuse("That car has booze in its boot. Sell the crates first.");

          const held = await tx.car.updateMany({ where: { id: car.id, escrowId: null }, data: { escrowId: id } });
          if (held.count !== 1) throw new Refuse("That car is already in a trade.");
          await tx.escrowItem.create({
            data: {
              escrowId: id,
              ownerId: me.id,
              kind: "car",
              carId: car.id,
              carName: car.plate ? `${model.name} (${car.plate})` : model.name
            }
          });
        } else if (kind === "casino") {
          if (mine >= MAX_ITEMS_PER_SIDE) throw new Refuse(`You can offer at most ${MAX_ITEMS_PER_SIDE} things.`);
          const casinoId = String(body.casinoId ?? "");
          const casino = await tx.casino.findFirst({ where: { id: casinoId, ownerId: me.id, escrowId: null, game: { not: "War" } } });
          if (!casino) throw new Refuse("Choose a casino you own.");

          const held = await tx.casino.updateMany({ where: { id: casino.id, ownerId: me.id, escrowId: null }, data: { escrowId: id } });
          if (held.count !== 1) throw new Refuse("That casino is already in a trade.");
          await refundOpenHands(tx, casino.city, casino.game);
          await tx.escrowItem.create({
            data: {
              escrowId: id,
              ownerId: me.id,
              kind: "casino",
              casinoId: casino.id,
              carName: `${casinoDef(casino.game).label} in ${casino.city}`
            }
          });
        } else if (kind === "statement") {
          if (mine >= MAX_ITEMS_PER_SIDE) throw new Refuse(`You can offer at most ${MAX_ITEMS_PER_SIDE} things.`);
          const statementId = String(body.statementId ?? "");
          const st = await tx.statement.findFirst({ where: { id: statementId, ownerId: me.id, escrowId: null } });
          if (!st) throw new Refuse("Choose one of your witness statements.");
          const held = await tx.statement.updateMany({ where: { id: st.id, ownerId: me.id, escrowId: null }, data: { escrowId: id } });
          if (held.count !== 1) throw new Refuse("That statement is already in a trade.");
          // The other player sees whether it is opened or closed, never who the killer is.
          await tx.escrowItem.create({
            data: {
              escrowId: id,
              ownerId: me.id,
              kind: "statement",
              statementId: st.id,
              carName: `Witness statement (${st.opened ? "opened" : "closed"}): ${st.victimName}, ${st.city}`
            }
          });
        } else {
          throw new Refuse("You can only trade cash, gold, cars, casinos and witness statements.");
        }

        return `${kindLabel(kind)} added.`;
      }

      if (action === "lock") {
        await tx.escrow.update({
          where: { id },
          data: mineIsA ? { aLocked: true } : { bLocked: true }
        });
        return "Accepted. Your offer is now locked in. When both of you have accepted, you each go on to agree.";
      }

      if (action === "agree") {
        if (!e.aLocked || !e.bLocked) throw new Refuse("Both of you must accept the offers first.");
        const aAgreed = mineIsA ? true : e.aAgreed;
        const bAgreed = mineIsA ? e.bAgreed : true;
        await tx.escrow.update({ where: { id }, data: { aAgreed, bAgreed } });

        if (aAgreed && bAgreed) {
          await complete(tx, id);
          return "Trade complete. The agent has handed everything over.";
        }
        return `You agreed. Waiting for ${otherName}.`;
      }

      throw new Refuse("Unknown action.");
    });

    return NextResponse.json({ ok: true, message });
  } catch (error) {
    if (error instanceof Refuse) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Escrow action failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
