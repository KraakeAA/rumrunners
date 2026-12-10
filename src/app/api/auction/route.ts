import { NextResponse } from "next/server";
import type { AuctionLot, Car, Prisma } from "@prisma/client";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { denyIfUnverified } from "@/lib/verified";
import { splitTransfer, TRANSFER_FEE } from "@/lib/fees";
import { isAdminUser } from "@/lib/admin-bypass";
import { TESTER_GEAR } from "@/lib/testing";
import { levelOf } from "@/lib/training";
import { cleanEquipped, findByType } from "@/lib/store";
import { AMBER_HEAT, carModel, currentHeat, heatZone, MAX_HELD_CARS } from "@/lib/era";
import { carInJob } from "@/lib/cars-server";
import { cargoOf, cargoTotal } from "@/lib/booze";

// The live auction. One lot is on the block at a time. Everything here runs when somebody asks: each
// request first moves the auction on (finishes a lot whose time is up, brings up the next one), so
// there is no separate timer to keep running.

class Refuse extends Error {}
type Tx = Prisma.TransactionClient;
type Lot = AuctionLot;

const MAX_QUEUED = 5; // lots one player can have waiting or on the block
const MAX_PRICE = 1_000_000_000;
const MARK = "auction:";
const INTRO_MS = 9_000; // the result of the last lot is announced, then the next one is introduced
const LOT_MS = 60_000; // bidding on a fresh lot
const EXTEND_MS = 20_000; // a bid in the last 20 seconds puts the clock back to 20
const RAISE = 0.05; // each bid has to beat the last by at least 5%
const QUEUE_SHOWN = 12;
const RECENT_SHOWN = 6;

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;
const taxWord = () => `${Math.round(TRANSFER_FEE * 100)}%`;
const minBidOf = (lot: { bid: number; startPrice: number }) =>
  lot.bid > 0 ? Math.max(lot.bid + 1, Math.ceil(lot.bid * (1 + RAISE))) : lot.startPrice;

// Only guns and protection are sold, as in the Items tab.
const tradeable = (typeKey: string) => {
  const item = findByType(typeKey);
  return item && (item.kind === "gun" || item.kind === "protection") ? item : undefined;
};

const describe = (typeKey: string) => {
  const item = findByType(typeKey);
  if (!item) return { name: typeKey, itemKind: "gun", stat: "", strength: 0 };
  return {
    name: item.name,
    itemKind: item.kind,
    stat: item.kind === "gun" ? `Attack ${item.value}` : `Protection ${item.value}`,
    strength: item.kind === "gun" ? (item.strength ?? 0) : 0
  };
};

type CarRow = {
  id: string;
  model: string;
  plate: string;
  city: string;
  damage: number;
  heat: number;
  heatAt: Date;
  garaged: boolean;
  favourite: boolean;
  shipArrivesAt: Date | null;
  cargo: unknown;
};

const boot = (raw: unknown) => {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return cargoTotal(cargoOf(o.cargo));
};

// Why a car can't be put up right now, or "" if it can.
async function blockOf(tx: Pick<typeof prisma, "ocSlot">, car: CarRow, equippedCarId: string | null): Promise<string> {
  if (car.favourite) return "Starred. Take the star off first.";
  if (equippedCarId === car.id) return "Equipped. Put it away first.";
  if (car.shipArrivesAt && car.shipArrivesAt.getTime() > Date.now()) return "On a freight train.";
  if (await carInJob(tx, car.id)) return "Lined up for an organised crime.";
  if (boot(car.cargo) > 0) return "Has booze in the boot.";
  // Only clean cars go on the block.
  if (heatZone(car.garaged ? 0 : currentHeat(car.heat, car.heatAt)) !== "green") return "Too hot. Only green cars can be sold: fit a new plate first.";
  return "";
}

// ---------------------------------------------------------------------------------------------
// Moving the auction on
// ---------------------------------------------------------------------------------------------

