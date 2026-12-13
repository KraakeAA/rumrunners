import { prisma } from "@/lib/prisma";
import { matchOdds, type TeamForm } from "@/lib/sportsbook";

// Football fixtures and results from football-data.org (free plan), kept in our own database.
// Needs FOOTBALL_DATA_KEY. It is only asked every so often, whoever is playing, so the free limit is never touched.

const API = "https://api.football-data.org/v4";
const FIXTURES_EVERY_MS = 15 * 60 * 1000;
const STANDINGS_EVERY_MS = 12 * 60 * 60 * 1000;
const MAX_STANDINGS_PER_SYNC = 5;
const OPEN_STATUSES = ["SCHEDULED", "TIMED"];

type Standings = Record<string, TeamForm>;

type ApiMatch = {
  id: number;
  utcDate: string;
  status: string;
  competition?: { code?: string; name?: string };
  homeTeam?: { id?: number; name?: string; shortName?: string };
  awayTeam?: { id?: number; name?: string; shortName?: string };
  score?: {
    fullTime?: { home: number | null; away: number | null };
    regularTime?: { home: number | null; away: number | null };
  };
};

async function getJson(path: string, key: string): Promise<unknown> {
  const response = await fetch(`${API}${path}`, {
    headers: { "X-Auth-Token": key },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`football-data ${response.status} for ${path}`);
  return response.json();
}

const day = (d: Date) => d.toISOString().slice(0, 10);

// Takes the right to refresh a feed. Only one request at a time gets it, so the feed is never asked twice at once.
async function claim(syncKey: string, everyMs: number): Promise<Date | null> {
  const now = new Date();
  await prisma.sportsSync.createMany({ data: [{ key: syncKey, fetchedAt: new Date(0) }], skipDuplicates: true });
  const taken = await prisma.sportsSync.updateMany({
    where: { key: syncKey, fetchedAt: { lt: new Date(now.getTime() - everyMs) } },
    data: { fetchedAt: now }
  });
  return taken.count === 1 ? now : null;
}

async function loadStandings(): Promise<Record<string, Standings>> {
  const rows = await prisma.sportsSync.findMany({ where: { key: { startsWith: "standings:" } } });
  const out: Record<string, Standings> = {};
  for (const r of rows) if (r.data && typeof r.data === "object") out[r.key.slice("standings:".length)] = r.data as Standings;
  return out;
}

async function pullFixtures(key: string) {
  const from = new Date(Date.now() - 24 * 3600 * 1000);
  const to = new Date(Date.now() + 8 * 24 * 3600 * 1000);
  const data = (await getJson(`/matches?dateFrom=${day(from)}&dateTo=${day(to)}`, key)) as { matches?: ApiMatch[] };
  const matches = Array.isArray(data.matches) ? data.matches : [];
  const standings = await loadStandings();
  const now = Date.now();

  const writes = [];
  for (const m of matches) {
    if (!m || !m.id || !m.homeTeam?.name || !m.awayTeam?.name || !m.utcDate) continue;
    const comp = m.competition?.code || "";
    const table = standings[comp] ?? {};
    const odds = matchOdds(table[String(m.homeTeam.id)], table[String(m.awayTeam.id)]);
    // The 90 minute score decides the bet. fullTime can include extra time, so regularTime is used when it is there.
    const s = m.score?.regularTime && m.score.regularTime.home !== null ? m.score.regularTime : m.score?.fullTime;
    const kickoff = new Date(m.utcDate);
    const priceable = OPEN_STATUSES.includes(m.status) && kickoff.getTime() > now;
    const base = {
      comp,
      compName: m.competition?.name || comp,
      home: m.homeTeam.shortName || m.homeTeam.name,
      away: m.awayTeam.shortName || m.awayTeam.name,
      kickoff,
      status: m.status,
      homeGoals: s?.home ?? null,
      awayGoals: s?.away ?? null
    };
    writes.push(
      prisma.sportsMatch.upsert({
        where: { id: String(m.id) },
        create: { id: String(m.id), ...base, oddsHome: odds.home, oddsDraw: odds.draw, oddsAway: odds.away },
        update: priceable ? { ...base, oddsHome: odds.home, oddsDraw: odds.draw, oddsAway: odds.away } : base
      })
    );
  }
  if (writes.length) await prisma.$transaction(writes);
}

// Table records, used to price matches. A few leagues at a time, because the free plan allows 10 requests a minute.
async function pullStandings(key: string) {
  const upcoming = await prisma.sportsMatch.findMany({
    where: { settled: false, kickoff: { gt: new Date() } },
    select: { comp: true },
    distinct: ["comp"]
  });
  let done = 0;
  for (const { comp } of upcoming) {
    if (!comp || done >= MAX_STANDINGS_PER_SYNC) break;
    if (!(await claim(`standings:${comp}`, STANDINGS_EVERY_MS))) continue;
    done++;
    try {
      const data = (await getJson(`/competitions/${encodeURIComponent(comp)}/standings`, key)) as {
        standings?: { type?: string; table?: { team?: { id?: number }; playedGames?: number; points?: number; goalsFor?: number; goalsAgainst?: number }[] }[];
      };
      const out: Standings = {};
      for (const st of data.standings ?? []) {
        if (st.type && st.type !== "TOTAL") continue;
        for (const row of st.table ?? []) {
          if (row.team?.id === undefined) continue;
          out[String(row.team.id)] = [row.playedGames ?? 0, row.points ?? 0, row.goalsFor ?? 0, row.goalsAgainst ?? 0];
        }
      }
      await prisma.sportsSync.update({ where: { key: `standings:${comp}` }, data: { data: out } });
    } catch (error) {
      console.error("sports standings failed:", error);
      // Try again in about an hour rather than at once.
      await prisma.sportsSync.update({
        where: { key: `standings:${comp}` },
        data: { fetchedAt: new Date(Date.now() - STANDINGS_EVERY_MS + 3600 * 1000) }
      });
    }
  }
}

// Pays the winners of every finished match, and gives the stakes back on a match that was called off.
export async function settleMatches() {
  const due = await prisma.sportsMatch.findMany({
    where: {
      settled: false,
      OR: [
        { status: { in: ["FINISHED", "AWARDED"] }, homeGoals: { not: null }, awayGoals: { not: null } },
        { status: "CANCELLED" },
        { kickoff: { lt: new Date(Date.now() - 8 * 24 * 3600 * 1000) } }
      ]
    },
    take: 40
  });

  for (const m of due) {
    try {
      await prisma.$transaction(async (tx) => {
        const claimed = await tx.sportsMatch.updateMany({ where: { id: m.id, settled: false }, data: { settled: true } });
        if (claimed.count !== 1) return;
        const known = (m.status === "FINISHED" || m.status === "AWARDED") && m.homeGoals !== null && m.awayGoals !== null;
        const result = !known ? null : m.homeGoals! > m.awayGoals! ? "home" : m.homeGoals! < m.awayGoals! ? "away" : "draw";
        const title = `${m.home} v ${m.away}`;
        const bets = await tx.sportsBet.findMany({ where: { matchId: m.id, status: "open" } });
        for (const bet of bets) {
          const won = result !== null && bet.pick === result;
          const void_ = result === null;
          const payout = void_ ? bet.stake : won ? Math.floor(bet.stake * bet.odds) : 0;
          const marked = await tx.sportsBet.updateMany({
            where: { id: bet.id, status: "open" },
            data: { status: void_ ? "void" : won ? "won" : "lost", payout, settledAt: new Date() }
          });
          if (marked.count !== 1 || payout <= 0) continue;
          const paid = await tx.player.updateMany({ where: { id: bet.playerId }, data: { money: { increment: payout } } });
          if (paid.count !== 1) continue;
          await tx.message.create({
            data: {
              toId: bet.playerId,
              fromName: "The Sportsbook",
              subject: void_ ? "Your bet was refunded" : "Your bet won",
              body: void_
                ? `${title} was called off, so your £${bet.stake.toLocaleString("en-GB")} stake is back in your pocket.`
                : `${title} finished ${m.homeGoals} to ${m.awayGoals}. Your bet paid at ${bet.odds.toFixed(2)} and £${payout.toLocaleString("en-GB")} has been added to your cash.`
            }
          });
        }
      });
    } catch (error) {
      console.error("sports settle failed:", error);
    }
  }
}

// Called whenever someone opens the sportsbook. Cheap when nothing is due.
export async function syncSports(): Promise<{ configured: boolean }> {
  const key = process.env.FOOTBALL_DATA_KEY;
  if (!key) return { configured: false };
  try {
    if (await claim("fixtures", FIXTURES_EVERY_MS)) {
      try {
        await pullFixtures(key);
        // Standings refresh in the background so the page does not wait for them.
        void pullStandings(key).catch((error) => console.error("sports standings failed:", error));
      } catch (error) {
        console.error("sports fixtures failed:", error);
        // Try again in about two minutes.
        await prisma.sportsSync.update({
          where: { key: "fixtures" },
          data: { fetchedAt: new Date(Date.now() - FIXTURES_EVERY_MS + 2 * 60 * 1000) }
        });
      }
    }
    await settleMatches();
  } catch (error) {
    console.error("sports sync failed:", error);
  }
  return { configured: true };
}
