import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { GOLD_SHOP } from "@/lib/goldshop";

class Refuse extends Error {}

async function header(playerId: string) {
  const [me, last] = await Promise.all([
    prisma.player.findUnique({ where: { id: playerId }, select: { gold: true, money: true, bullets: true } }),
    prisma.goldSale.findFirst({ orderBy: { createdAt: "desc" }, select: { price: true } })
  ]);
  return { gold: me?.gold ?? 0, money: me?.money ?? 0, bullets: me?.bullets ?? 0, recentValue: last?.price ?? null };
}

export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const head = await header(me.id);
    if (new URL(req.url).searchParams.get("tab") !== "transactions") {
      return NextResponse.json(head);
    }

    const [bought, listed, spent] = await Promise.all([
      prisma.goldSale.findMany({ where: { buyerId: me.id }, orderBy: { createdAt: "desc" }, take: 60 }),
      prisma.goldListing.findMany({ where: { sellerId: me.id }, orderBy: { createdAt: "desc" }, take: 60 }),
      prisma.goldSpend.findMany({ where: { playerId: me.id }, orderBy: { createdAt: "desc" }, take: 60 })
    ]);

    const incoming = bought.map((s) => ({ at: s.createdAt.toISOString(), who: "Marketplace", amount: s.quantity }));
    const outgoing = [
      ...listed.map((l) => ({ at: l.createdAt.toISOString(), who: "Marketplace", amount: l.amount })),
      ...spent.map((s) => ({ at: s.createdAt.toISOString(), who: "Gold Shop", amount: s.amount }))
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 60);

    return NextResponse.json({ ...head, incoming, outgoing });
  } catch (error) {
    console.error("Gold load failed:", error);
    return NextResponse.json({ error: "The Gold page could not be loaded." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const item = GOLD_SHOP.find((i) => i.key === String(body.item ?? ""));
    if (!item) return NextResponse.json({ error: "Choose something to buy." }, { status: 400 });

    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");
      if (me.gold < item.cost) throw new Refuse("You do not have enough gold.");

      const data: Prisma.PlayerUpdateInput = { gold: { decrement: item.cost } };
      let text = "";
      if (item.key === "health") {
        if (me.health >= 100) throw new Refuse("You are already in perfect health.");
        data.health = 100;
        data.healthAt = null;
        text = "You feel as good as new.";
      } else if (item.key === "bullets") {
        data.bullets = { increment: 50 };
        text = "50 bullets added to your stock.";
      } else if (item.key === "jail") {
        if (!me.jailUntil || me.jailUntil.getTime() <= Date.now()) throw new Refuse("You are not in jail.");
        data.jailUntil = null;
        text = "A word in the right ear and the cell door opens.";
      }
      await tx.player.update({ where: { id: me.id }, data });
      await tx.goldSpend.create({ data: { playerId: me.id, item: item.name, amount: item.cost } });
      return text;
    });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    const head = me ? await header(me.id) : null;
    return NextResponse.json({ ok: true, message, ...head });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Gold shop failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
