import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// How many chat lines from other people are newer than "since" (for the glowing chat tab). Blocked players are left out.
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ count: 0, mentions: 0 }, { status: 401 });

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });
  if (!me) return NextResponse.json({ count: 0, mentions: 0 }, { status: 404 });

  const since = new Date(new URL(req.url).searchParams.get("since") ?? "");
  if (Number.isNaN(since.getTime())) return NextResponse.json({ count: 0, mentions: 0 }, { headers: { "Cache-Control": "no-store" } });

  const blocks = await prisma.mailBlock.findMany({ where: { blockerId: me.id }, select: { blockedId: true } });
  const skip = [me.id, ...blocks.map((b) => b.blockedId)];

  const count = await prisma.chatMessage.count({
    where: { createdAt: { gt: since }, authorId: { notIn: skip } },
    take: 20
  });

  // Lines that point at this player: an @ with their name, or a reply to one of their lines.
  const candidates = await prisma.chatMessage.findMany({
    where: {
      createdAt: { gt: since },
      authorId: { notIn: skip },
      OR: [{ body: { contains: `@${me.username}`, mode: "insensitive" } }, { replyTo: { authorId: me.id } }]
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { body: true, replyTo: { select: { authorId: true } } }
  });
  const tag = new RegExp(`@${me.username}(?![A-Za-z0-9_])`, "i");
  const mentions = candidates.filter((c) => c.replyTo?.authorId === me.id || tag.test(c.body)).length;

  return NextResponse.json({ count: Math.min(count, 20), mentions }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
