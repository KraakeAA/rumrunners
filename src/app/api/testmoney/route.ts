import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { TESTER_MONEY, TESTER_MONEY_AMOUNT, TESTER_MONEY_COOLDOWN_SECONDS } from "@/lib/testing";

// Last press per player. Kept in memory, so a redeploy clears it. Fine for a testing button.
const last = new Map<string, number>();

// Testing only. Does nothing unless NEXT_PUBLIC_TESTER_MONEY=true.
export async function POST() {
  if (!TESTER_MONEY) return NextResponse.json({ error: "Not available." }, { status: 404 });
  const dead = await denyIfDead();
  if (dead) return dead;
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    const wait = Math.ceil((((last.get(me.id) ?? 0) + TESTER_MONEY_COOLDOWN_SECONDS * 1000) - Date.now()) / 1000);
    if (wait > 0) {
      return NextResponse.json({ error: `Wait ${wait}s before getting more.`, wait }, { status: 429 });
    }
    last.set(me.id, Date.now());
    const p = await prisma.player.update({
      where: { id: me.id },
      data: { money: { increment: TESTER_MONEY_AMOUNT } },
      select: { money: true }
    });
    return NextResponse.json({ ok: true, money: p.money, message: `£${TESTER_MONEY_AMOUNT.toLocaleString("en-GB")} added.`, wait: TESTER_MONEY_COOLDOWN_SECONDS });
  } catch (error) {
    console.error("Tester money failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
