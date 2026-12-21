import { NextResponse } from "next/server";
import { sharesWithPlayer, SAME_CONNECTION_MESSAGE } from "@/lib/sameconn";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { denyIfUnverified } from "@/lib/verified";
import { amountIn, asCurrency, listingFeeIn, maxPriceIn, saleSplit, TRANSFER_FEE } from "@/lib/fees";
import { credit, debit } from "@/lib/wallet";
import { describeItem, holdItem, ITEM_KINDS, releaseItem, sellableItems, transferItem } from "@/lib/tradeitems";

class Refuse extends Error {}

const PER_PAGE = 15;
const MAX_LISTINGS = 10;
// A listed item is held by putting this and the listing's id in its escrowId, so every rule that
// already protects an item in an Escrow trade covers it too.
const MARK = "market:";

export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, money: true } });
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

    // A listing whose item has gone (or whose seller has died) is closed so it doesn't hang about.
    const stale: string[] = [];
    const listings = [];
    for (const l of rows) {
      const info = await describeItem(prisma, l.itemKind, l.itemId);
      const st = l.itemKind === "statement" ? await prisma.statement.findUnique({ where: { id: l.itemId }, select: { ownerId: true, escrowId: true } }) : null;
      if (!info || !st || st.ownerId !== l.sellerId || st.escrowId !== MARK + l.id || !alive.get(l.sellerId)) {
        stale.push(l.id);
        continue;
      }
      listings.push({ id: l.id, kind: l.itemKind, name: info.name, line: info.line, state: info.state, seller: l.sellerName, price: l.price, currency: l.currency, mine: l.sellerId === me.id });
    }
    if (stale.length > 0) await prisma.itemListing.updateMany({ where: { id: { in: stale }, status: "active" }, data: { status: "removed" } });

    return NextResponse.json({
      money: me.money,
      feePercent: Math.round(TRANSFER_FEE * 100),
      maxListings: MAX_LISTINGS,
      page,
      pages,
      listings,
      sellable: await sellableItems(prisma, me.id)
    });
  } catch (error) {
    console.error("Item market failed:", error);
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
        const kind = String(body.itemKind ?? "statement");
        const itemId = String(body.itemId ?? "");
        const currency = asCurrency(body.currency);
        const price = Math.floor(Number(body.price));
        if (!(ITEM_KINDS as readonly string[]).includes(kind)) throw new Refuse("That can't be sold here.");
        if (!Number.isSafeInteger(price) || price < 1 || price > maxPriceIn(currency)) {
          throw new Refuse(`Enter a price between ${amountIn(currency, 1)} and ${amountIn(currency, maxPriceIn(currency))}.`);
        }
        const info = await describeItem(tx, kind, itemId);
        if (!info) throw new Refuse("You don't have that.");

        const open = await tx.itemListing.count({ where: { sellerId: me.id, status: "active" } });
        if (open >= MAX_LISTINGS) throw new Refuse(`You can have at most ${MAX_LISTINGS} items for sale at once.`);
        const fee = listingFeeIn(currency, price);
        if (!(await debit(tx, me.id, currency, fee))) throw new Refuse(`You need ${amountIn(currency, fee)} for the listing fee (1%).`);

        const listing = await tx.itemListing.create({ data: { sellerId: me.id, sellerName: me.username, itemKind: kind, itemId, price, currency } });
        if (!(await holdItem(tx, kind, itemId, me.id, MARK + listing.id))) throw new Refuse("That isn't available to sell. It may be in an Escrow trade.");

        const { received } = saleSplit(currency, price);
        return {
          money: currency === "cash" ? me.money - fee : me.money,
          message: `Your ${info.name.toLowerCase()} is for sale at ${amountIn(currency, price)}. The listing fee was ${amountIn(currency, fee)}. If it sells you receive ${amountIn(currency, received)}${currency === "cash" ? ` after the ${Math.round(TRANSFER_FEE * 100)}% tax` : " (gold has no sale tax)"}. It is held here until it sells or you take it down.`
        };
      }

      // ---- Take a listing down: the item comes back to you ----
      if (action === "remove") {
        const id = String(body.id ?? "");
        const listing = await tx.itemListing.findUnique({ where: { id } });
        if (!listing || listing.sellerId !== me.id) throw new Refuse("That listing isn't yours.");
        const closed = await tx.itemListing.updateMany({ where: { id, status: "active" }, data: { status: "removed" } });
        if (closed.count !== 1) throw new Refuse("That listing has already closed.");
        await releaseItem(tx, listing.itemKind, listing.itemId, me.id, MARK + id);
        return { message: "Listing removed. It is back with you." };
      }

      // ---- Buy: cash from you, cash (less tax) to the seller, the item to you ----
      if (action === "buy") {
        const id = String(body.id ?? "");
        const listing = await tx.itemListing.findUnique({ where: { id } });
        if (!listing || listing.status !== "active") throw new Refuse("That is no longer for sale.");
        if (listing.sellerId === me.id) throw new Refuse("You can't buy your own item. Take it down instead.");
        if (await sharesWithPlayer(userId, listing.sellerId)) throw new Refuse(SAME_CONNECTION_MESSAGE);

        const seller = await tx.player.findUnique({ where: { id: listing.sellerId }, select: { health: true } });
        if (!seller || seller.health <= 0) throw new Refuse("That is no longer for sale.");
        const info = await describeItem(tx, listing.itemKind, listing.itemId);
        if (!info) {
          await tx.itemListing.updateMany({ where: { id, status: "active" }, data: { status: "removed" } });
          throw new Refuse("That is no longer for sale.");
        }

        const claimed = await tx.itemListing.updateMany({ where: { id, status: "active" }, data: { status: "sold" } });
        if (claimed.count !== 1) throw new Refuse("Someone else got there first.");

        const price = listing.price;
        const cur = asCurrency(listing.currency);
        if (!(await debit(tx, me.id, cur, price))) throw new Refuse(cur === "gold" ? "You do not have enough gold." : "You do not have enough cash on hand.");

        const moved = await transferItem(tx, listing.itemKind, listing.itemId, listing.sellerId, me.id, MARK + id);
        if (!moved) throw new Refuse("That is no longer for sale.");

        const { received, fee } = saleSplit(cur, price);
        await credit(tx, listing.sellerId, cur, received);
        if (cur === "cash") {
          await tx.transfer.create({
            data: { fromId: me.id, fromName: me.username, toId: listing.sellerId, toName: listing.sellerName, amount: price, fee, received, reference: info.name, kind: "marketplace" }
          });
        }
        await tx.message.create({
          data: {
            toId: listing.sellerId,
            fromName: "Auction House",
            subject: "Your item has sold",
            body: `Your ${info.name.toLowerCase()} sold to ${me.username} for ${amountIn(cur, price)}.${cur === "cash" ? ` After the ${Math.round(TRANSFER_FEE * 100)}% tax you received ${amountIn(cur, received)}.` : ""}`
          }
        });

        const left = await tx.player.findUnique({ where: { id: me.id }, select: { money: true } });
        return {
          money: left?.money,
          message: `You bought the ${info.name.toLowerCase()} for ${amountIn(cur, price)}. It is in your Witness Statements tab under Whack.`
        };
      }

      throw new Refuse("Unknown action.");
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Item market failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
