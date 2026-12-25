import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { lockPlayer } from "@/lib/lock";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { bondOf, ROUND_RESETS } from "@/lib/bonds";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

// What the player owns: how many unused bonds of each tier, plus their gold and when round gold resets.
async function view(userId: string) {
  const me = await prisma.player.findUnique({ where: { userId }, select: { gold: true } });
  const rows = await prisma.bond.groupBy({ by: ["tier"], where: { userId, status: "owned" }, _count: { _all: true } });
  const owned: Record<string, number> = {};
  for (const r of rows) owned[String(r.tier)] = r._count._all;
  return { gold: me?.gold ?? 0, owned, resets: ROUND_RESETS };
}

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return NextResponse.json(await view(userId));
  } catch (error) {
    console.error("Bonds load failed:", error);
    return NextResponse.json({ error: "The Bonds page could not be loaded." }, { status: 500 });
  }
}

// Use a bond: it is used up for good and its gold goes to the character being played.
export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const tier = Math.floor(Number(body?.tier));
    const def = bondOf(tier);
    if (!def) return NextResponse.json({ error: "Choose a bond first." }, { status: 400 });

    const gold = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId }, select: { id: true } });
      if (!me) throw new Refuse("Player not found.");
      const bond = await tx.bond.findFirst({ where: { userId, tier, status: "owned" }, orderBy: { createdAt: "asc" }, select: { id: true, gold: true } });
      if (!bond) throw new Refuse("You don't have that bond.");
      // The bond turns to "used" in the same step as the gold goes in, so one bond can never pay twice.
      const used = await tx.bond.updateMany({
        where: { id: bond.id, status: "owned" },
        data: { status: "used", usedAt: new Date(), usedByPlayerId: me.id }
      });
      if (used.count !== 1) throw new Refuse("That bond has already been used.");
      await tx.player.update({ where: { id: me.id }, data: { gold: { increment: bond.gold } } });
      return bond.gold;
    });

    return NextResponse.json({ ok: true, message: `Bond used. ${gold.toLocaleString("en-GB")} gold added for this round.`, ...(await view(userId)) });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Bond use failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
