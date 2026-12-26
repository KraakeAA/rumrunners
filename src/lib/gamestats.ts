import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { STAFF_ONLY_CASINO_CITIES } from "@/lib/staff";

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
const STAFF_USER: Prisma.UserWhereInput = { OR: [{ isAdmin: true }, { staffRole: { in: ["MODERATOR", "HELPER"] } }] };
// Written without NOT on purpose: in the database "NOT (staffRole IN ...)" is never true for an empty staffRole,
// so a NOT filter quietly left out every ordinary player (and the statistics showed 0).
export const notStaff: Prisma.PlayerWhereInput = {
  user: { is: { isAdmin: false, email: { not: { endsWith: "@dummy.invalid" } }, OR: [{ staffRole: null }, { staffRole: { notIn: ["MODERATOR", "HELPER"] } }] } }
};

// The Setting that holds when the game was last reset. Nothing from before it is counted.
export const STATS_RESET_KEY = "statsResetAt";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ONLINE_MS = 5 * 60 * 1000;

// One piece of the statistics. If it fails, that figure shows 0 and the rest of the page still works.
async function safe<T, F>(label: string, work: Promise<T>, fallback: F): Promise<T | F> {
  try {
    return await work;
  } catch (error) {
    console.error(`Game statistics: ${label} failed:`, error);
    return fallback;
  }
}

async function resetTime(): Promise<number> {
  const row = await safe("reset time", prisma.setting.findUnique({ where: { key: STATS_RESET_KEY } }), null);
  const at = row ? new Date(row.value).getTime() : 0;
  return Number.isFinite(at) ? at : 0;
}

// Only one count runs at a time; anyone else who needs one waits for the same count.
let running: Promise<GameStats> | null = null;

// The figures are counted again on the hour, every hour, by the clock in src/instrumentation.ts, with
// refreshStatsIfDue (below) as a backup that runs whenever players are online.
// The statistics page never waits for a count: it is given the last saved figures straight away. If those are
// somehow over an hour old (the server was asleep, say), a new count is started in the background for the next person.
// The very first time (nothing saved yet), and with fresh = true (the hourly clock, a reset or a money wipe),
// the count is done there and then.
export async function getGameStats(fresh = false): Promise<GameStats> {
  const latest = await safe("saved copy", prisma.statSnapshot.findFirst({ orderBy: { takenAt: "desc" } }), null);
  const saved = latest ? (latest.data as unknown as Partial<GameStats>) : null;
  const usable = latest && saved?.v === 3 ? (latest.data as unknown as GameStats) : null;

  if (fresh) return compute(saved);
  if (usable && latest) {
    if (Date.now() - latest.takenAt.getTime() >= HOUR && !running) {
      running = compute(saved).finally(() => {
        running = null;
      });
      running.catch(() => {});
    }
    return usable;
  }
  if (!running) {
    running = compute(saved).finally(() => {
      running = null;
    });
  }
  return running;
}

// The backup to the hourly clock: called every time a player's game checks in (api/presence). If this hour's
// count hasn't been done yet, it is done now, so the figures stay hourly on any host whenever anyone is playing.
// It asks the database at most once a minute, and nothing at all once this hour is known to be done.
// force = true (the outside hourly ping, api/stats/refresh) skips the once-a-minute limit.
let checkedAt = 0;
let doneHour = -1;
export async function refreshStatsIfDue(force = false): Promise<void> {
  const now = Date.now();
  const hour = Math.floor(now / HOUR);
  if (hour === doneHour || running || (!force && now - checkedAt < 60_000)) return;
  checkedAt = now;
  const latest = await safe("hourly check", prisma.statSnapshot.findFirst({ orderBy: { takenAt: "desc" }, select: { takenAt: true } }), null);
  if (latest && Math.floor(latest.takenAt.getTime() / HOUR) === hour) {
    doneHour = hour; // already counted this hour (by the clock, or by someone opening the page)
    return;
  }
  if (running) return;
  doneHour = hour;
  running = getGameStats(true).finally(() => {
    running = null;
  });
  await running.catch((error) => console.error("Hourly statistics update failed:", error));
}

