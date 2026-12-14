import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// The opening scene: shown once to every player who has not seen it yet (new players, and everyone after a reset).
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ show: false });
  const player = await prisma.player.findUnique({ where: { userId }, select: { introSeenAt: true } });
  return NextResponse.json({ show: !!player && !player.introSeenAt }, { headers: { "Cache-Control": "no-store" } });
}

// Called when the player finishes or skips it, so it is not shown again.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  await prisma.player.updateMany({ where: { userId, introSeenAt: null }, data: { introSeenAt: new Date() } });
  return NextResponse.json({ ok: true });
}
