import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { dropPlinko } from "@/lib/plinko";
import { runWager } from "@/lib/casino-action";

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const body = await req.json().catch(() => null);
  const bet = Number(body?.bet);

  try {
    const outcome = dropPlinko(Number(body?.rows), String(body?.risk ?? ""));
    return runWager("Plinko", bet, outcome, outcome.multiplier);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Choose how many rows and how much risk." },
      { status: 400 }
    );
  }
}