async function compute(saved: Partial<GameStats> | null): Promise<GameStats> {
  const now = Date.now();
  // "In the last 24 hours" never reaches back past the last reset, so everything starts from 0 after one.
  const resetMs = await resetTime();
  const since = new Date(Math.max(now - DAY, resetMs));
  const afterReset = resetMs > 0 ? { createdAt: { gte: new Date(resetMs) } } : {};

  // Staff accounts and their characters, so they can be left out cheaply.
  const staffUsers = await safe("staff accounts", prisma.user.findMany({ where: STAFF_USER, select: { id: true } }), []);
  const staffIds = staffUsers.map((u) => u.id);
  const staffPlayers = await safe(
    "staff players",
    staffIds.length ? prisma.player.findMany({ where: { userId: { in: staffIds } }, select: { id: true } }) : Promise.resolve([]),
    []
  );
  const staffPlayerIds = staffPlayers.map((p) => p.id);
  const notStaffPlayer = staffPlayerIds.length ? { playerId: { notIn: staffPlayerIds } } : {};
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
    crimeCount,
    retired,
    topics,
    posts,
    lifeDeaths,
    freshDead
  ] = await Promise.all([
    safe("players", prisma.player.count({ where: notStaff }), 0),
    safe("alive", prisma.player.count({ where: { ...notStaff, health: { gt: 0 } } }), 0),
    safe("online now", prisma.player.count({ where: { ...notStaff, health: { gt: 0 }, updatedAt: { gte: new Date(now - ONLINE_MS) } } }), 0),
    safe("online 24h", prisma.player.count({ where: { ...notStaff, updatedAt: { gte: since } } }), 0),
    safe("registered 24h", prisma.player.count({ where: { ...notStaff, createdAt: { gte: since } } }), 0),
    safe(
      "money and totals",
      prisma.player.aggregate({
        where: { ...notStaff, health: { gt: 0 } },
        _sum: { money: true, bank: true, bullets: true, theftWins: true, ocsLed: true, boozeBought: true, boozeSold: true }
      }),
      null
    ),
    safe(
      "busts",
      prisma.player.aggregate({
        where: notStaff,
        _sum: { bustWins: true, bustFails: true },
        _max: { bustBest: true },
        _min: { bustWorst: true }
      }),
      null
    ),
    safe("crew banks", prisma.crew.aggregate({ where: { leader: { is: notStaff } }, _sum: { bank: true } }), null),
    safe(
      "casino chips",
      // The staff-run casinos (Glasgow) are never counted, whoever owns them.
      prisma.casino.aggregate({
        where: { city: { notIn: STAFF_ONLY_CASINO_CITIES }, OR: [{ ownerId: null }, { owner: { is: notStaff } }] },
        _sum: { chips: true }
      }),
      null
    ),
    safe(
      "factory stock",
      prisma.bulletFactory.aggregate({ where: { OR: [{ ownerId: null }, { owner: { is: notStaff } }] }, _sum: { stock: true } }),
      null
    ),
    // Every crime by a player (not staff). Counted straight off the crime log, without joining other tables.
    safe("crimes", prisma.crimeLog.count({ where: notStaffPlayer }), 0),
    safe("retired lives", prisma.statRetired.findUnique({ where: { id: "retired" } }), null),
    // Forum topics and replies by players (not staff), since the last reset.
    safe("forum topics", prisma.forumTopic.count({ where: { ...afterReset, author: { is: notStaff } } }), 0),
    safe("forum replies", prisma.forumPost.count({ where: { ...afterReset, author: { is: notStaff } } }), 0),
    safe(
      "graveyard",
      prisma.pastLife.findMany({ where: { diedAt: { gte: since }, ...(staffIds.length ? { userId: { notIn: staffIds } } : {}) }, select: { username: true } }),
      []
    ),
    safe("dead now", prisma.player.findMany({ where: { ...notStaff, health: { lte: 0 }, diedAt: { gte: since } }, select: { username: true } }), [])
  ]);

  const num = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

  const crimeTotal = num(crimeCount) + num(retired?.crimesTotal);
  const cars = num(sums?._sum.theftWins) + num(retired?.theftWins);
  const organised = num(sums?._sum.ocsLed) + num(retired?.ocsLed);

  const deadNames = new Set<string>();
  for (const l of lifeDeaths) deadNames.add(l.username.toLowerCase());
  for (const p of freshDead) deadNames.add(p.username.toLowerCase());

  const cash = num(sums?._sum.money);
  const bank = num(sums?._sum.bank);
  const crewBanks = num(crewSums?._sum.bank);
  const casinoChips = num(chipSums?._sum.chips);
  const onHand = num(sums?._sum.bullets);
  const factories = num(factorySums?._sum.stock);

  const stats: GameStats = {
    v: 3,
    takenAt: new Date(now).toISOString(),
    players: { total, alive, dead: Math.max(0, total - alive) },
    site: {
      // The busiest moment since the last reset (a reset throws the old saved copies away, so this starts again).
      peakOnline: Math.max(num(saved?.site?.peakOnline), onlineNow),
      online24h,
      registered24h,
      deaths24h: deadNames.size
    },
    money: { cash, bank, crewBanks, casinoChips, total: cash + bank + crewBanks + casinoChips },
        crimes: { crimes: crimeTotal, cars, organised, total: crimeTotal + cars + organised },
    busts: {
      won: num(bustSums?._sum.bustWins),
      failed: num(bustSums?._sum.bustFails),
      bestStreak: num(bustSums?._max.bustBest),
      worstStreak: num(bustSums?._min.bustWorst)
    },
    booze: { bought: num(sums?._sum.boozeBought), sold: num(sums?._sum.boozeSold) + num(retired?.boozeSold) },
    messages: topics + posts,
    bullets: { onHand, factories, total: onHand + factories }
  };

  // If the game was reset while this count was running, these figures are from before it: don't save them.
  if ((await resetTime()) === resetMs) {
    await safe("save", prisma.statSnapshot.create({ data: { data: stats as unknown as Prisma.InputJsonValue } }), null);
    // Old snapshots are only kept for a fortnight.
    await safe("tidy", prisma.statSnapshot.deleteMany({ where: { takenAt: { lt: new Date(now - 14 * DAY) } } }), null);
  }
  return stats;
}
