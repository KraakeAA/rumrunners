import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { fileGrave } from "@/lib/grave";

type Grave = {
  id: string | null;
  name: string;
  rank: string;
  diedAt: string;
  killedBy: string | null;
  city: string | null;
  picture: string | null;
  crewName: string | null;
  crewColor: string | null;
  // The crew's page, if that crew still exists.
  crewId: string | null;
  comments: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// With no search: everyone who died in the last week. With ?q=name: anyone, ever, whose name
// contains it. A name that has died more than once has a grave for each death.
export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 30);

    const viewer = await prisma.player.findUnique({ where: { userId }, select: { allowProfileImages: true } });
    const showPictures = viewer?.allowProfileImages !== false;

    const since = new Date(Date.now() - 8 * DAY_MS);
    const lifeWhere = q
      ? { username: { contains: q, mode: "insensitive" as const }, NOT: { username: { startsWith: "Test_" } } }
      : { diedAt: { gte: since }, NOT: { username: { startsWith: "Test_" } } };
    const deadWhere = q
      ? { health: { lte: 0 }, username: { contains: q, mode: "insensitive" as const }, NOT: { username: { startsWith: "Test_" } } }
      : { health: { lte: 0 }, OR: [{ diedAt: { gte: since } }, { diedAt: null }], NOT: { username: { startsWith: "Test_" } } };

    const [lives, dead] = await Promise.all([
      prisma.pastLife.findMany({ where: lifeWhere, orderBy: { diedAt: "desc" }, take: q ? 100 : 300 }),
      // Players who have just died and not yet seen their dead screen.
      prisma.player.findMany({
        where: deadWhere,
        select: {
          userId: true,
          username: true,
          rank: true,
          rankLevel: true,
          bornAt: true,
          diedAt: true,
          killedBy: true,
          currentCity: true,
          profilePictureUrl: true,
          crew: { select: { id: true, name: true, color: true } }
        },
        take: q ? 100 : 300
      })
    ]);

    const counts = lives.length
      ? await prisma.graveComment.groupBy({
          by: ["lifeId"],
          where: { lifeId: { in: lives.map((l) => l.id) } },
          _count: { _all: true }
        })
      : [];
    const countOf = new Map(counts.map((c) => [c.lifeId, c._count._all]));

    const cause = (k: string | null) => (k === "suicide" ? "suicide" : k ? "shot" : null);
    // Every death is its own grave, so a name that has died twice appears twice.
    const graves = new Map<string, Grave>();
    for (const l of lives) {
      graves.set(l.id, {
        id: l.id,
        name: l.username,
        rank: l.rank,
                diedAt: l.diedAt.toISOString(),
        killedBy: cause(l.killedBy),
        city: l.diedCity,
        picture: showPictures ? l.pictureUrl : null,
        crewName: l.crewName,
        crewColor: l.crewColor,
        crewId: null,
        comments: countOf.get(l.id) ?? 0
      });
    }
    for (const p of dead) {
      // A man who has just died gets his grave now, so it can be visited straight away.
      let lifeId: string | null = null;
      try {
        lifeId = await fileGrave(prisma, {
          userId: p.userId,
          username: p.username,
          rank: p.rank,
          rankLevel: p.rankLevel,
          diedAt: p.diedAt,
          killedBy: p.killedBy,
          currentCity: p.currentCity,
          profilePictureUrl: p.profilePictureUrl ?? null,
          bornAt: p.bornAt,
          crewName: p.crew?.name ?? null,
          crewColor: p.crew?.color ?? null
        });
      } catch (error) {
        console.error("Grave filing failed:", error);
      }
      if (lifeId && graves.has(lifeId)) continue;
      graves.set(lifeId ?? `dead:${p.userId}`, {
        id: lifeId,
        name: p.username,
        rank: p.rank,
        diedAt: (p.diedAt ?? new Date()).toISOString(),
        killedBy: cause(p.killedBy),
        city: p.currentCity,
        picture: showPictures ? p.profilePictureUrl : null,
        crewName: p.crew?.name ?? null,
        crewColor: p.crew?.color ?? null,
        crewId: p.crew?.id ?? null,
        comments: 0
      });
    }

    // Link each crest to its crew if that crew still exists.
    const crewNames = [...new Set([...graves.values()].filter((g) => g.crewName && !g.crewId).map((g) => g.crewName as string))];
    if (crewNames.length) {
      const crews = await prisma.crew.findMany({ where: { name: { in: crewNames } }, select: { id: true, name: true } });
      const idOf = new Map(crews.map((c) => [c.name, c.id]));
      for (const g of graves.values()) {
        if (g.crewName && !g.crewId) g.crewId = idOf.get(g.crewName) ?? null;
      }
    }

    const needle = q.toLowerCase();
    const list = [...graves.values()].sort((a, b) => {
      // In a search, an exact name comes first, then the most recent.
      if (needle) {
        const ea = a.name.toLowerCase() === needle ? 1 : 0;
        const eb = b.name.toLowerCase() === needle ? 1 : 0;
        if (ea !== eb) return eb - ea;
      }
      return b.diedAt.localeCompare(a.diedAt);
    });

    return NextResponse.json({ graves: list.slice(0, q ? 100 : 300) });
  } catch (error) {
    console.error("Graveyard load failed:", error);
    return NextResponse.json({ error: "The graveyard could not be reached." }, { status: 500 });
  }
}
