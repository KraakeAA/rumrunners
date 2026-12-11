import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { getGameStats } from "@/lib/gamestats";
import { staffLevel } from "@/lib/staff";
import { rankForLevel } from "@/lib/ranks";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const [stats, viewer, crews, rankGroups, busters] = await Promise.all([
    getGameStats(),
    prisma.player.findUnique({ where: { userId }, select: { allowProfileImages: true } }),
    // Crews are listed live so a new one can be clicked straight away.
    prisma.crew.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, leader: { select: { username: true, user: { select: { isAdmin: true, staffRole: true } } } } }
    }),
    prisma.player.groupBy({
      by: ["rankLevel"],
      where: { health: { gt: 0 } },
      _count: { _all: true },
      orderBy: { rankLevel: "desc" }
    }),
    prisma.player.findMany({
      where: { bustWins: { gt: 0 } },
      orderBy: { bustWins: "desc" },
      take: 10,
      select: { username: true, bustWins: true, bustFails: true, profilePictureUrl: true }
    })
  ]);

  const showPictures = viewer?.allowProfileImages !== false;

  return NextResponse.json({
    ...stats,
    // Crews run by staff are listed but don't use up one of the 10 places.
    crews: crews.map((c) => ({ id: c.id, name: c.name, color: c.color, leader: c.leader.username, counted: staffLevel(c.leader.user) < 1 })),
    // The name comes from the level, so an old saved rank name can never show up twice.
    ranks: rankGroups.map((g) => ({ rank: rankForLevel(g.rankLevel), players: g._count._all })),
    topBusters: busters.map((b) => ({
      username: b.username,
      busts: b.bustWins,
      success: b.bustWins + b.bustFails > 0 ? (b.bustWins / (b.bustWins + b.bustFails)) * 100 : 0,
      picture: showPictures ? b.profilePictureUrl : null
    }))
  });
}
