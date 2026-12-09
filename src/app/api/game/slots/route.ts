import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { spinSlots } from "@/lib/casino";
import { runWager } from "@/lib/casino-action";
import { MIN_BET } from "@/lib/venues";

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const body = await req.json().catch(() => null);
  const bet = Number(body?.bet);

  if (!Number.isSafeInteger(bet) || bet < MIN_BET) {
    return NextResponse.json(
      { error: "The minimum bet is £2,500." },
      { status: 400 }
    );
  }

  const outcome = spinSlots();

  return runWager(
    "Slots",
    bet,
    outcome,
    outcome.multiplier
  );
}
