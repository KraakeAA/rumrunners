import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// How many chat lines from other people are newer than "since" (for the glowing chat tab). Blocked players are left out.
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ count: 0, mentions: 0 }, { status: 401 });

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true, crewId: true } });
  if (!me) return NextResponse.json({ count: 0, mentions: 0 }, { status: 404 });

  const since = new Date(new URL(req.url).searchParams.get("since") ?? "");
  if (Number.isNaN(since.getTime())) return NextResponse.json({ count: 0, mentions: 0 }, { headers: { "Cache-Control": "no-store" } });

  const blocks = await prisma.mailBlock.findMany({ where: { blockerId: me.id }, select: { blockedId: true } });
  const skip = [me.id, ...blocks.map((b) => b.blockedId)];

  const count = await prisma.chatMessage.count({
    where: { createdAt: { gt: since }, authorId: { notIn: skip }, crewId: null, dmKey: null },
    take: 20
  });

  // Lines that point at this player: an @ with their name, or a reply to one of their lines.
  const candidates = await prisma.chatMessage.findMany({
    where: {
      createdAt: { gt: since },
      authorId: { notIn: skip },
      crewId: null,
      dmKey: null,
      OR: [{ body: { contains: `@${me.username}`, mode: "insensitive" } }, { replyTo: { authorId: me.id } }]
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { body: true, replyTo: { select: { authorId: true } } }
  });
  const tag = new RegExp(`@${me.username}(?![A-Za-z0-9_])`, "i");
  const mentions = candidates.filter((c) => c.replyTo?.authorId === me.id || tag.test(c.body)).length;

  // The same for your own crew's private room: lines that point at you, newer than the last time you looked at it.
  let crewMentions = 0;
  let crewCount = 0;
  const crewSince = new Date(new URL(req.url).searchParams.get("crewSince") ?? "");
  if (me.crewId && !Number.isNaN(crewSince.getTime())) {
    crewCount = await prisma.chatMessage.count({
      where: { createdAt: { gt: crewSince }, authorId: { notIn: skip }, crewId: me.crewId },
      take: 20
    });
    const crewRows = await prisma.chatMessage.findMany({
      where: {
        createdAt: { gt: crewSince },
        authorId: { notIn: skip },
        crewId: me.crewId,
        OR: [{ body: { contains: `@${me.username}`, mode: "insensitive" } }, { replyTo: { authorId: me.id } }]
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { body: true, replyTo: { select: { authorId: true } } }
    });
    crewMentions = crewRows.filter((c) => c.replyTo?.authorId === me.id || tag.test(c.body)).length;
  }

  // Private lines from friends, newer than the last time the Friends tab was looked at.
  let friendsCount = 0;
  const friendsSince = new Date(new URL(req.url).searchParams.get("friendsSince") ?? "");
  if (!Number.isNaN(friendsSince.getTime())) {
    friendsCount = await prisma.chatMessage.count({
      where: { createdAt: { gt: friendsSince }, authorId: { notIn: skip }, dmKey: { contains: me.id } },
      take: 20
    });
  }

  return NextResponse.json({ count: Math.min(count, 20), mentions, crewMentions, crewCount: Math.min(crewCount, 20), friendsCount: Math.min(friendsCount, 20) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
