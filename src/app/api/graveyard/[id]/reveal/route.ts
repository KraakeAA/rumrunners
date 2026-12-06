import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { witnessStatementFor } from "@/lib/gravereveal";

// Make the killer public on a grave: the killer admitting it, or a witness with an opened statement naming them.
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const dead = await denyIfDead();
    if (dead) return dead;

    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { id } = await ctx.params;

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const life = await prisma.pastLife.findUnique({
      where: { id },
      select: { id: true, username: true, killedBy: true, diedAt: true, revealedKiller: true }
    });
    if (!life) return NextResponse.json({ error: "That grave could not be found." }, { status: 404 });
    if (!life.killedBy || life.killedBy === "suicide") {
      return NextResponse.json({ error: "Nobody killed this man." }, { status: 400 });
    }
    if (life.revealedKiller) {
      return NextResponse.json({ error: "The killer has already been named on this grave." }, { status: 400 });
    }

    let how: "confessed" | "witness" | null = null;
    if (me.username.toLowerCase() === life.killedBy.toLowerCase()) how = "confessed";
    else if (await witnessStatementFor(life, me.id)) how = "witness";
    if (!how) {
      return NextResponse.json({ error: "You can't name the killer on this grave." }, { status: 403 });
    }

    const done = await prisma.pastLife.updateMany({
      where: { id: life.id, revealedKiller: null },
      data: { revealedKiller: life.killedBy, revealedHow: how, revealedBy: how === "witness" ? me.username : null }
    });
    if (done.count === 0) {
      return NextResponse.json({ error: "The killer has already been named on this grave." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Grave reveal failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
