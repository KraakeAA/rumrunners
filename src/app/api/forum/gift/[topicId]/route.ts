import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { giftLabel } from "@/lib/forumgift";
import { supplyOf, supplyType } from "@/lib/supplies";
import { RANKS } from "@/lib/ranks";

// Only players who have reached this rank can claim a forum gift (3 = Thug), so new throwaway accounts can't farm them.
const MIN_CLAIM_RANK = 3;

type Context = {
  params: Promise<{ topicId: string }>;
};

// A player claims the gift an admin put on a forum topic. Every player of rank MIN_CLAIM_RANK or above can claim it, once each.
export async function POST(_request: Request, context: Context) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  try {
    const { topicId } = await context.params;
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, crewId: true, health: true, rankLevel: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    if (me.health <= 0) return NextResponse.json({ error: "You're dead. You can't claim anything." }, { status: 403 });
    if (me.rankLevel < MIN_CLAIM_RANK) {
      return NextResponse.json(
        { error: `You need to reach ${RANKS[MIN_CLAIM_RANK - 1]} (rank ${MIN_CLAIM_RANK}) before you can claim gifts. Keep at it and come back.` },
        { status: 403 }
      );
    }

    const gift = await prisma.forumGift.findUnique({
      where: { topicId },
      include: { topic: { select: { category: true } } }
    });
    if (!gift) return NextResponse.json({ error: "There's nothing to claim on this post." }, { status: 404 });
    if (gift.topic.category.startsWith("CREW:") && me.crewId !== gift.topic.category.slice(5)) {
      return NextResponse.json({ error: "That board is for crew members only." }, { status: 403 });
    }

    const label = giftLabel(gift.kind, gift.key, gift.amount);

    await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);

      const had = await tx.forumGiftClaim.findUnique({ where: { giftId_playerId: { giftId: gift.id, playerId: me.id } } });
      if (had) throw new Error("CLAIMED");

      await tx.forumGiftClaim.create({ data: { giftId: gift.id, playerId: me.id } });
      await tx.forumGift.update({ where: { id: gift.id }, data: { claimed: { increment: 1 } } });

      if (gift.kind === "cash") {
        await tx.player.update({ where: { id: me.id }, data: { money: { increment: gift.amount } } });
      } else if (gift.kind === "bullets") {
        await tx.player.update({ where: { id: me.id }, data: { bullets: { increment: gift.amount } } });
      } else if (gift.kind === "gold") {
        await tx.player.update({ where: { id: me.id }, data: { gold: { increment: gift.amount } } });
      } else {
        const s = gift.key ? supplyOf(gift.key) : undefined;
        if (!s) throw new Error("BAD_ITEM");
        // A packet of cigarettes holds 20 smokes, so each one adds 20 uses.
        const uses = gift.amount * s.uses;
        await tx.inventoryItem.upsert({
          where: { playerId_itemType: { playerId: me.id, itemType: supplyType(s.key) } },
          create: { playerId: me.id, itemType: supplyType(s.key), quantity: uses },
          update: { quantity: { increment: uses } }
        });
      }
    });

    const where = gift.kind === "supply" ? " It's in your Items." : "";
    return NextResponse.json({ ok: true, message: `You claimed ${label}.${where}` });
  } catch (err) {
    const m = err instanceof Error ? err.message : "";
    if (m === "CLAIMED") return NextResponse.json({ error: "You've already claimed this." }, { status: 409 });
    if (m === "BAD_ITEM") return NextResponse.json({ error: "That item no longer exists." }, { status: 400 });
    // Two presses at once: the second hits the one-claim-each rule in the database.
    if (typeof err === "object" && err && "code" in err && (err as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "You've already claimed this." }, { status: 409 });
    }
    console.error("Forum gift claim error:", err);
    return NextResponse.json({ error: "Unable to claim this right now." }, { status: 500 });
  }
}
