import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { OPENING_FILM_FROM, introDue, seenStamp } from "@/lib/intro";

// The opening film: shown once to every player who has not seen it yet (new players, everyone after a reset,
// and everyone who only saw the old opening before OPENING_FILM_FROM).
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ show: false });
  const player = await prisma.player.findUnique({ where: { userId }, select: { introSeenAt: true } });
  return NextResponse.json({ show: !!player && introDue(player.introSeenAt) }, { headers: { "Cache-Control": "no-store" } });
}

// Called when the player finishes or skips it, so it is not shown again.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  await prisma.player.updateMany({ where: { userId, OR: [{ introSeenAt: null }, { introSeenAt: { lt: OPENING_FILM_FROM } }] }, data: { introSeenAt: seenStamp() } });
  return NextResponse.json({ ok: true });
}
