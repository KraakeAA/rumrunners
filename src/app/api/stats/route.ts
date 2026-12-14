import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { getGameStats, notStaff } from "@/lib/gamestats";
import { isHeadAdmin } from "@/lib/staff";
import { rankForLevel } from "@/lib/ranks";

// Levels above the top rank all count as the top rank, so groups with the same name are added together.
function mergedRanks(groups: { rankLevel: number; _count: { _all: number } }[]) {
  const out: { rank: string; players: number }[] = [];
  for (const g of groups) {
    const rank = rankForLevel(g.rankLevel);
    const row = out.find((r) => r.rank === rank);
    if (row) row.players += g._count._all;
    else out.push({ rank, players: g._count._all });
  }
  return out;
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  // Each part is loaded on its own: if one fails it comes back empty and the rest of the page still shows.
  const part = <T,>(label: string, work: Promise<T>, fallback: T) =>
    work.catch((error) => {
      console.error(`Statistics page: ${label} failed:`, error);
      return fallback;
    });

  const [stats, viewer, crews, rankGroups, busters] = await Promise.all([
    getGameStats(),
    part("viewer", prisma.player.findUnique({ where: { userId }, select: { allowProfileImages: true } }), null),
    // Crews are listed live so a new one can be clicked straight away.
    part(
      "crews",
      prisma.crew.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, color: true, leader: { select: { username: true, user: { select: { isAdmin: true, staffRole: true } } } } }
      }),
      []
    ),
    part(
      "ranks",
      prisma.player.groupBy({
        by: ["rankLevel"],
        // Staff are left out of the rank count, the same as every other statistic.
        where: { ...notStaff, health: { gt: 0 } },
        _count: { _all: true },
        orderBy: { rankLevel: "desc" }
      }),
      []
    ),
    part(
      "top busters",
      prisma.player.findMany({
        where: { ...notStaff, bustWins: { gt: 0 } },
        orderBy: { bustWins: "desc" },
        take: 10,
        select: { username: true, bustWins: true, bustFails: true, profilePictureUrl: true }
      }),
      []
    )
  ]);

  const showPictures = viewer?.allowProfileImages !== false;

  return NextResponse.json({
    ...stats,
    // The head administrator's crew is listed too, but has its own Staff slot and doesn't use up one of the 10 places.
    crews: crews.map((c) => ({ id: c.id, name: c.name, color: c.color, leader: c.leader.username, counted: !isHeadAdmin(c.leader.user) })),
    // The name comes from the level, so an old saved rank name can never show up twice.
    ranks: mergedRanks(rankGroups),
    topBusters: busters.map((b) => ({
      username: b.username,
      busts: b.bustWins,
      success: b.bustWins + b.bustFails > 0 ? (b.bustWins / (b.bustWins + b.bustFails)) * 100 : 0,
      picture: showPictures ? b.profilePictureUrl : null
    }))
  });
}
