import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { spinRoulette, spinRouletteTable, type RouletteStake } from "@/lib/casino";
import { runWager } from "@/lib/casino-action";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// Your own last results on the roulette table in the city you are in, newest first. Other players' spins are never shown.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ history: [] });

  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true, currentCity: true } });
  if (!player) return NextResponse.json({ history: [] });
  const city = player.currentCity || "London";

  const rows = await prisma.casinoLog.findMany({
    where: { playerId: player.id, game: "Roulette", outcome: { path: ["city"], equals: city } },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { outcome: true }
  });
  const history = rows
    .map((r) => (r.outcome as { result?: unknown } | null)?.result)
    .filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 36);

  return NextResponse.json({ history });
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const body = await req.json().catch(() => null);

  try {
    // The table: several chips on different spots, one spin settles them all.
    if (Array.isArray(body?.bets)) {
      const stakes: RouletteStake[] = body.bets.map((b: { type?: unknown; number?: unknown; numbers?: unknown; amount?: unknown }) => ({
        type: String(b?.type ?? ""),
        number: b?.number === undefined || b?.number === null ? undefined : Number(b.number),
        numbers: Array.isArray(b?.numbers) ? b.numbers.map((n: unknown) => Number(n)) : undefined,
        amount: Number(b?.amount)
      }));
      const spin = spinRouletteTable(stakes);
      // The exact payout is passed straight through, so there is no multiplier rounding to go wrong.
      const multiplier = spin.totalBet > 0 ? spin.totalPayout / spin.totalBet : 0;
      const { totalBet, totalPayout, ...outcome } = spin;
      return runWager("Roulette", totalBet, { ...outcome, win: totalPayout > 0 }, multiplier, totalPayout);
    }

    // Older single-bet form.
    const bet = Number(body?.bet);
    const outcome = spinRoulette(
      String(body?.type ?? ""),
      body?.number === undefined || body?.number === null ? undefined : Number(body.number)
    );
    return runWager("Roulette", bet, outcome, outcome.multiplier);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid bet." },
      { status: 400 }
    );
  }
}