async function notify(tx: Tx, toId: string, subject: string, body: string) {
  await tx.message.create({ data: { toId, fromName: "Auction House", subject, body } });
}

// What a lot is called in messages.
async function labelOf(tx: Tx, lot: Lot): Promise<string> {
  if (lot.kind === "car") {
    const car = lot.carId ? await tx.car.findUnique({ where: { id: lot.carId } }) : null;
    const model = car ? carModel(car.model) : undefined;
    return car && model ? `${model.name} [${car.plate}]` : "car";
  }
  return describe(lot.itemType ?? "").name;
}

// Gives a lot back to its seller. Returns false if it can't be (an item whose seller has bought
// another of the same kind since).
async function giveBack(tx: Tx, lot: Lot): Promise<boolean> {
  if (lot.kind === "car") {
    if (!lot.carId) return false;
    const back = await tx.car.updateMany({
      where: { id: lot.carId, ownerId: lot.sellerId, escrowId: MARK + lot.id },
      // It went up green and its heat stood still while it was held, so it comes back green.
      data: { escrowId: null, heat: 0, heatAt: new Date(), sweptAt: new Date() }
    });
    return back.count === 1;
  }
  const type = lot.itemType ?? "";
  const held = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: lot.sellerId, itemType: type } } });
  if (held && held.quantity > 0) return false;
  await tx.inventoryItem.upsert({
    where: { playerId_itemType: { playerId: lot.sellerId, itemType: type } },
    create: { playerId: lot.sellerId, itemType: type, quantity: 1, condition: lot.condition },
    update: { quantity: 1, condition: lot.condition }
  });
  return true;
}

// The time is up on a lot: sell it to the top bidder, or give everything back.
async function finish(tx: Tx, lot: Lot) {
  const claimed = await tx.auctionLot.updateMany({
    where: { id: lot.id, status: "live" },
    data: { status: lot.bid > 0 && lot.bidderId ? "sold" : "unsold", finishedAt: new Date() }
  });
  if (claimed.count !== 1) return;

  const label = await labelOf(tx, lot);
  const seller = await tx.player.findUnique({ where: { id: lot.sellerId }, select: { health: true } });
  const sellerAlive = !!seller && seller.health > 0;

  // Is the thing still there to be handed over?
  let valid = false;
  if (lot.kind === "car") {
    const car = lot.carId ? await tx.car.findUnique({ where: { id: lot.carId } }) : null;
    valid = !!car && !!carModel(car.model) && car.ownerId === lot.sellerId && car.escrowId === MARK + lot.id;
  } else {
    valid = !!tradeable(lot.itemType ?? "");
  }

  const winnerId = lot.bid > 0 ? lot.bidderId : null;
  let winnerOk = false;
  if (winnerId) {
    const w = await tx.player.findUnique({ where: { id: winnerId }, select: { health: true } });
    winnerOk = !!w && w.health > 0;
    if (winnerOk && lot.kind === "item") {
      const has = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: winnerId, itemType: lot.itemType ?? "" } } });
      if (has && has.quantity > 0) winnerOk = false;
    }
  }

  // ---- Sold ----
  if (winnerId && valid && sellerAlive && winnerOk) {
    if (lot.kind === "car") {
      const moved = await tx.car.updateMany({
        where: { id: lot.carId ?? "", ownerId: lot.sellerId, escrowId: MARK + lot.id },
        // The seller's plate is known to the police by now: the car arrives amber and needs a new plate.
        data: { ownerId: winnerId, escrowId: null, garaged: false, favourite: false, heat: AMBER_HEAT, heatAt: new Date(), sweptAt: new Date() }
      });
      if (moved.count !== 1) throw new Refuse("The car could not be handed over.");
    } else {
      const type = lot.itemType ?? "";
      await tx.inventoryItem.upsert({
        where: { playerId_itemType: { playerId: winnerId, itemType: type } },
        create: { playerId: winnerId, itemType: type, quantity: 1, condition: lot.condition },
        update: { quantity: 1, condition: lot.condition }
      });
      await tx.inventoryItem.deleteMany({ where: { playerId: lot.sellerId, itemType: type, quantity: 0 } });
    }

    const { received, fee } = splitTransfer(lot.bid);
    await tx.player.update({ where: { id: lot.sellerId }, data: { money: { increment: received } } });
    await tx.transfer.create({
      data: {
        fromId: winnerId,
        fromName: lot.bidderName ?? "",
        toId: lot.sellerId,
        toName: lot.sellerName,
        amount: lot.bid,
        fee,
        received,
        reference: label,
        kind: "marketplace"
      }
    });
    await notify(
      tx,
      lot.sellerId,
      "Your lot has sold",
      `Your ${label} was knocked down to ${lot.bidderName} for ${gbp(lot.bid)}. After the ${taxWord()} tax you received ${gbp(received)}.`
    );
    await notify(
      tx,
      winnerId,
      "You won the auction",
      lot.kind === "car"
        ? `The ${label} is yours for ${gbp(lot.bid)}. It arrives amber: fit a new plate to take it back to green.`
        : `The ${label} is yours for ${gbp(lot.bid)}. Put it on in the Character panel.`
    );
    return;
  }

  // ---- Not sold: any bidder gets their cash back and the seller gets the lot back ----
  if (winnerId) {
    await tx.player.update({ where: { id: winnerId }, data: { money: { increment: lot.bid } } });
    await notify(tx, winnerId, "Your bid was returned", `The ${label} could not be handed over, so your ${gbp(lot.bid)} has been returned.`);
  }
  const returned = valid ? await giveBack(tx, lot) : false;
  if (sellerAlive) {
    await notify(
      tx,
      lot.sellerId,
      winnerId ? "Your lot was withdrawn" : "Your lot did not sell",
      returned
        ? `Your ${label} ${winnerId ? "could not be sold" : "got no bids"} and is back with you.`
        : `Your ${label} ${winnerId ? "could not be sold" : "got no bids"}, and it could not be returned to you.`
    );
  }
}

