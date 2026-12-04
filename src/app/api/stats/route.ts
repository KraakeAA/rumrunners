import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { getGameStats } from "@/lib/gamestats";
import { findByType } from "@/lib/store";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const [stats, viewer, crews, rankGroups, busters, items] = await Promise.all([
    getGameStats(),
    prisma.player.findUnique({ where: { userId }, select: { allowProfileImages: true } }),
    // Crews are listed live so a new one can be clicked straight away.
    prisma.crew.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, leader: { select: { username: true } } }
    }),
    prisma.player.groupBy({
      by: ["rank", "rankLevel"],
      where: { health: { gt: 0 } },
      _count: { _all: true },
      orderBy: { rankLevel: "desc" }
    }),
    prisma.player.findMany({
      where: { bustWins: { gt: 0 } },
      orderBy: { bustWins: "desc" },
      take: 10,
      select: { username: true, bustWins: true, bustFails: true, profilePictureUrl: true }
    }),
    prisma.inventoryItem.groupBy({
      by: ["itemType"],
      _sum: { quantity: true },
      _max: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 10
    })
  ]);

  const showPictures = viewer?.allowProfileImages !== false;

  return NextResponse.json({
    ...stats,
    crews: crews.map((c) => ({ id: c.id, name: c.name, color: c.color, leader: c.leader.username })),
    ranks: rankGroups.map((g) => ({ rank: g.rank, players: g._count._all })),
    topBusters: busters.map((b) => ({
      username: b.username,
      busts: b.bustWins,
      success: b.bustWins + b.bustFails > 0 ? (b.bustWins / (b.bustWins + b.bustFails)) * 100 : 0,
      picture: showPictures ? b.profilePictureUrl : null
    })),
    items: items.map((i) => ({
      name: findByType(i.itemType)?.name ?? i.itemType,
      total: i._sum.quantity ?? 0,
      mostCarried: i._max.quantity ?? 0
    }))
  });
}
