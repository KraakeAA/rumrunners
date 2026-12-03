import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { runRace } from "@/lib/casino";
import { runWager } from "@/lib/casino-action";

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const body = await req.json().catch(() => null);
  const bet = Number(body?.bet);

  try {
    const outcome = runRace(String(body?.colour ?? ""));
    return runWager("Racetrack", bet, outcome, outcome.multiplier);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Choose a colour." },
      { status: 400 }
    );
  }
}