async function settle(id: string) {
  try {
    await prisma.$transaction(async (tx) => {
      const lot = await tx.auctionLot.findUnique({ where: { id } });
      if (!lot || lot.status !== "live" || !lot.endsAt || lot.endsAt.getTime() > Date.now()) return;
      await finish(tx, lot);
    });
  } catch (error) {
    console.error("Auction settle failed:", error);
  }
}

// Finishes the lot on the block if its time is up, and brings up the next one in the queue.
async function tick() {
  for (let i = 0; i < 4; i++) {
    const now = Date.now();
    const live = await prisma.auctionLot.findFirst({ where: { status: "live" }, orderBy: { startsAt: "asc" } });
    if (live) {
      if (live.endsAt && live.endsAt.getTime() <= now) {
        await settle(live.id);
        continue;
      }
      return;
    }
    const next = await prisma.auctionLot.findFirst({ where: { status: "queued" }, orderBy: { createdAt: "asc" } });
    if (!next) return;
    const startsAt = new Date(now + INTRO_MS);
    await prisma.auctionLot.updateMany({
      where: { id: next.id, status: "queued" },
      data: { status: "live", startsAt, endsAt: new Date(startsAt.getTime() + LOT_MS) }
    });
    return;
  }
}

// ---------------------------------------------------------------------------------------------
// What the page shows
// ---------------------------------------------------------------------------------------------

