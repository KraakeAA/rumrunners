import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { introDue } from "@/lib/intro";
import { CHARACTER_ROUND, GENDERS, type Gender } from "@/lib/character";
import { missionFilmsStamp } from "@/lib/missionFilms";

// The character screen: every player picks a man or a woman once. New players see it after the opening scene;
// players from before characters existed see it the next time they come in.
// GET says whether they still need to pick, and whether the opening scene is still to come first.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ pick: false });
  const player = await prisma.player.findUnique({ where: { userId }, select: { characterRound: true, introSeenAt: true } });
  return NextResponse.json(
    { pick: !!player && player.characterRound < CHARACTER_ROUND, introFirst: !!player && introDue(player.introSeenAt) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

// Saves the pick. It can only be made once per round (see CHARACTER_ROUND).
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { gender?: unknown } | null;
  const gender = body?.gender;
  if (typeof gender !== "string" || !GENDERS.includes(gender as Gender)) {
    return NextResponse.json({ error: "Pick a man or a woman." }, { status: 400 });
  }
  const done = await prisma.player.updateMany({ where: { userId, characterRound: { lt: CHARACTER_ROUND } }, data: { gender, characterChosenAt: new Date(), characterRound: CHARACTER_ROUND } });
  if (done.count === 0) return NextResponse.json({ error: "You have already picked your character." }, { status: 409 });
  // The character film plays straight after the pick, so it is not shown again in the catch-up.
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (me) {
    const run = await prisma.missionRun.findUnique({ where: { playerId: me.id }, select: { playerId: true } });
    if (run) await prisma.missionRun.update({ where: { playerId: me.id }, data: { charFilmSeen: true } });
    else await prisma.missionRun.create({ data: { playerId: me.id, filmsSeenAt: missionFilmsStamp(), charFilmSeen: true } });
  }
  return NextResponse.json({ ok: true });
}
