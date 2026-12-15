import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { giftImage, giftLabel, type GiftKind, type GiftView } from "@/lib/forumgift";

type Context = {
  params: Promise<{ topicId: string }>;
};

export async function GET(
  _request: Request,
  context: Context
) {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Sign in first." },
        { status: 401 }
      );
    }

    const { topicId } = await context.params;

    // Players you have blocked are hidden from the boards.
    const mine = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    const hidden = mine
      ? (await prisma.mailBlock.findMany({ where: { blockerId: mine.id }, select: { blockedId: true } })).map((b) => b.blockedId)
      : [];

    const topic = await prisma.forumTopic.findUnique({
      where: { id: topicId },
      include: {
        author: {
          select: { username: true }
        },
        posts: {
          where: hidden.length ? { authorId: { notIn: hidden } } : {},
          orderBy: { createdAt: "asc" },
          include: {
            author: {
              select: { username: true }
            }
          }
        },
        _count: {
          select: { posts: true }
        },
        gift: true
      }
    });

    if (!topic) {
      return NextResponse.json(
        { error: "Topic not found." },
        { status: 404 }
      );
    }

    if (topic.category.startsWith("CREW:")) {
      const me = await prisma.user.findUnique({
        where: { id: userId },
        select: { isAdmin: true, player: { select: { crewId: true } } }
      });
      if (!me?.isAdmin && me?.player?.crewId !== topic.category.slice(5)) {
        return NextResponse.json({ error: "That board is for crew members only." }, { status: 403 });
      }
    }

    if (hidden.includes(topic.authorId)) {
      topic.body = "(You have blocked this player, so their post is hidden.)";
    }

    // A gift on the topic: what it is, how many are left, and whether this player has had theirs.
    let gift: GiftView | null = null;
    if (topic.gift) {
      const g = topic.gift;
      const had = mine ? await prisma.forumGiftClaim.findUnique({ where: { giftId_playerId: { giftId: g.id, playerId: mine.id } }, select: { id: true } }) : null;
      gift = {
        kind: g.kind as GiftKind,
        key: g.key,
        amount: g.amount,
        label: giftLabel(g.kind, g.key, g.amount),
        image: giftImage(g.kind, g.key),
        claims: g.maxClaims,
        claimed: g.claimed,
        mine: !!had
      };
    }
    return NextResponse.json({ topic: { ...topic, gift } });

  } catch (error) {
    console.error("Forum thread loading error:", error);

    return NextResponse.json(
      { error: "Unable to load this discussion." },
      { status: 500 }
    );
  }
}
