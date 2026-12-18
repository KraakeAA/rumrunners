import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { readPots } from "@/lib/slot-jackpots";

// The two slot jackpot pots, and the city the player is in, for the Slots page.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await prisma.player.findUnique({ where: { userId }, select: { currentCity: true } });
  const pots = await readPots();
  return NextResponse.json({ ...pots, city: player?.currentCity || "London" });
}
