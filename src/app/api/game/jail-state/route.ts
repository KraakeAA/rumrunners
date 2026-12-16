import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { jailRemaining } from "@/lib/jail";
import { STORY_NAMES } from "@/lib/storynames";

// How long is left on the player's own sentence, and who is inside. Small enough to ask every second or two,
// so the jail icon and its glow change almost as soon as someone is jailed or freed.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { jailUntil: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  const now = new Date();
  // Everyone locked up right now, as milliseconds left on each sentence, for the jail glow in the top bar.
  const inmates = await prisma.player.findMany({ where: { jailUntil: { gt: now }, username: { notIn: STORY_NAMES } }, select: { jailUntil: true }, take: 200 });
  const inmatesLeft = inmates.map((p) => Math.max(0, (p.jailUntil?.getTime() ?? 0) - now.getTime()));
  return NextResponse.json({ jail: jailRemaining(me.jailUntil, now), inmatesLeft }, { headers: { "Cache-Control": "no-store" } });
}
