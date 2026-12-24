import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { BANNED_MESSAGE, hasBannedWord } from "@/lib/filter";
import { forumLimit } from "@/lib/forumlimit";
import { isHeadAdmin, staffLevel } from "@/lib/staff";
import { cleanDrop, type GiftInput } from "@/lib/forumgift";
import { VERIFY_MESSAGE } from "@/lib/verify";

const categories = ["OFFICIAL", "CLASSIFIEDS", "OFF_TOPIC", "SUGGESTIONS", "CREW"];

// The crew forum is stored as "CREW:<crew id>", so each crew only ever sees its own board.
async function crewCategory(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { player: { select: { crewId: true } } }
  });
  const crewId = user?.player?.crewId;
  return crewId ? `CREW:${crewId}` : null;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Sign in first." },
        { status: 401 }
      );
    }

    const category =
      request.nextUrl.searchParams.get("category") || "OFFICIAL";

    if (!categories.includes(category)) {
      return NextResponse.json(
        { error: "Invalid forum section." },
        { status: 400 }
      );
    }

    let where = category;
    if (category === "CREW") {
      const mine = await crewCategory(userId);
      if (!mine) {
        return NextResponse.json({ error: "Join a crew to use the crew forum." }, { status: 403 });
      }
      where = mine;
    }

    // Players you have blocked are hidden from the boards.
    const mine = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    const hidden = mine
      ? (await prisma.mailBlock.findMany({ where: { blockerId: mine.id }, select: { blockedId: true } })).map((b) => b.blockedId)
      : [];

    const topics = await prisma.forumTopic.findMany({
      where: { category: where, ...(hidden.length ? { authorId: { notIn: hidden } } : {}) },
      orderBy: [
        { pinned: "desc" },
        { updatedAt: "desc" }
      ],
      include: {
        author: {
          select: { username: true }
        },
        posts: {
          where: hidden.length ? { authorId: { notIn: hidden } } : {},
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            author: {
              select: { username: true }
            }
          }
        },
        _count: {
          select: { posts: true }
        }
      }
    });

    return NextResponse.json({ topics });

  } catch (error) {
    console.error("Forum loading error:", error);

    return NextResponse.json(
      { error: "Unable to load forum topics." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Sign in first." },
        { status: 401 }
      );
    }

    const data = await request.json().catch(() => null);

    if (!data) {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 }
      );
    }

    const { category, title, body } = data;
    const giftRaw = data.gift;

    if (
      !categories.includes(category) ||
      typeof title !== "string" ||
      typeof body !== "string" ||
      title.trim().length < 4 ||
      title.trim().length > 80 ||
      body.trim().length < 3 ||
      body.trim().length > 5000
    ) {
      return NextResponse.json(
        {
          error: "Titles must be 4–50 characters and messages must be 3–5,000 characters."
        },
        { status: 400 }
      );
    }

    if (hasBannedWord(title) || hasBannedWord(body)) {
      return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { player: true }
    });

    if (!user || !user.player) {
      return NextResponse.json(
        { error: "Player not found." },
        { status: 404 }
      );
    }


    // Posting needs a verified e-mail address (staff are exempt).
    if (staffLevel(user) < 2 && !user.emailVerifiedAt) {
      return NextResponse.json({ error: VERIFY_MESSAGE }, { status: 403 });
    }

    // Stop floods: a few seconds between posts, and a cap on topics and posts every 10 minutes.
    if (staffLevel(user) < 2) {
      const wait = await forumLimit(user.player.id, "topic");
      if (wait) return NextResponse.json({ error: wait }, { status: 429 });
    }

    // Admins can put a drop on the topic for players to claim. Only the head administrator can give gold.
    let drop: GiftInput[] | null = null;
    if (giftRaw) {
      if (staffLevel(user) < 3) {
        return NextResponse.json({ error: "Only admins can add items to a post." }, { status: 403 });
      }
      const checked = cleanDrop(giftRaw);
      if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
      if (checked.items.some((i) => i.kind === "gold") && !isHeadAdmin(user)) {
        return NextResponse.json({ error: "Only the head administrator can give gold." }, { status: 403 });
      }
      drop = checked.items;
    }

    let stored: string = category;
    if (category === "CREW") {
      const mine = await crewCategory(userId);
      if (!mine) {
        return NextResponse.json({ error: "Join a crew to use the crew forum." }, { status: 403 });
      }
      stored = mine;
    }

    const topic = await prisma.forumTopic.create({
      data: {
        category: stored,
        title: title.trim(),
        body: body.trim(),
        authorId: user.player.id,
        ...(drop ? { gift: { create: { kind: drop[0].kind, key: drop[0].key ?? null, amount: drop[0].amount, items: JSON.parse(JSON.stringify(drop)) } } } : {})
      },
      include: {
        author: {
          select: { username: true }
        },
        posts: true,
        _count: {
          select: { posts: true }
        }
      }
    });

    return NextResponse.json(
      { topic },
      { status: 201 }
    );

  } catch (error) {
    console.error("Forum topic creation error:", error);

    return NextResponse.json(
      { error: "Unable to create topic." },
      { status: 500 }
    );
  }
}
