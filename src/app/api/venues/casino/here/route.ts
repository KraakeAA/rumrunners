import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { hereCounts, leaveOthers, markHere } from "@/lib/casino-live";
import { CASINO_GAMES, CITIES } from "@/lib/venues";

// How many players are at each casino right now. Everyone can see it.
// GET gives the counts. POST says "I am at this casino" (the page does this every 15 seconds) and gives the counts back.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({ counts: hereCounts() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const city = String(body?.city ?? "");
  const game = String(body?.game ?? "");
  if (!CITIES.includes(city) || !CASINO_GAMES.some((g) => g.key === game)) {
    return NextResponse.json({ error: "Unknown casino." }, { status: 400 });
  }

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, incognito: true } });
  // An admin on incognito is not counted.
  if (me && !me.incognito) {
    leaveOthers(city, game, me.id);
    markHere(city, game, me.id);
  }
  return NextResponse.json({ counts: hereCounts() }, { headers: { "Cache-Control": "no-store" } });
}
