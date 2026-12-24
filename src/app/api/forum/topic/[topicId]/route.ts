import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { dropView } from "@/lib/forumdrop";
import type { GiftView } from "@/lib/forumgift";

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
            },
            gift: true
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

    // The drop on the topic, and on any replies: what is in it, how many have claimed it, and whether this player has had theirs.
    let gift: GiftView | null = null;
    if (topic.gift) gift = await dropView(topic.gift, mine?.id ?? null);
    const posts = await Promise.all(topic.posts.map(async (p) => ({ ...p, gift: p.gift ? await dropView(p.gift, mine?.id ?? null) : null })));
    return NextResponse.json({ topic: { ...topic, posts, gift } });

  } catch (error) {
    console.error("Forum thread loading error:", error);

    return NextResponse.json(
      { error: "Unable to load this discussion." },
      { status: 500 }
    );
  }
}
