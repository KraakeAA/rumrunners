import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { introDue } from "@/lib/intro";
import { CHARACTER_ROUND, GENDERS, type Gender } from "@/lib/character";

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
  return NextResponse.json({ ok: true });
}
