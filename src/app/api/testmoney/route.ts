import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { TESTER_MONEY, TESTER_MONEY_AMOUNT, TESTER_MONEY_COOLDOWN_SECONDS } from "@/lib/testing";

class Refuse extends Error {
  wait: number;
  constructor(message: string, wait = 0) {
    super(message);
    this.wait = wait;
  }
}

// How many seconds are left on this player's cooldown, so the button stays greyed out after a refresh.
export async function GET() {
  if (!TESTER_MONEY) return NextResponse.json({ wait: 0 });
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ wait: 0 }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ wait: 0 });
    const row = await prisma.brothelVisit.findUnique({ where: { playerId_key: { playerId: me.id, key: "tester-money" } } });
    const wait = row ? Math.max(0, Math.ceil((row.readyAt.getTime() - Date.now()) / 1000)) : 0;
    return NextResponse.json({ wait }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ wait: 0 });
  }
}

// Testing only. Does nothing unless NEXT_PUBLIC_TESTER_MONEY=true.
// The cooldown is saved in the database (so a restart or a second server can't reset it) and checked inside a lock
// (so two presses at the same moment can't both pay out).
export async function POST() {
  if (!TESTER_MONEY) return NextResponse.json({ error: "Not available." }, { status: 404 });
  const dead = await denyIfDead();
  if (dead) return dead;
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const money = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId }, select: { id: true } });
      if (!me) throw new Refuse("Player not found.");

      const now = new Date();
      const row = await tx.brothelVisit.findUnique({ where: { playerId_key: { playerId: me.id, key: "tester-money" } } });
      if (row && row.readyAt.getTime() > now.getTime()) {
        const wait = Math.ceil((row.readyAt.getTime() - now.getTime()) / 1000);
        throw new Refuse(`Wait ${wait}s before getting more.`, wait);
      }

      const readyAt = new Date(now.getTime() + TESTER_MONEY_COOLDOWN_SECONDS * 1000);
      await tx.brothelVisit.upsert({
        where: { playerId_key: { playerId: me.id, key: "tester-money" } },
        create: { playerId: me.id, key: "tester-money", readyAt },
        update: { readyAt }
      });
      const p = await tx.player.update({
        where: { id: me.id },
        data: { money: { increment: TESTER_MONEY_AMOUNT } },
        select: { money: true }
      });
      return p.money;
    });

    return NextResponse.json({
      ok: true,
      money,
      message: `£${TESTER_MONEY_AMOUNT.toLocaleString("en-GB")} added.`,
      wait: TESTER_MONEY_COOLDOWN_SECONDS
    });
  } catch (error) {
    if (error instanceof Refuse) {
      return NextResponse.json({ error: error.message, wait: error.wait }, { status: error.wait > 0 ? 429 : 404 });
    }
    console.error("Tester money failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
