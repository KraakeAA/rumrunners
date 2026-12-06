import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

export type DyingMan = {
  userId: string;
  username: string;
  rank: string;
  rankLevel: number;
  diedAt: Date | null;
  killedBy: string | null;
  currentCity: string | null;
  profilePictureUrl: string | null;
  bornAt: Date | null;
  crewName: string | null;
  crewColor: string | null;
};

// Every death gets its own grave, even for a name that has died before. A death is one name at one moment,
// so a grave is found by name and time of death. Safe to call again and again: it never makes a second grave
// for the same death. Returns the grave's id.
export async function fileGrave(db: Db, p: DyingMan, lastWords?: string | null): Promise<string> {
  const words = lastWords === undefined ? {} : { lastWords: lastWords || null };

  if (p.diedAt) {
    const found = await db.pastLife.findFirst({
      where: { username: p.username, diedAt: p.diedAt },
      select: { id: true }
    });
    if (found) {
      if (lastWords !== undefined) await db.pastLife.update({ where: { id: found.id }, data: words });
      return found.id;
    }
  } else {
    // An old death with no time on record: use his latest grave if it is still open.
    const latest = await db.pastLife.findFirst({
      where: { username: p.username },
      orderBy: { diedAt: "desc" },
      select: { id: true, revivedAt: true }
    });
    if (latest && !latest.revivedAt) {
      if (lastWords !== undefined) await db.pastLife.update({ where: { id: latest.id }, data: words });
      return latest.id;
    }
  }

  const made = await db.pastLife.create({
    data: {
      userId: p.userId,
      username: p.username,
      rank: p.rank,
      rankLevel: p.rankLevel,
      diedAt: p.diedAt ?? new Date(),
      killedBy: p.killedBy,
      diedCity: p.currentCity,
      pictureUrl: p.profilePictureUrl,
      bornAt: p.bornAt,
      crewName: p.crewName,
      crewColor: p.crewColor,
      ...words
    },
    select: { id: true }
  });
  return made.id;
}
