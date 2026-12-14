import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type GameStats = {
  // Bumped when the shape changes, so an old saved copy is worked out again.
  v: 3;
  takenAt: string;
  players: { total: number; alive: number; dead: number };
  site: { peakOnline: number; online24h: number; registered24h: number; deaths24h: number };
  money: { cash: number; bank: number; crewBanks: number; casinoChips: number; total: number };
  crimes: { crimes: number; cars: number; organised: number; total: number };
  busts: { won: number; failed: number; bestStreak: number; worstStreak: number };
  booze: { bought: number; sold: number };
  messages: number;
  bullets: { onHand: number; factories: number; total: number };
};

// Admins and staff (moderators and help desk) are not counted in any statistic.
export const notStaff: Prisma.PlayerWhereInput = {
  NOT: { user: { is: { OR: [{ isAdmin: true }, { staffRole: { in: ["MODERATOR", "HELPER"] } }] } } }
};

// The Setting that holds when the game was last reset. Nothing from before it is counted.
export const STATS_RESET_KEY = "statsResetAt";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ONLINE_MS = 5 * 60 * 1000;

// The statistics are worked out at most once an hour. Anyone asking in between gets
// the saved copy. fresh = true works them out now (used straight after a reset or a money wipe).
export async function getGameStats(fresh = false): Promise<GameStats> {
  const latest = await prisma.statSnapshot.findFirst({ orderBy: { takenAt: "desc" } });
  const saved = latest ? (latest.data as unknown as Partial<GameStats>) : null;
  if (!fresh && latest && saved?.v === 3 && Date.now() - latest.takenAt.getTime() < HOUR) {
    return latest.data as unknown as GameStats;
  }

  const now = Date.now();
  // "In the last 24 hours" never reaches back past the last reset, so everything starts from 0 after one.
  const resetRow = await prisma.setting.findUnique({ where: { key: STATS_RESET_KEY } });
  const resetAt = resetRow ? new Date(resetRow.value) : null;
  const resetMs = resetAt && !Number.isNaN(resetAt.getTime()) ? resetAt.getTime() : 0;
  const since = new Date(Math.max(now - DAY, resetMs));
  const afterReset = resetMs > 0 ? { createdAt: { gte: new Date(resetMs) } } : {};
  // Staff accounts, for the tables that only hold an account id (the Graveyard).
  const staffUsers = await prisma.user.findMany({
    where: { OR: [{ isAdmin: true }, { staffRole: { in: ["MODERATOR", "HELPER"] } }] },
    select: { id: true }
  });
  const staffIds = staffUsers.map((u) => u.id);

  const [
    total,
    alive,
    onlineNow,
    online24h,
    registered24h,
    sums,
    bustSums,
    crewSums,
    chipSums,
    factorySums,
    crimeGroups,
    retired,
    topics,
    posts,
    lifeDeaths,
    freshDead
  ] = await Promise.all([
    prisma.player.count({ where: notStaff }),
    prisma.player.count({ where: { ...notStaff, health: { gt: 0 } } }),
    prisma.player.count({ where: { ...notStaff, updatedAt: { gte: new Date(now - ONLINE_MS) } } }),
    prisma.player.count({ where: { ...notStaff, updatedAt: { gte: since } } }),
    prisma.player.count({ where: { ...notStaff, createdAt: { gte: since } } }),
    prisma.player.aggregate({
      where: { ...notStaff, health: { gt: 0 } },
      _sum: { money: true, bank: true, bullets: true, theftWins: true, ocsLed: true, boozeBought: true, boozeSold: true }
    }),
    prisma.player.aggregate({
      where: notStaff,
      _sum: { bustWins: true, bustFails: true },
      _max: { bustBest: true },
      _min: { bustWorst: true }
    }),
    prisma.crew.aggregate({ where: { leader: { is: notStaff } }, _sum: { bank: true } }),
    prisma.casino.aggregate({ where: { OR: [{ ownerId: null }, { owner: { is: notStaff } }] }, _sum: { chips: true } }),
    prisma.bulletFactory.aggregate({ where: { OR: [{ ownerId: null }, { owner: { is: notStaff } }] }, _sum: { stock: true } }),
    prisma.crimeLog.groupBy({ by: ["success"], where: { player: { is: notStaff } }, _count: { _all: true } }),
    prisma.statRetired.findUnique({ where: { id: "retired" } }),
    // Forum topics and replies by players (not staff), since the last reset.
    prisma.forumTopic.count({ where: { ...afterReset, author: { is: notStaff } } }),
    prisma.forumPost.count({ where: { ...afterReset, author: { is: notStaff } } }),
    prisma.pastLife.findMany({ where: { diedAt: { gte: since }, ...(staffIds.length ? { userId: { notIn: staffIds } } : {}) }, select: { username: true } }),
    prisma.player.findMany({ where: { ...notStaff, health: { lte: 0 }, diedAt: { gte: since } }, select: { username: true } })
  ]);

  let crimeTotal = retired?.crimesTotal ?? 0;
  for (const g of crimeGroups) crimeTotal += g._count._all;

  const cars = (sums._sum.theftWins ?? 0) + (retired?.theftWins ?? 0);
  const organised = (sums._sum.ocsLed ?? 0) + (retired?.ocsLed ?? 0);

  const deadNames = new Set<string>();
  for (const l of lifeDeaths) deadNames.add(l.username.toLowerCase());
  for (const p of freshDead) deadNames.add(p.username.toLowerCase());

  const cash = sums._sum.money ?? 0;
  const bank = sums._sum.bank ?? 0;
  const crewBanks = crewSums._sum.bank ?? 0;
  const casinoChips = chipSums._sum.chips ?? 0;
  const onHand = sums._sum.bullets ?? 0;
  const factories = factorySums._sum.stock ?? 0;

  const stats: GameStats = {
    v: 3,
    takenAt: new Date(now).toISOString(),
    players: { total, alive, dead: total - alive },
    site: {
      peakOnline: Math.max(saved?.site?.peakOnline ?? 0, onlineNow),
      online24h,
      registered24h,
      deaths24h: deadNames.size
    },
    money: { cash, bank, crewBanks, casinoChips, total: cash + bank + crewBanks + casinoChips },
    crimes: { crimes: crimeTotal, cars, organised, total: crimeTotal + cars + organised },
    busts: {
      won: bustSums._sum.bustWins ?? 0,
      failed: bustSums._sum.bustFails ?? 0,
      bestStreak: bustSums._max.bustBest ?? 0,
      worstStreak: bustSums._min.bustWorst ?? 0
    },
    booze: { bought: sums._sum.boozeBought ?? 0, sold: (sums._sum.boozeSold ?? 0) + (retired?.boozeSold ?? 0) },
    messages: topics + posts,
    bullets: { onHand, factories, total: onHand + factories }
  };

  await prisma.statSnapshot.create({ data: { data: stats as unknown as Prisma.InputJsonValue } });
  // Old snapshots are only kept for a fortnight.
  await prisma.statSnapshot.deleteMany({ where: { takenAt: { lt: new Date(now - 14 * DAY) } } });
  return stats;
}
