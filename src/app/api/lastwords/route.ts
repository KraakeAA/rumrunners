import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// The most a player can leave: one short line.
const LAST_WORDS_MAX = 80;

// What the dead player has written so far, to fill the box on the dead screen.
export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { username: true, health: true } });
    if (!me || me.health > 0) return NextResponse.json({ words: "" });
    const life = await prisma.pastLife.findUnique({ where: { username: me.username }, select: { lastWords: true } });
    return NextResponse.json({ words: life?.lastWords ?? "" });
  } catch {
    return NextResponse.json({ words: "" });
  }
}

// Save the last words. Only a dead player can, and only for the name that has just died.
export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const me = await prisma.player.findUnique({
      where: { userId },
      select: {
        username: true,
        health: true,
        rank: true,
        rankLevel: true,
        diedAt: true,
        killedBy: true,
        currentCity: true,
        profilePictureUrl: true,
        bornAt: true,
        crewId: true
      }
    });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    if (me.health > 0) return NextResponse.json({ error: "Last words can only be left once you are dead." }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    // One line only: no line breaks or control characters.
    const words = String(body.words ?? "")
      .replace(/[\u0000-\u001f\u007f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (words.length > LAST_WORDS_MAX) {
      return NextResponse.json({ error: `Keep it to ${LAST_WORDS_MAX} characters or fewer.` }, { status: 400 });
    }

    const deathCrew = me.crewId
      ? await prisma.crew.findUnique({ where: { id: me.crewId }, select: { name: true, color: true } })
      : null;

    await prisma.pastLife.upsert({
      where: { username: me.username },
      create: {
        userId,
        username: me.username,
        rank: me.rank,
        rankLevel: me.rankLevel,
        diedAt: me.diedAt ?? new Date(),
        killedBy: me.killedBy,
        diedCity: me.currentCity,
        pictureUrl: me.profilePictureUrl ?? null,
        bornAt: me.bornAt,
        crewName: deathCrew?.name ?? null,
        crewColor: deathCrew?.color ?? null,
        lastWords: words || null
      },
      update: { lastWords: words || null }
    });

    return NextResponse.json({ ok: true, words });
  } catch (error) {
    console.error("Last words failed:", error);
    return NextResponse.json({ error: "That could not be saved." }, { status: 500 });
  }
}
