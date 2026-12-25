import { NextResponse } from "next/server";
import { ocShaveMs } from "@/lib/brothel-server";
import type { Prisma } from "@prisma/client";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { GOLD_SHOP, goldCost } from "@/lib/goldshop";
import { FREE_OC_RESET, FREE_TRAVEL_RESET } from "@/lib/testing";
import { OC_RESET_WITHIN_HOURS, ocWaitLeft } from "@/lib/oc";
import { STATION_JAIL_REASON, borderHeatNow } from "@/lib/borderheat";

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
      // How long is left on the organised crime wait, so the shop can show what the reset costs right now.
      const mine = await prisma.player.findUnique({ where: { id: me.id }, select: { ocResetAt: true } });
      const lastOc = await prisma.ocRecord.findFirst({ where: { playerId: me.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
      const ocWait = ocWaitLeft(lastOc?.createdAt, mine?.ocResetAt, new Date(), await ocShaveMs(prisma, me.id, lastOc?.createdAt));
      return NextResponse.json({ ...head, ocWait });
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

    // Bullets come in lots of 50 and can be bought several lots at a time. Everything else is one at a time.
    const qty = item.key === "bullets" ? Math.max(1, Math.min(100, Math.floor(Number(body.qty) || 1))) : 1;

    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");
      let ocWait = 0;
      if (item.key === "oc") {
        const lastOc = await tx.ocRecord.findFirst({ where: { playerId: me.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
        ocWait = ocWaitLeft(lastOc?.createdAt, me.ocResetAt, new Date(), await ocShaveMs(tx, me.id, lastOc?.createdAt));
      }
      const cost = goldCost(item, FREE_OC_RESET, FREE_TRAVEL_RESET, ocWait) * qty;
      if (me.gold < cost) throw new Refuse("You can't afford this.");

      const data: Prisma.PlayerUpdateInput = { gold: { decrement: cost } };
      let text = "";
      if (item.key === "health") {
        if (me.health >= 100) throw new Refuse("You are already in perfect health.");
        data.health = 100;
        data.healthAt = null;
        text = "You feel as good as new.";
      } else if (item.key === "bullets") {
        data.bullets = { increment: 50 * qty };
        text = `${(50 * qty).toLocaleString("en-GB")} bullets added to your stock.`;
      } else if (item.key === "oc") {
        const wait = ocWait;
        if (wait <= 0) throw new Refuse("You have no organised crime wait to clear.");
        if (!FREE_OC_RESET && wait > OC_RESET_WITHIN_HOURS * 3600) {
          throw new Refuse(`You can only clear the wait once ${OC_RESET_WITHIN_HOURS} hours or fewer are left.`);
        }
        data.ocResetAt = new Date();
        text = "Your organised crime wait is cleared.";
      } else if (item.key === "travel" || item.key === "travelheat") {
        const nowMs = Date.now();
        const waiting =
          (!!me.travelArrivesAt && me.travelArrivesAt.getTime() > nowMs) ||
          (!!me.driveArrivesAt && me.driveArrivesAt.getTime() > nowMs);
        const hot = borderHeatNow(me.borderHeat, me.borderHeatAt, nowMs) > 0;
        if (item.key === "travel") {
          if (!waiting) throw new Refuse("You have no travel wait to clear.");
          text = "Your travel wait is cleared. You can travel straight away.";
        } else {
          if (!waiting && !hot) throw new Refuse("You have no travel wait or border heat to clear.");
          data.borderHeat = 0;
          data.borderHeatAt = null;
          text = "Your travel wait and border heat are cleared.";
        }
        data.travelArrivesAt = null;
        data.driveArrivesAt = null;
      } else if (item.key === "jail") {
        if (!me.jailUntil || me.jailUntil.getTime() <= Date.now()) throw new Refuse("You are not in jail.");
        if (me.jailReason === "Possible scripter") throw new Refuse("Gold cannot get you out of the Sewer. Pass the human check for bail.");
        if (me.jailReason === STATION_JAIL_REASON) throw new Refuse("The police caught you at the station. Gold can't buy you out of this one. Wait it out.");
        data.jailUntil = null;
        text = "A word in the right ear and the cell door opens.";
      }
      await tx.player.update({ where: { id: me.id }, data });
      if (cost > 0) await tx.goldSpend.create({ data: { playerId: me.id, item: qty > 1 ? `${qty} × ${item.name}` : item.name, amount: cost } });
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
