import type { Prisma } from "@prisma/client";
import { userTag } from "@/lib/mailtext";
import { amountIn, asCurrency } from "@/lib/fees";
import { credit } from "@/lib/wallet";
import { releaseItem } from "@/lib/tradeitems";
import { FACTORY } from "@/lib/venues";
import { FREE_RESET } from "@/lib/freechips";

type Db = Prisma.TransactionClient;

const ONLINE_MS = 5 * 60 * 1000;

// A dead owner's casinos go back on the market at once. Anything held in escrow is left to the escrow agent.
// The chips are paid to the dead player's cash, the same as dropping the casino by hand.
export async function dropCasinosOf(tx: Db, playerId: string) {
  // Anything the dead player had at the auction is withdrawn first, so a casino on the block is dropped with the rest.
  await withdrawLotsOf(tx, playerId);
  const owned = await tx.casino.findMany({ where: { ownerId: playerId, escrowId: null } });
  let chips = 0;
  for (const c of owned) {
    const released = await tx.casino.updateMany({
      where: { id: c.id, ownerId: playerId },
      data: { ownerId: null, ownedSince: null, openAt: null, chips: 0, maxBet: 500, profit: 0, plays: 0, wagered: 0, ...FREE_RESET }
    });
    if (released.count === 1) chips += c.chips + c.freePool;
  }
  if (chips > 0) await tx.player.update({ where: { id: playerId }, data: { money: { increment: chips } } });
  // A bullet factory goes back on the market too. Its bullets go to the dead player, the same as dropping it by hand.
  const plants = await tx.bulletFactory.findMany({ where: { ownerId: playerId, escrowId: null } });
  for (const f of plants) {
    const dropped = await tx.bulletFactory.updateMany({
      where: { id: f.id, ownerId: playerId },
      data: { ownerId: null, stock: 0, pricePerBullet: FACTORY.defaultPrice, totalProduced: 0, revenue: 0, meltEarned: 0, lastProducedAt: new Date() }
    });
    if (dropped.count === 1 && f.stock > 0) {
      await tx.player.update({ where: { id: playerId }, data: { bullets: { increment: Math.floor(f.stock) } } });
    }
  }
}

// Sent to players who were in the city, and online, when someone was shot dead. Two to four of them,
// picked at random. Each gets a closed witness statement: a tradeable item that names the killer once opened.
export async function sendWitnessStatements(
  tx: Db,
  opts: { city: string; victimId: string; victimName: string; killer: { id: string; username: string } }
) {
  const crowd = await tx.player.findMany({
    where: {
      currentCity: opts.city,
      health: { gt: 0 },
      id: { notIn: [opts.victimId, opts.killer.id] },
      updatedAt: { gte: new Date(Date.now() - ONLINE_MS) }
    },
    select: { id: true }
  });
  if (crowd.length === 0) return;

  const count = 2 + Math.floor(Math.random() * 3); // 2 to 4
  const witnesses = crowd.sort(() => Math.random() - 0.5).slice(0, count);

  for (const w of witnesses) {
    await tx.statement.create({
      data: { ownerId: w.id, killerName: opts.killer.username, victimName: opts.victimName, city: opts.city }
    });
    await tx.message.create({
      data: {
        toId: w.id,
        fromName: "A Witness",
        subject: `You witnessed a shooting in ${opts.city}`,
        body: `You witnessed ${userTag(opts.victimName)} get gunned down in ${opts.city}. See who it was: your witness statement is under Whack, in the Witness Statements tab. You can open it, leave it closed, or trade it through Escrow.`
      }
    });
  }
}

// A seller has died: every lot of theirs at the Auction House ends at once. The top bidder gets their money back,
// the thing held for the lot is released, and a bullet factory on the block is dropped (its bullets go to the
// dead player). A casino is released here and then dropped by dropCasinosOf, chips paid to their cash.
export async function withdrawLotsOf(tx: Db, playerId: string) {
  const lots = await tx.auctionLot.findMany({ where: { sellerId: playerId, status: { in: ["queued", "live"] } } });
  for (const lot of lots) {
    const closed = await tx.auctionLot.updateMany({
      where: { id: lot.id, status: { in: ["queued", "live"] } },
      data: { status: "removed", finishedAt: new Date() }
    });
    if (closed.count !== 1) continue;

    if (lot.bidderId && lot.bid > 0) {
      await credit(tx, lot.bidderId, asCurrency(lot.currency), lot.bid);
      await tx.message.create({
        data: {
          toId: lot.bidderId,
          fromName: "Auction House",
          subject: "Your bid was returned",
          body: `The seller of the lot you were bidding on has died, so the lot was withdrawn. Your ${amountIn(asCurrency(lot.currency), lot.bid)} has been returned.`
        }
      });
    }

    const mark = "auction:" + lot.id;
    if (lot.kind === "car") {
      if (lot.carId) {
        await tx.car.updateMany({
          where: { id: lot.carId, ownerId: playerId, escrowId: mark },
          data: { escrowId: null, heat: 0, heatAt: new Date(), sweptAt: new Date() }
        });
      }
    } else if (lot.itemId) {
      await releaseItem(tx, lot.itemType ?? "", lot.itemId, playerId, mark);
      if (lot.itemType === "factory") {
        const f = await tx.bulletFactory.findUnique({ where: { id: lot.itemId }, select: { stock: true } });
        const dropped = await tx.bulletFactory.updateMany({
          where: { id: lot.itemId, ownerId: playerId },
          data: { ownerId: null, stock: 0, pricePerBullet: FACTORY.defaultPrice, totalProduced: 0, revenue: 0, meltEarned: 0, lastProducedAt: new Date() }
        });
        if (dropped.count === 1 && f && f.stock > 0) {
          await tx.player.update({ where: { id: playerId }, data: { bullets: { increment: Math.floor(f.stock) } } });
        }
      }
    }
  }
}
