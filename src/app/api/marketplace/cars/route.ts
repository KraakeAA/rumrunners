import { NextResponse } from "next/server";
import { sharesWithPlayer, SAME_CONNECTION_MESSAGE } from "@/lib/sameconn";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { denyIfUnverified } from "@/lib/verified";
import { amountIn, asCurrency, listingFeeIn, maxPriceIn, saleSplit, TRANSFER_FEE } from "@/lib/fees";
import { credit, debit } from "@/lib/wallet";
import { AMBER_HEAT, carModel, CARS, currentHeat, heatZone, MAX_HELD_CARS } from "@/lib/era";
import { sellValue } from "@/lib/cars";
import { carInJob } from "@/lib/cars-server";
import { cargoOf, cargoTotal } from "@/lib/booze";

class Refuse extends Error {}

const PER_PAGE = 15;
const MAX_LISTINGS = 10;
// A listed car is held by putting this and the listing's id in its escrowId, so every rule that
// already protects a car in an Escrow trade (no driving, selling, melting, shipping) covers it too.
const MARK = "market:";

type CarRow = {
  id: string;
  model: string;
  plate: string;
  city: string;
  originCity: string;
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

// Why a car can't be listed right now, or "" if it can.
async function blockOf(
  tx: Pick<typeof prisma, "ocSlot">,
  car: CarRow,
  equippedCarId: string | null
): Promise<string> {
  if (car.favourite) return "Starred. Take the star off first.";
  if (equippedCarId === car.id) return "Equipped. Put it away first.";
  if (car.shipArrivesAt && car.shipArrivesAt.getTime() > Date.now()) return "On a freight train.";
  if (await carInJob(tx, car.id)) return "Lined up for an organised crime.";
  if (boot(car.cargo) > 0) return "Has booze in the boot.";
  // Only clean cars go on the market.
  if (heatZone(car.garaged ? 0 : currentHeat(car.heat, car.heatAt)) !== "green")
    return car.city === car.originCity
      ? "This car must have green heat to be listed. It needs shipping first, then a plate change."
      : "This car must have green heat to be listed. It needs a plate change.";
  return "";
}

export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({
      where: { userId },
      select: { id: true, money: true, equippedCarId: true }
    });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const params = new URL(req.url).searchParams;
    const wanted = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
    // The search box: matches the make and model, the year, the plate, the city or the seller.
    const q = (params.get("q") ?? "").trim().slice(0, 30).toLowerCase();
    const sort = params.get("sort");
    let where: { status: string; OR?: Array<Record<string, unknown>> } = { status: "active" };
    if (q) {
      const keys = CARS.filter((c) => `${c.maker} ${c.name} ${c.year}`.toLowerCase().includes(q)).map((c) => c.key);
      const found = await prisma.car.findMany({
        where: {
          escrowId: { startsWith: MARK },
          OR: [{ model: { in: keys } }, { plate: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }]
        },
        select: { id: true }
      });
      where = {
        status: "active",
        OR: [{ carId: { in: found.map((f) => f.id) } }, { sellerName: { contains: q, mode: "insensitive" } }]
      };
    }
    const total = await prisma.carListing.count({ where });
    const pages = Math.max(1, Math.ceil(total / PER_PAGE));
    const page = Math.min(wanted, pages);

    const rows = await prisma.carListing.findMany({
      where,
      orderBy:
        sort === "high"
          ? [{ price: "desc" as const }, { createdAt: "asc" as const }]
          : sort === "new"
            ? [{ createdAt: "desc" as const }]
            : [{ price: "asc" as const }, { createdAt: "asc" as const }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE
    });

    const cars = await prisma.car.findMany({ where: { id: { in: rows.map((r) => r.carId) } } });
    const sellers = await prisma.player.findMany({
      where: { id: { in: rows.map((r) => r.sellerId) } },
      select: { id: true, health: true }
    });
    const alive = new Map(sellers.map((s) => [s.id, s.health > 0]));
    const now = Date.now();

    // A listing whose car has gone (or whose seller has died) is closed so it doesn't hang about.
    const stale: string[] = [];
    const listings = rows.flatMap((l) => {
      const c = cars.find((x) => x.id === l.carId);
      const m = c ? carModel(c.model) : undefined;
      if (!c || !m || c.escrowId !== MARK + l.id || c.ownerId !== l.sellerId || !alive.get(l.sellerId)) {
        stale.push(l.id);
        return [];
      }
      const heat = 0; // a car on the market stays green: its heat is frozen while it is held here
      return [
        {
          id: l.id,
          key: m.key,
          name: m.name,
          maker: m.maker,
          year: m.year,
          tier: m.tier,
          speed: m.speed,
          boot: m.boot,
          plate: c.plate,
          damage: c.damage,
          zone: heatZone(heat),
          city: c.city,
          seller: l.sellerName,
          price: l.price,
          currency: l.currency,
          worth: sellValue(m, c.damage, heat),
          mine: l.sellerId === me.id
        }
      ];
    });
    if (stale.length > 0) {
      await prisma.carListing.updateMany({ where: { id: { in: stale }, status: "active" }, data: { status: "removed" } });
    }

    return NextResponse.json({
      money: me.money,
      feePercent: Math.round(TRANSFER_FEE * 100),
      maxListings: MAX_LISTINGS,
      page,
      pages,
      listings
    });
  } catch (error) {
    console.error("Car market failed:", error);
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
        // Selling or buying needs a verified e-mail. Taking your own listing down is always allowed.
    if (action === "list" || action === "buy") {
      const unverified = await denyIfUnverified(userId);
      if (unverified) return unverified;
    }

    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");

      // ---- List a car: it is held here until it sells or you take it down ----
      if (action === "list") {
        const carId = String(body.carId ?? "");
        const currency = asCurrency(body.currency);
        const price = Math.floor(Number(body.price));
        if (!Number.isSafeInteger(price) || price < 1 || price > maxPriceIn(currency)) {
          throw new Refuse(`Enter a price between ${amountIn(currency, 1)} and ${amountIn(currency, maxPriceIn(currency))}.`);
        }

        const car = await tx.car.findFirst({ where: { id: carId, ownerId: me.id, escrowId: null } });
        const model = car ? carModel(car.model) : undefined;
        if (!car || !model) throw new Refuse("That car isn't available to sell.");
        const why = await blockOf(tx, car, me.equippedCarId);
        if (why) throw new Refuse(`You can't sell that car yet. ${why}`);

        const open = await tx.carListing.count({ where: { sellerId: me.id, status: "active" } });
        if (open >= MAX_LISTINGS) throw new Refuse(`You can have at most ${MAX_LISTINGS} cars for sale at once.`);
        const fee = listingFeeIn(currency, price);
        if (!(await debit(tx, me.id, currency, fee))) throw new Refuse(`You need ${amountIn(currency, fee)} for the listing fee (1%).`);

        const listing = await tx.carListing.create({
          data: { sellerId: me.id, sellerName: me.username, carId: car.id, price, currency }
        });
        const held = await tx.car.updateMany({
          where: { id: car.id, ownerId: me.id, escrowId: null },
          data: { escrowId: MARK + listing.id, garaged: false }
        });
        if (held.count !== 1) throw new Refuse("That car isn't available to sell.");

        const { received } = saleSplit(currency, price);
        return {
          money: currency === "cash" ? me.money - fee : me.money,
          message: `Your ${model.name} [${car.plate}] is for sale at ${amountIn(currency, price)}. The listing fee was ${amountIn(currency, fee)}. If it sells you receive ${amountIn(currency, received)}${currency === "cash" ? ` after the ${Math.round(TRANSFER_FEE * 100)}% tax` : " (gold has no sale tax)"}. It is held here until it sells or you take it down.`
        };
      }

      // ---- Take a listing down: the car comes back to you ----
      if (action === "remove") {
        const id = String(body.id ?? "");
        const listing = await tx.carListing.findUnique({ where: { id } });
        if (!listing || listing.sellerId !== me.id) throw new Refuse("That listing isn't yours.");

        const closed = await tx.carListing.updateMany({ where: { id, status: "active" }, data: { status: "removed" } });
        if (closed.count !== 1) throw new Refuse("That listing has already closed.");

        // It was green when it went up and its heat stood still while it was held, so it comes back green.
        await tx.car.updateMany({
          where: { id: listing.carId, ownerId: me.id, escrowId: MARK + id },
          data: { escrowId: null, heat: 0, heatAt: new Date(), sweptAt: new Date() }
        });
        return { message: "Listing removed. The car is back in your garage." };
      }

      // ---- Buy: cash from you, cash (less tax) to the seller, the car to you ----
      if (action === "buy") {
        const id = String(body.id ?? "");
        const listing = await tx.carListing.findUnique({ where: { id } });
        if (!listing || listing.status !== "active") throw new Refuse("That car is no longer for sale.");
        if (listing.sellerId === me.id) throw new Refuse("You can't buy your own car. Take it down instead.");
        if (await sharesWithPlayer(userId, listing.sellerId)) throw new Refuse(SAME_CONNECTION_MESSAGE);

        const seller = await tx.player.findUnique({ where: { id: listing.sellerId }, select: { health: true } });
        if (!seller || seller.health <= 0) throw new Refuse("That car is no longer for sale.");

        const car = await tx.car.findUnique({ where: { id: listing.carId } });
        const model = car ? carModel(car.model) : undefined;
        if (!car || !model || car.ownerId !== listing.sellerId || car.escrowId !== MARK + id) {
          await tx.carListing.updateMany({ where: { id, status: "active" }, data: { status: "removed" } });
          throw new Refuse("That car is no longer for sale.");
        }

        const held = await tx.car.count({ where: { ownerId: me.id, garaged: false } });
        if (held >= MAX_HELD_CARS) {
          throw new Refuse(`You can only hold ${MAX_HELD_CARS} cars outside the garage. Sell, melt or garage one first.`);
        }

        const claimed = await tx.carListing.updateMany({ where: { id, status: "active" }, data: { status: "sold" } });
        if (claimed.count !== 1) throw new Refuse("Someone else got there first.");

        const price = listing.price;
        const cur = asCurrency(listing.currency);
        if (!(await debit(tx, me.id, cur, price))) throw new Refuse(cur === "gold" ? "You do not have enough gold." : "You do not have enough cash on hand.");

        const { received, fee } = saleSplit(cur, price);
        await credit(tx, listing.sellerId, cur, received);

        const moved = await tx.car.updateMany({
          where: { id: car.id, ownerId: listing.sellerId, escrowId: MARK + id },
          // The seller's plate is known to the police by now: the car arrives amber and needs a new plate.
          data: { ownerId: me.id, escrowId: null, garaged: false, favourite: false, heat: AMBER_HEAT, heatAt: new Date(), sweptAt: new Date() }
        });
        if (moved.count !== 1) throw new Refuse("That car is no longer for sale.");

        if (cur === "cash") {
          await tx.transfer.create({
            data: {
              fromId: me.id,
              fromName: me.username,
              toId: listing.sellerId,
              toName: listing.sellerName,
              amount: price,
              fee,
              received,
              reference: `${model.name} [${car.plate}]`,
              kind: "marketplace"
            }
          });
        }
        await tx.message.create({
          data: {
            toId: listing.sellerId,
            fromName: "Auction House",
            subject: "Your car has sold",
            body: `Your ${model.name} [${car.plate}] sold to ${me.username} for ${amountIn(cur, price)}.${cur === "cash" ? ` After the ${Math.round(TRANSFER_FEE * 100)}% tax you received ${amountIn(cur, received)}.` : ""}`
          }
        });

        const left = await tx.player.findUnique({ where: { id: me.id }, select: { money: true } });
        return {
          money: left?.money,
          message: `You bought the ${model.name} [${car.plate}] for ${amountIn(cur, price)}. It is in ${car.city} and arrives amber: fit a new plate to take it back to green.`
        };
      }

      throw new Refuse("Unknown action.");
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Car market failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
