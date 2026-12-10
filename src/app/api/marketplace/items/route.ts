import { NextResponse } from "next/server";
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

class Refuse extends Error {}

const PER_PAGE = 15;
const MAX_LISTINGS = 10;
const MAX_PRICE = 1_000_000_000;

// Only guns and protection change hands. Garage upgrades are not things you can carry to someone else.
const tradeable = (typeKey: string) => {
  const item = findByType(typeKey);
  return item && (item.kind === "gun" || item.kind === "protection") ? item : undefined;
};

const describe = (typeKey: string) => {
  const item = findByType(typeKey);
  if (!item) return { name: typeKey, kind: "gun", stat: "", strength: 0 };
  return {
    name: item.name,
    kind: item.kind,
    stat: item.kind === "gun" ? `Attack ${item.value}` : `Protection ${item.value}`,
    strength: item.kind === "gun" ? (item.strength ?? 0) : 0
  };
};

export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({
      where: { userId },
      select: { id: true, money: true, equipped: true }
    });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const wanted = Math.max(1, Math.floor(Number(new URL(req.url).searchParams.get("page"))) || 1);
    const live = { status: "active" };
    const total = await prisma.itemListing.count({ where: live });
    const pages = Math.max(1, Math.ceil(total / PER_PAGE));
    const page = Math.min(wanted, pages);

    const rows = await prisma.itemListing.findMany({
      where: live,
      orderBy: [{ price: "asc" }, { createdAt: "asc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE
    });

    const sellers = await prisma.player.findMany({
      where: { id: { in: rows.map((r) => r.sellerId) } },
      select: { id: true, health: true }
    });
    const alive = new Map(sellers.map((s) => [s.id, s.health > 0]));

    // A listing whose seller has died is closed so it doesn't hang about.
    const stale: string[] = [];
    const listings = rows.flatMap((l) => {
      if (!alive.get(l.sellerId) || !tradeable(l.itemType)) {
        stale.push(l.id);
        return [];
      }
      return [{ id: l.id, type: l.itemType, ...describe(l.itemType), condition: l.condition, seller: l.sellerName, price: l.price, mine: l.sellerId === me.id }];
    });
    if (stale.length > 0) {
      await prisma.itemListing.updateMany({ where: { id: { in: stale }, status: "active" }, data: { status: "removed" } });
    }

    // What you could put up for sale: guns and protection you own and are not wearing or holding.
    const worn = new Set(Object.values(cleanEquipped(me.equipped)));
    const owned = await prisma.inventoryItem.findMany({ where: { playerId: me.id, quantity: { gt: 0 } } });
    const sellable = owned
      .filter((o) => tradeable(o.itemType) && !worn.has(o.itemType))
      .map((o) => ({ type: o.itemType, ...describe(o.itemType), condition: o.condition }));

    return NextResponse.json({
      money: me.money,
      feePercent: Math.round(TRANSFER_FEE * 100),
      maxListings: MAX_LISTINGS,
      page,
      pages,
      listings,
      sellable
    });
  } catch (error) {
    console.error("Auction House items failed:", error);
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

      // ---- List an item: it is held here until it sells or you take it down ----
      if (action === "list") {
        const type = String(body.type ?? "");
        const price = Math.floor(Number(body.price));
        if (!Number.isSafeInteger(price) || price < 1 || price > MAX_PRICE) {
          throw new Refuse(`Enter a price between £1 and £${MAX_PRICE.toLocaleString("en-GB")}.`);
        }
        const item = tradeable(type);
        if (!item) throw new Refuse("That can't be sold here.");

        if (Object.values(cleanEquipped(me.equipped)).includes(type)) {
          throw new Refuse("You are using that. Take it off in the Character panel first.");
        }
        const row = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: type } } });
        if (!row || row.quantity < 1) throw new Refuse("You don't have that.");

        const open = await tx.itemListing.count({ where: { sellerId: me.id, status: "active" } });
        if (open >= MAX_LISTINGS) throw new Refuse(`You can have at most ${MAX_LISTINGS} items for sale at once.`);

        const held = await tx.inventoryItem.updateMany({ where: { id: row.id, quantity: { gte: 1 } }, data: { quantity: 0 } });
        if (held.count !== 1) throw new Refuse("You don't have that.");
        await tx.itemListing.create({
          data: { sellerId: me.id, sellerName: me.username, itemType: type, condition: row.condition, price }
        });

        const { received } = splitTransfer(price);
        return {
          message: `Your ${item.name} is for sale at £${price.toLocaleString("en-GB")}. If it sells you receive £${received.toLocaleString("en-GB")} after the ${Math.round(TRANSFER_FEE * 100)}% tax. It is held here until it sells or you take it down.`
        };
      }

      // ---- Take a listing down: the item comes back to you ----
      if (action === "remove") {
        const id = String(body.id ?? "");
        const listing = await tx.itemListing.findUnique({ where: { id } });
        if (!listing || listing.sellerId !== me.id) throw new Refuse("That listing isn't yours.");

        const back = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: listing.itemType } } });
        if (back && back.quantity > 0) throw new Refuse("You have bought another one of these since. You can't hold two.");

        const closed = await tx.itemListing.updateMany({ where: { id, status: "active" }, data: { status: "removed" } });
        if (closed.count !== 1) throw new Refuse("That listing has already closed.");

        await tx.inventoryItem.upsert({
          where: { playerId_itemType: { playerId: me.id, itemType: listing.itemType } },
          create: { playerId: me.id, itemType: listing.itemType, quantity: 1, condition: listing.condition },
          update: { quantity: 1, condition: listing.condition }
        });
        return { message: "Listing removed. The item is back with you." };
      }

      // ---- Buy: cash from you, cash (less tax) to the seller, the item to you ----
      if (action === "buy") {
        const id = String(body.id ?? "");
        const listing = await tx.itemListing.findUnique({ where: { id } });
        if (!listing || listing.status !== "active") throw new Refuse("That item is no longer for sale.");
        if (listing.sellerId === me.id) throw new Refuse("You can't buy your own item. Take it down instead.");

        const item = tradeable(listing.itemType);
        if (!item) throw new Refuse("That item is no longer for sale.");

        const seller = await tx.player.findUnique({ where: { id: listing.sellerId }, select: { health: true } });
        if (!seller || seller.health <= 0) throw new Refuse("That item is no longer for sale.");

        const have = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: listing.itemType } } });
        if (have && have.quantity > 0) throw new Refuse("You already have that.");

        const admin = await isAdminUser(userId, tx);
        if (!admin && !TESTER_GEAR && item.kind === "gun" && levelOf(me.strengthPts) < (item.strength ?? 0)) {
          throw new Refuse(`You need Strength ${item.strength ?? 0} to carry that. Train at the Gymnasium.`);
        }

        const claimed = await tx.itemListing.updateMany({ where: { id, status: "active" }, data: { status: "sold" } });
        if (claimed.count !== 1) throw new Refuse("Someone else got there first.");

        const price = listing.price;
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: price } },
          data: { money: { decrement: price } }
        });
        if (paid.count !== 1) throw new Refuse("You do not have enough cash on hand.");

        const { received, fee } = splitTransfer(price);
        await tx.player.update({ where: { id: listing.sellerId }, data: { money: { increment: received } } });

        await tx.inventoryItem.upsert({
          where: { playerId_itemType: { playerId: me.id, itemType: listing.itemType } },
          create: { playerId: me.id, itemType: listing.itemType, quantity: 1, condition: listing.condition },
          update: { quantity: 1, condition: listing.condition }
        });
        // The seller's empty holding row is cleared (unless they have bought another since).
        await tx.inventoryItem.deleteMany({ where: { playerId: listing.sellerId, itemType: listing.itemType, quantity: 0 } });

        await tx.transfer.create({
          data: {
            fromId: me.id,
            fromName: me.username,
            toId: listing.sellerId,
            toName: listing.sellerName,
            amount: price,
            fee,
            received,
            reference: item.name,
            kind: "marketplace"
          }
        });
        await tx.message.create({
          data: {
            toId: listing.sellerId,
            fromName: "Auction House",
            subject: "Your item has sold",
            body: `Your ${item.name} sold to ${me.username} for £${price.toLocaleString("en-GB")}. After the ${Math.round(TRANSFER_FEE * 100)}% tax you received £${received.toLocaleString("en-GB")}.`
          }
        });

        const left = await tx.player.findUnique({ where: { id: me.id }, select: { money: true } });
        return { money: left?.money, message: `You bought the ${item.name} for £${price.toLocaleString("en-GB")}. Put it on in the Character panel.` };
      }

      throw new Refuse("Unknown action.");
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Auction House items failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