function viewOf(lot: Lot, car: Car | undefined, meId: string, now: number) {
  const common = {
    id: lot.id,
    kind: lot.kind,
    seller: lot.sellerName,
    mine: lot.sellerId === meId,
    startPrice: lot.startPrice,
    bid: lot.bid,
    bids: lot.bids,
    bidder: lot.bidderName,
    iAmTop: lot.bidderId === meId,
    minBid: minBidOf(lot),
    startsAt: lot.startsAt ? lot.startsAt.getTime() : null,
    endsAt: lot.endsAt ? lot.endsAt.getTime() : null
  };
  if (lot.kind === "car") {
    const m = car ? carModel(car.model) : undefined;
    if (!car || !m) return null;
    const heat = car.garaged || car.escrowId ? 0 : currentHeat(car.heat, car.heatAt, now); // held cars stay green
    return {
      ...common,
      name: m.name,
      key: m.key,
      year: m.year,
      speed: m.speed,
      boot: m.boot,
      plate: car.plate,
      damage: car.damage,
      city: car.city,
      zone: heatZone(heat)
    };
  }
  const type = lot.itemType ?? "";
  return { ...common, type, condition: lot.condition, ...describe(type) };
}

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    await tick();

    const me = await prisma.player.findUnique({
      where: { userId },
      select: { id: true, money: true, equipped: true, equippedCarId: true }
    });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    const now = Date.now();

    const live = await prisma.auctionLot.findFirst({ where: { status: "live" }, orderBy: { startsAt: "asc" } });
    const queued = await prisma.auctionLot.findMany({ where: { status: "queued" }, orderBy: { createdAt: "asc" }, take: QUEUE_SHOWN });
    const queueTotal = await prisma.auctionLot.count({ where: { status: "queued" } });
    const recent = await prisma.auctionLot.findMany({
      where: { status: { in: ["sold", "unsold"] } },
      orderBy: { finishedAt: "desc" },
      take: RECENT_SHOWN
    });

    const shown = [...(live ? [live] : []), ...queued, ...recent];
    const carIds = shown.flatMap((l) => (l.carId ? [l.carId] : []));
    const cars = carIds.length > 0 ? await prisma.car.findMany({ where: { id: { in: carIds } } }) : [];
    const carOf = (l: Lot) => cars.find((c) => c.id === l.carId);

    const liveView = live ? viewOf(live, carOf(live), me.id, now) : null;
    // Lots are numbered in the order they were put up (taken-down ones don't count).
    const liveNumber = live ? await prisma.auctionLot.count({ where: { status: { not: "removed" }, createdAt: { lte: live.createdAt } } }) : 0;
    const current = liveView ? { ...liveView, number: liveNumber } : null;
    const queue = queued.flatMap((l) => {
      const v = viewOf(l, carOf(l), me.id, now);
      return v ? [v] : [];
    });
    const results = recent.map((l) => {
      const v = viewOf(l, carOf(l), me.id, now);
      return {
        id: l.id,
        kind: l.kind,
        name: v ? v.name : l.kind === "car" ? "A car" : describe(l.itemType ?? "").name,
        price: l.status === "sold" ? l.bid : 0,
        winner: l.status === "sold" ? l.bidderName : null,
        seller: l.sellerName,
        at: l.finishedAt ? l.finishedAt.getTime() : now
      };
    });

    // What this player could put up: cars on the street that are free to go, and guns and protection they aren't using.
    const mine = await prisma.car.findMany({ where: { ownerId: me.id, escrowId: null, garaged: false }, orderBy: { createdAt: "asc" } });
    const sellableCars: Array<{ id: string; key: string; name: string; plate: string; damage: number; city: string }> = [];
    for (const c of mine) {
      const m = carModel(c.model);
      if (!m) continue;
      if (await blockOf(prisma, c, me.equippedCarId)) continue;
      sellableCars.push({ id: c.id, key: m.key, name: m.name, plate: c.plate, damage: c.damage, city: c.city });
    }
    const worn = new Set(Object.values(cleanEquipped(me.equipped)));
    const owned = await prisma.inventoryItem.findMany({ where: { playerId: me.id, quantity: { gt: 0 } } });
    const sellableItems = owned
      .filter((o) => tradeable(o.itemType) && !worn.has(o.itemType))
      .map((o) => ({ type: o.itemType, ...describe(o.itemType), condition: o.condition }));

    return NextResponse.json({
      money: me.money,
      now,
      feePercent: Math.round(TRANSFER_FEE * 100),
      maxLots: MAX_QUEUED,
      current,
      queue,
      queueTotal,
      recent: results,
      sellableCars,
      sellableItems
    });
  } catch (error) {
    console.error("Live auction failed:", error);
    return NextResponse.json({ error: "The Auction House could not be reached." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    // Selling or bidding needs a verified e-mail. Taking a waiting lot down is always allowed.
    if (action === "list" || action === "bid") {
      const unverified = await denyIfUnverified(userId);
      if (unverified) return unverified;
    }

    await tick();

    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");

      // ---- Put a car or an item in the queue ----
      if (action === "list") {
        const kind = body.kind === "car" ? "car" : "item";
        const price = Math.floor(Number(body.price));
        if (!Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE) {
          throw new Refuse(`Enter an opening price between £1 and £${MAX_PRICE.toLocaleString("en-GB")}.`);
        }
        const open = await tx.auctionLot.count({ where: { sellerId: me.id, status: { in: ["queued", "live"] } } });
        if (open >= MAX_QUEUED) throw new Refuse(`You can have at most ${MAX_QUEUED} lots in the auction at once.`);

        if (kind === "car") {
          const carId = String(body.carId ?? "");
          const car = await tx.car.findFirst({ where: { id: carId, ownerId: me.id, escrowId: null } });
          const model = car ? carModel(car.model) : undefined;
          if (!car || !model) throw new Refuse("That car isn't available to sell.");
          const why = await blockOf(tx, car, me.equippedCarId);
          if (why) throw new Refuse(`You can't sell that car yet. ${why}`);

          const lot = await tx.auctionLot.create({
            data: { kind: "car", sellerId: me.id, sellerName: me.username, carId: car.id, startPrice: price }
          });
          const held = await tx.car.updateMany({
            where: { id: car.id, ownerId: me.id, escrowId: null },
            data: { escrowId: MARK + lot.id, garaged: false }
          });
          if (held.count !== 1) throw new Refuse("That car isn't available to sell.");
          return { message: `Your ${model.name} [${car.plate}] is in the queue, opening at ${gbp(price)}. It is held here until it is sold or comes back to you.` };
        }

        const type = String(body.type ?? "");
        const item = tradeable(type);
        if (!item) throw new Refuse("That can't be sold here.");
        if (Object.values(cleanEquipped(me.equipped)).includes(type)) {
          throw new Refuse("You are using that. Take it off in the Character panel first.");
        }
        const row = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: type } } });
        if (!row || row.quantity < 1) throw new Refuse("You don't have that.");

        const held = await tx.inventoryItem.updateMany({ where: { id: row.id, quantity: { gte: 1 } }, data: { quantity: 0 } });
        if (held.count !== 1) throw new Refuse("You don't have that.");
        await tx.auctionLot.create({
          data: { kind: "item", sellerId: me.id, sellerName: me.username, itemType: type, condition: row.condition, startPrice: price }
        });
        return { message: `Your ${item.name} is in the queue, opening at ${gbp(price)}. It is held here until it is sold or comes back to you.` };
      }

      // ---- Take a waiting lot back out of the queue ----
      if (action === "remove") {
        const id = String(body.id ?? "");
        const lot = await tx.auctionLot.findUnique({ where: { id } });
        if (!lot || lot.sellerId !== me.id) throw new Refuse("That lot isn't yours.");
        if (lot.status === "live") throw new Refuse("It is already on the block. It can't be taken back now.");
        if (lot.status !== "queued") throw new Refuse("That lot has already closed.");

        if (lot.kind === "item") {
          const back = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: lot.itemType ?? "" } } });
          if (back && back.quantity > 0) throw new Refuse("You have bought another one of these since. You can't hold two.");
        }
        const closed = await tx.auctionLot.updateMany({ where: { id, status: "queued" }, data: { status: "removed", finishedAt: new Date() } });
        if (closed.count !== 1) throw new Refuse("It has just gone on the block. It can't be taken back now.");
        if (!(await giveBack(tx, lot))) throw new Refuse("That could not be returned to you.");
        return { message: "Lot removed. It is back with you." };
      }

      // ---- Bid on the lot on the block ----
      if (action === "bid") {
        const id = String(body.id ?? "");
        const amount = Math.floor(Number(body.amount));
        const lot = await tx.auctionLot.findUnique({ where: { id } });
        const now = Date.now();
        if (!lot || lot.status !== "live" || !lot.startsAt || !lot.endsAt) throw new Refuse("That lot has gone.");
        if (now < lot.startsAt.getTime()) throw new Refuse("Bidding has not opened yet.");
        if (now >= lot.endsAt.getTime()) throw new Refuse("Too late. The hammer has fallen.");
        if (lot.sellerId === me.id) throw new Refuse("You can't bid on your own lot.");
        if (!Number.isSafeInteger(amount) || amount > MAX_PRICE) throw new Refuse("Enter a bid.");
        const need = minBidOf(lot);
        if (amount < need) throw new Refuse(`The next bid has to be at least ${gbp(need)}.`);

        const seller = await tx.player.findUnique({ where: { id: lot.sellerId }, select: { health: true } });
        if (!seller || seller.health <= 0) throw new Refuse("That lot has been withdrawn.");

        if (lot.kind === "car") {
          const car = lot.carId ? await tx.car.findUnique({ where: { id: lot.carId } }) : null;
          if (!car || car.ownerId !== lot.sellerId || car.escrowId !== MARK + lot.id) throw new Refuse("That lot has been withdrawn.");
          const held = await tx.car.count({ where: { ownerId: me.id, escrowId: null, garaged: false } });
          if (held >= MAX_HELD_CARS) {
            throw new Refuse(`You can only hold ${MAX_HELD_CARS} cars outside the garage. Sell, melt or garage one first.`);
          }
        } else {
          const type = lot.itemType ?? "";
          const item = tradeable(type);
          if (!item) throw new Refuse("That lot has been withdrawn.");
          const have = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: type } } });
          if (have && have.quantity > 0) throw new Refuse("You already have that.");
          const admin = await isAdminUser(userId, tx);
          if (!admin && !TESTER_GEAR && item.kind === "gun" && levelOf(me.strengthPts) < (item.strength ?? 0)) {
            throw new Refuse(`You need Strength ${item.strength ?? 0} to carry that. Train at the Gymnasium.`);
          }
        }

        // The cash is held while you lead. If you are already the top bidder only the difference is taken.
        const iAmTop = lot.bidderId === me.id;
        const cost = iAmTop ? amount - lot.bid : amount;
        const paid = await tx.player.updateMany({ where: { id: me.id, money: { gte: cost } }, data: { money: { decrement: cost } } });
        if (paid.count !== 1) throw new Refuse("You do not have enough cash on hand.");

        const remaining = lot.endsAt.getTime() - now;
        const endsAt = remaining < EXTEND_MS ? new Date(now + EXTEND_MS) : lot.endsAt;
        const claimed = await tx.auctionLot.updateMany({
          where: { id, status: "live", bid: lot.bid, endsAt: { gt: new Date(now) } },
          data: { bid: amount, bids: { increment: 1 }, bidderId: me.id, bidderName: me.username, endsAt }
        });
        if (claimed.count !== 1) throw new Refuse("Somebody got in just ahead of you. Have another go.");

        // Whoever was leading gets their cash straight back.
        if (lot.bidderId && !iAmTop && lot.bid > 0) {
          await tx.player.update({ where: { id: lot.bidderId }, data: { money: { increment: lot.bid } } });
        }

        const left = await tx.player.findUnique({ where: { id: me.id }, select: { money: true } });
        return { money: left?.money, message: `Your bid of ${gbp(amount)} is in. You are leading.` };
      }

      throw new Refuse("Unknown action.");
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Live auction failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
