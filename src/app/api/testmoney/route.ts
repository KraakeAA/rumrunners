import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { TESTER_MONEY, TESTER_MONEY_AMOUNT } from "@/lib/testing";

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
    const p = await prisma.player.update({
      where: { id: me.id },
      data: { money: { increment: TESTER_MONEY_AMOUNT } },
      select: { money: true }
    });
    return NextResponse.json({ ok: true, money: p.money, message: `£${TESTER_MONEY_AMOUNT.toLocaleString("en-GB")} added.` });
  } catch (error) {
    console.error("Tester money failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
