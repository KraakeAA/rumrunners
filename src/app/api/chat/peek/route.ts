import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// How many chat lines from other people are newer than "since" (for the glowing chat tab). Blocked players are left out.
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ count: 0 }, { status: 401 });

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ count: 0 }, { status: 404 });

  const since = new Date(new URL(req.url).searchParams.get("since") ?? "");
  if (Number.isNaN(since.getTime())) return NextResponse.json({ count: 0 }, { headers: { "Cache-Control": "no-store" } });

  const blocks = await prisma.mailBlock.findMany({ where: { blockerId: me.id }, select: { blockedId: true } });
  const skip = [me.id, ...blocks.map((b) => b.blockedId)];

  const count = await prisma.chatMessage.count({
    where: { createdAt: { gt: since }, authorId: { notIn: skip } },
    take: 20
  });

  return NextResponse.json({ count: Math.min(count, 20) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
