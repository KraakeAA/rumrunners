import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { spinSlots } from "@/lib/casino";
import { runWager } from "@/lib/casino-action";
import { slotJackpotStep } from "@/lib/slot-jackpots";
import { MIN_BET } from "@/lib/venues";

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const body = await req.json().catch(() => null);
  const bet = Number(body?.bet);

  if (!Number.isSafeInteger(bet) || bet < MIN_BET) {
    return NextResponse.json(
      { error: "The minimum bet is £100." },
      { status: 400 }
    );
  }

  const outcome = spinSlots();

  // Every spin feeds the two jackpot pots. A Double 7 or Triple 7 is paid out of its pot, not by the casino.
  return runWager("Slots", bet, outcome, outcome.multiplier, undefined, async (tx, ctx) => {
    const step = await slotJackpotStep(tx, {
      bet: ctx.bet,
      casinoId: ctx.casinoId,
      hit: outcome.jackpot
    });
    return { extra: step.extra, info: { jackpotHit: step.hit, jackpotPaid: step.extra, pots: step.pots } };
  });
}
