import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { lockPlayer } from "@/lib/lock";
import { RANKS } from "@/lib/ranks";
import { supplyOf, supplyType } from "@/lib/supplies";
import { dropLabel, giftImage, giftLabel, itemsOf, type GiftKind, type GiftView } from "@/lib/forumgift";

// Only players who have reached this rank can claim a drop (3 = Thug), so new throwaway accounts can't farm them.
export const MIN_CLAIM_RANK = 3;

type StoredGift = { id: string; kind: string; key: string | null; amount: number; items: unknown; claimed: number };

// What a player sees of a drop. mineId is the viewing player, to show whether they have claimed it.
export async function dropView(g: StoredGift, mineId: string | null): Promise<GiftView> {
  const items = itemsOf(g);
  const had = mineId ? await prisma.forumGiftClaim.findUnique({ where: { giftId_playerId: { giftId: g.id, playerId: mineId } }, select: { id: true } }) : null;
  const first = items[0];
  return {
    id: g.id,
    kind: first.kind as GiftKind,
    key: first.key ?? null,
    amount: first.amount,
    label: dropLabel(items),
    image: giftImage(first.kind, first.key ?? null),
    items: items.map((i) => ({
      kind: i.kind,
      key: i.key ?? null,
      amount: i.amount,
      label: giftLabel(i.kind, i.key ?? null, i.amount),
      image: giftImage(i.kind, i.key ?? null)
    })),
    claimed: g.claimed,
    mine: !!had
  };
}

// A player claims a drop: every item in it is paid at once, once each.
export async function claimDrop(userId: string, where: { id: string } | { topicId: string } | { postId: string }): Promise<NextResponse> {
  try {
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, crewId: true, health: true, rankLevel: true, peakRankLevel: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    if (me.health <= 0) return NextResponse.json({ error: "You're dead. You can't claim anything." }, { status: 403 });
    // Someone who has been a Thug before and was killed starts again as Scum, but can still claim.
        let best = Math.max(me.rankLevel, me.peakRankLevel);
    if (best < MIN_CLAIM_RANK) {
      // Past lives are kept in the Graveyard with the rank each one died at, so earlier deaths count too.
      const past = await prisma.pastLife.aggregate({ where: { userId }, _max: { rankLevel: true } });
      best = Math.max(best, past._max.rankLevel ?? 1);
    }
    if (best < MIN_CLAIM_RANK) {
      return NextResponse.json(
        { error: `You need to reach ${RANKS[MIN_CLAIM_RANK - 1]} (rank ${MIN_CLAIM_RANK}) before you can claim drops. Keep at it and come back.` },
        { status: 403 }
      );
    }

    const gift = await prisma.forumGift.findUnique({
      where,
      include: { topic: { select: { category: true } }, post: { select: { topic: { select: { category: true } } } } }
    });
    if (!gift) return NextResponse.json({ error: "There's nothing to claim here." }, { status: 404 });
    const category = gift.topic?.category ?? gift.post?.topic.category ?? "";
    if (category.startsWith("CREW:") && me.crewId !== category.slice(5)) {
      return NextResponse.json({ error: "That board is for crew members only." }, { status: 403 });
    }

    const items = itemsOf(gift);
    for (const i of items) {
      if (i.kind === "supply" && !(i.key && supplyOf(i.key))) {
        return NextResponse.json({ error: "One of the items in this drop no longer exists." }, { status: 400 });
      }
    }

    await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);

      const had = await tx.forumGiftClaim.findUnique({ where: { giftId_playerId: { giftId: gift.id, playerId: me.id } } });
      if (had) throw new Error("CLAIMED");

      await tx.forumGiftClaim.create({ data: { giftId: gift.id, playerId: me.id } });
      await tx.forumGift.update({ where: { id: gift.id }, data: { claimed: { increment: 1 } } });

      let cash = 0;
      let bullets = 0;
      let gold = 0;
      let ornaments = 0;
      for (const i of items) {
        if (i.kind === "cash") cash += i.amount;
        else if (i.kind === "bullets") bullets += i.amount;
        else if (i.kind === "gold") gold += i.amount;
        else if (i.kind === "ornament") ornaments += i.amount;
        else {
          const s = supplyOf(i.key as string)!;
          // A packet of cigarettes holds 20 smokes, so each one adds 20 uses.
          const uses = i.amount * s.uses;
          await tx.inventoryItem.upsert({
            where: { playerId_itemType: { playerId: me.id, itemType: supplyType(s.key) } },
            create: { playerId: me.id, itemType: supplyType(s.key), quantity: uses },
            update: { quantity: { increment: uses } }
          });
        }
      }
      if (ornaments) {
        // Ornaments are kept for next year, so they are paid even when the Christmas event is not on.
        await tx.ornament.upsert({
          where: { playerId: me.id },
          create: { playerId: me.id, count: ornaments, ever: ornaments },
          update: { count: { increment: ornaments }, ever: { increment: ornaments } }
        });
      }
      if (cash || bullets || gold) {
        await tx.player.update({
          where: { id: me.id },
          data: {
            ...(cash ? { money: { increment: cash } } : {}),
            ...(bullets ? { bullets: { increment: bullets } } : {}),
            ...(gold ? { gold: { increment: gold } } : {})
          }
        });
      }
    });

    const where2 = items.some((i) => i.kind === "supply") ? " Items are in your Items." : items.some((i) => i.kind === "ornament") ? " Ornaments are in the Ornament Store." : "";
    return NextResponse.json({ ok: true, message: `You claimed ${dropLabel(items)}.${where2}` });
  } catch (err) {
    const m = err instanceof Error ? err.message : "";
    if (m === "CLAIMED") return NextResponse.json({ error: "You've already claimed this." }, { status: 409 });
    // Two presses at once: the second hits the one-claim-each rule in the database.
    if (typeof err === "object" && err && "code" in err && (err as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "You've already claimed this." }, { status: 409 });
    }
    console.error("Forum drop claim error:", err);
    return NextResponse.json({ error: "Unable to claim this right now." }, { status: 500 });
  }
}
