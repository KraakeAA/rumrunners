import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { CHARACTER_RESET_AT, GENDERS, type Gender } from "@/lib/character";

// The character screen: every player picks a man or a woman once. New players see it after the opening scene;
// players from before characters existed see it the next time they come in.
// GET says whether they still need to pick, and whether the opening scene is still to come first.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ pick: false });
  const player = await prisma.player.findUnique({ where: { userId }, select: { characterChosenAt: true, introSeenAt: true } });
  return NextResponse.json(
    { pick: !!player && (!player.characterChosenAt || player.characterChosenAt < CHARACTER_RESET_AT), introFirst: !!player && !player.introSeenAt },
    { headers: { "Cache-Control": "no-store" } }
  );
}

// Saves the pick. It can only be made once (until CHARACTER_RESET_AT is moved on).
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { gender?: unknown } | null;
  const gender = body?.gender;
  if (typeof gender !== "string" || !GENDERS.includes(gender as Gender)) {
    return NextResponse.json({ error: "Pick a man or a woman." }, { status: 400 });
  }
  const done = await prisma.player.updateMany({ where: { userId, OR: [{ characterChosenAt: null }, { characterChosenAt: { lt: CHARACTER_RESET_AT } }] }, data: { gender, characterChosenAt: new Date() } });
  if (done.count === 0) return NextResponse.json({ error: "You have already picked your character." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
