import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { witnessStatementFor } from "@/lib/gravereveal";

const MAX_COMMENT = 300;
const COMMENT_GAP_MS = 15 * 1000;

// One grave, with its guestbook.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { id } = await ctx.params;

    const life = await prisma.pastLife.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        rank: true,
        diedAt: true,
        killedBy: true,
        diedCity: true,
        lastWords: true,
        bornAt: true,
        revealedKiller: true,
        revealedHow: true,
        revealedBy: true
      }
    });
    if (!life) return NextResponse.json({ error: "That grave could not be found." }, { status: 404 });

    // Can this viewer name the killer? The killer can admit it, or a witness holding an opened statement can reveal them.
    let canAdmit = false;
    let canReveal = false;
    const shot = !!life.killedBy && life.killedBy !== "suicide";
    if (shot && !life.revealedKiller) {
      const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true, health: true } });
      if (me && me.health > 0) {
        if (me.username.toLowerCase() === life.killedBy!.toLowerCase()) canAdmit = true;
        else canReveal = !!(await witnessStatementFor(life, me.id));
      }
    }

    const comments = await prisma.graveComment.findMany({
      where: { lifeId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, authorName: true, body: true, createdAt: true }
    });

    return NextResponse.json({
      grave: {
        id: life.id,
        name: life.username,
        rank: life.rank,
        diedAt: life.diedAt.toISOString(),
        killedBy: life.killedBy === "suicide" ? "suicide" : life.killedBy ? "shot" : null,
        city: life.diedCity,
        bornAt: life.bornAt ? life.bornAt.toISOString() : null,
        lastWords: life.lastWords,
        killer: life.revealedKiller,
        revealedHow: life.revealedHow,
        revealedBy: life.revealedBy,
        canAdmit,
        canReveal
      },
      comments: comments.map((c) => ({
        id: c.id,
        author: c.authorName,
        body: c.body,
        at: c.createdAt.toISOString()
      }))
    });
  } catch (error) {
    console.error("Grave load failed:", error);
    return NextResponse.json({ error: "The grave could not be reached." }, { status: 500 });
  }
}

// Leave a comment in the guestbook.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const dead = await denyIfDead();
    if (dead) return dead;

    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { id } = await ctx.params;

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const text = String(body.text ?? "").replace(/\r/g, "").trim();
    if (text.length < 1) return NextResponse.json({ error: "Write something first." }, { status: 400 });
    if (text.length > MAX_COMMENT) {
      return NextResponse.json({ error: `Keep it to ${MAX_COMMENT} characters or fewer.` }, { status: 400 });
    }

    const life = await prisma.pastLife.findUnique({ where: { id }, select: { id: true } });
    if (!life) return NextResponse.json({ error: "That grave could not be found." }, { status: 404 });

    const last = await prisma.graveComment.findFirst({
      where: { authorId: me.id },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true }
    });
    if (last && Date.now() - last.createdAt.getTime() < COMMENT_GAP_MS) {
      return NextResponse.json({ error: "Slow down. Wait a few seconds before commenting again." }, { status: 429 });
    }

    await prisma.graveComment.create({
      data: { lifeId: life.id, authorId: me.id, authorName: me.username, body: text }
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Grave comment failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
