import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

type Grave = {
  name: string;
  rank: string;
  diedAt: string;
  killedBy: string | null;
  revived: boolean;
  city: string | null;
  picture: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// With no search: everyone who died in the last week. With ?q=name: anyone, ever, whose name
// contains it. A name that has been revived and died again shows its latest grave.
export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 30);

    const viewer = await prisma.player.findUnique({ where: { userId }, select: { allowProfileImages: true } });
    const showPictures = viewer?.allowProfileImages !== false;

    const since = new Date(Date.now() - 8 * DAY_MS);
    const lifeWhere = q
      ? { username: { contains: q, mode: "insensitive" as const } }
      : { diedAt: { gte: since } };
    const deadWhere = q
      ? { health: { lte: 0 }, username: { contains: q, mode: "insensitive" as const } }
      : { health: { lte: 0 }, OR: [{ diedAt: { gte: since } }, { diedAt: null }] };

    const [lives, dead] = await Promise.all([
      prisma.pastLife.findMany({ where: lifeWhere, orderBy: { diedAt: "desc" }, take: q ? 40 : 300 }),
      // Players who have just died and not yet seen their dead screen.
      prisma.player.findMany({
        where: deadWhere,
        select: {
          username: true,
          rank: true,
          diedAt: true,
          killedBy: true,
          currentCity: true,
          profilePictureUrl: true
        },
        take: q ? 40 : 300
      })
    ]);

    const cause = (k: string | null) => (k === "suicide" ? "suicide" : k ? "shot" : null);
    const graves = new Map<string, Grave>();
    for (const l of lives) {
      graves.set(l.username.toLowerCase(), {
        name: l.username,
        rank: l.rank,
        diedAt: l.diedAt.toISOString(),
        killedBy: cause(l.killedBy),
        revived: l.revivedAt !== null,
        city: l.diedCity,
        picture: showPictures ? l.pictureUrl : null
      });
    }
    for (const p of dead) {
      const key = p.username.toLowerCase();
      if (!graves.has(key)) {
        graves.set(key, {
          name: p.username,
          rank: p.rank,
          diedAt: (p.diedAt ?? new Date()).toISOString(),
          killedBy: cause(p.killedBy),
          revived: false,
          city: p.currentCity,
          picture: showPictures ? p.profilePictureUrl : null
        });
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

    return NextResponse.json({ graves: list.slice(0, q ? 40 : 300) });
  } catch (error) {
    console.error("Graveyard load failed:", error);
    return NextResponse.json({ error: "The graveyard could not be reached." }, { status: 500 });
  }
}
