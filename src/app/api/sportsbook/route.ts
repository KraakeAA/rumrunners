import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { getEconomyMaxBet } from "@/lib/economy-bet";
import { SPORTS_MAX_OPEN, SPORTS_MIN_BET, SPORTS_PICKS, type SportsPick } from "@/lib/sportsbook";
import { syncSports } from "@/lib/sports-sync";

// The sportsbook is run by Rumrunners itself. Matches and results come from football-data.org.
const OPEN = ["SCHEDULED", "TIMED"];
const SHOWN = ["SCHEDULED", "TIMED", "IN_PLAY", "PAUSED"];

export async function GET() {
  const dead = await denyIfDead();
  if (dead) return dead;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, money: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const { configured } = await syncSports();
  const now = new Date();
  const [matches, bets] = await Promise.all([
    prisma.sportsMatch.findMany({
      where: { settled: false, status: { in: SHOWN }, kickoff: { gte: new Date(now.getTime() - 3 * 3600 * 1000), lte: new Date(now.getTime() + 9 * 24 * 3600 * 1000) } },
      orderBy: [{ kickoff: "asc" }, { id: "asc" }],
      take: 120
    }),
    prisma.sportsBet.findMany({
      where: { playerId: me.id },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { match: { select: { home: true, away: true, kickoff: true, homeGoals: true, awayGoals: true } } }
    })
  ]);

  return NextResponse.json({
    configured,
    money: me.money,
    min: SPORTS_MIN_BET,
    max: await getEconomyMaxBet(),
    matches: matches.map((m) => ({
      id: m.id,
      comp: m.compName,
      home: m.home,
      away: m.away,
      kickoff: m.kickoff.toISOString(),
      oddsHome: m.oddsHome,
      oddsDraw: m.oddsDraw,
      oddsAway: m.oddsAway,
      open: OPEN.includes(m.status) && m.kickoff.getTime() > now.getTime()
    })),
    bets: bets.map((b) => ({
      id: b.id,
      pick: b.pick,
      stake: b.stake,
      odds: b.odds,
      status: b.status,
      payout: b.payout,
      home: b.match.home,
      away: b.match.away,
      kickoff: b.match.kickoff.toISOString(),
      score: b.match.homeGoals !== null && b.match.awayGoals !== null ? `${b.match.homeGoals}-${b.match.awayGoals}` : null
    }))
  });
}

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const matchId = String(body?.matchId ?? "");
  const pick = String(body?.pick ?? "") as SportsPick;
  const stake = Number(body?.stake);
  if (!matchId || !SPORTS_PICKS.includes(pick)) return NextResponse.json({ error: "Pick a match and a result." }, { status: 400 });
  if (!Number.isSafeInteger(stake) || stake < SPORTS_MIN_BET) return NextResponse.json({ error: `The minimum bet is £${SPORTS_MIN_BET}.` }, { status: 400 });
  const maxBet = await getEconomyMaxBet();
  if (stake > maxBet) return NextResponse.json({ error: `The maximum bet is £${maxBet.toLocaleString("en-GB")}.` }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");
      if (player.jailUntil && player.jailUntil.getTime() > Date.now()) throw new Error("JAILED");

      const match = await tx.sportsMatch.findUnique({ where: { id: matchId } });
      if (!match || match.settled || !OPEN.includes(match.status) || match.kickoff.getTime() <= Date.now()) throw new Error("CLOSED");

      const open = await tx.sportsBet.count({ where: { playerId: player.id, status: "open" } });
      if (open >= SPORTS_MAX_OPEN) throw new Error("TOO_MANY");

      const debit = await tx.player.updateMany({ where: { id: player.id, money: { gte: stake } }, data: { money: { decrement: stake } } });
      if (debit.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

      const odds = pick === "home" ? match.oddsHome : pick === "away" ? match.oddsAway : match.oddsDraw;
      await tx.sportsBet.create({ data: { playerId: player.id, matchId: match.id, pick, stake, odds } });
      const fresh = await tx.player.findUnique({ where: { id: player.id }, select: { money: true } });
      return { money: fresh?.money ?? 0, odds };
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "JAILED") return NextResponse.json({ error: "There is no betting from a prison cell." }, { status: 403 });
    if (message === "CLOSED") return NextResponse.json({ error: "Betting on that match has closed." }, { status: 400 });
    if (message === "TOO_MANY") return NextResponse.json({ error: `You can have ${SPORTS_MAX_OPEN} open bets at once.` }, { status: 400 });
    if (message === "INSUFFICIENT_FUNDS") return NextResponse.json({ error: "You do not have enough cash." }, { status: 400 });
    if (message === "PLAYER_NOT_FOUND") return NextResponse.json({ error: "Player not found." }, { status: 404 });
    console.error("sportsbook bet failed:", error);
    return NextResponse.json({ error: "The bet could not be placed. Your cash has not been charged." }, { status: 500 });
  }
}
