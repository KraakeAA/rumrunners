import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { CITIES } from "@/lib/venues";
import { splitTransfer } from "@/lib/fees";
import { ensureVenues, settleFactory } from "@/lib/venues-server";

// Each player can buy at most 100 bullets in any 30 seconds, so everyone gets a chance at a factory's stock.
// The count starts at a player's first purchase and resets after 30 seconds. Kept in memory, which is enough
// to stop hoarding; it simply starts afresh if the server restarts.
const BUY_LIMIT = 100;
const BUY_WINDOW_MS = 30_000;
const buys = new Map<string, { start: number; count: number }>();

// Where a player stands in their 30 second window: how many they can still buy, and how long until it resets.
function windowFor(playerId: string, nowMs = Date.now()) {
  const recent = buys.get(playerId);
  if (!recent || nowMs - recent.start >= BUY_WINDOW_MS) return { limit: BUY_LIMIT, left: BUY_LIMIT, resetsIn: 0, windowMs: BUY_WINDOW_MS };
  return {
    limit: BUY_LIMIT,
    left: Math.max(0, BUY_LIMIT - recent.count),
    resetsIn: Math.max(0, recent.start + BUY_WINDOW_MS - nowMs),
    windowMs: BUY_WINDOW_MS
  };
}

// Lets the page show the countdown straight away, even after a reload.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  return NextResponse.json(windowFor(player.id));
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const city = String(body?.city ?? "");
  const quantity = Number(body?.quantity);

  if (!CITIES.includes(city)) {
    return NextResponse.json({ error: "Unknown city." }, { status: 400 });
  }
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "Enter how many bullets you want." }, { status: 400 });
  }

  try {
    await ensureVenues();

    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");
      if (player.currentCity !== city) throw new Error("NOT_IN_CITY");

      const factory = await settleFactory(tx, city);
      if (!factory) throw new Error("FACTORY_NOT_FOUND");
      if (!factory.ownerId) throw new Error("NO_OWNER");
      if (factory.ownerId === player.id) throw new Error("OWN_FACTORY");
      if (factory.escrowId) throw new Error("ON_AUCTION");
      if (factory.stock < quantity) throw new Error("NOT_ENOUGH_STOCK");

      const nowMs = Date.now();
      let recent = buys.get(player.id);
      if (!recent || nowMs - recent.start >= BUY_WINDOW_MS) recent = { start: nowMs, count: 0 };
      if (recent.count + quantity > BUY_LIMIT) {
        const left = Math.max(0, BUY_LIMIT - recent.count);
        const wait = Math.max(1, Math.ceil((recent.start + BUY_WINDOW_MS - nowMs) / 1000));
        throw new Error(
          left > 0
            ? `LIMIT:You can only buy ${BUY_LIMIT} bullets every 30 seconds. You can buy ${left} more now, or wait ${wait} seconds for the full ${BUY_LIMIT}.`
            : `LIMIT:You can only buy ${BUY_LIMIT} bullets every 30 seconds. Try again in ${wait} seconds.`
        );
      }

      const cost = quantity * factory.pricePerBullet;

      const taken = await tx.bulletFactory.updateMany({
        where: { id: factory.id, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });
      if (taken.count !== 1) throw new Error("NOT_ENOUGH_STOCK");

      const paid = await tx.player.updateMany({
        where: { id: player.id, money: { gte: cost } },
        data: { money: { decrement: cost } },
      });
      if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

      if (factory.ownerId) {
        // Money moving between players loses 10%. The buyer pays the listed price.
        const { received } = splitTransfer(cost);
        await tx.player.update({
          where: { id: factory.ownerId },
          data: { money: { increment: received } },
        });
        await tx.bulletFactory.update({
          where: { id: factory.id },
          data: { revenue: { increment: received } },
        });
      }

      const updated = await tx.player.update({
        where: { id: player.id },
        data: { bullets: { increment: quantity } },
      });

      // Only counted once the purchase has gone through.
      buys.set(player.id, { start: recent.start, count: recent.count + quantity });

      return { money: updated.money, bullets: updated.bullets, cost, quantity, playerId: player.id };
    });

    const { playerId, ...done } = result;
    return NextResponse.json({ ok: true, ...done, window: windowFor(playerId) });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    if (m.startsWith("LIMIT:")) {
      const mine = await prisma.player.findUnique({ where: { userId }, select: { id: true } }).catch(() => null);
      return NextResponse.json({ error: m.slice(6), window: mine ? windowFor(mine.id) : undefined }, { status: 429 });
    }
    const map: Record<string, [string, number]> = {
      NOT_IN_CITY: ["You need to be in this city to buy its bullets.", 400],
      NOT_ENOUGH_STOCK: ["The factory does not have that many bullets in stock.", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash.", 400],
      NO_OWNER: ["This factory has no owner, so there is nothing to buy.", 400],
      ON_AUCTION: ["This factory is up for auction, so it is shut until the sale is over.", 400],
      OWN_FACTORY: ["You own this factory. Your bullets are made for sale to others.", 400],
      PLAYER_NOT_FOUND: ["Player not found.", 404],
      FACTORY_NOT_FOUND: ["Factory not found.", 404],
    };
    if (map[m]) {
      return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    }
    console.error("Bullet purchase failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
