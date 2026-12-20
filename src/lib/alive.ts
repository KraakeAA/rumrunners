import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { inShootoutNow } from "@/lib/shootout";

// Call at the top of any action. A dead player can do nothing except start a new life.
// A man in a shootout is locked down too.
// Returns a response to send back if the player is dead, or null if they may carry on.
export async function denyIfDead(): Promise<NextResponse | null> {
  const userId = await getSessionUserId();
  if (!userId) return null; // the route's own sign-in check handles this
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true, health: true } });
  if (player && player.health <= 0) {
    return NextResponse.json({ error: "You are dead. Start a new life first." }, { status: 403 });
  }
  // Lockdown: in the middle of a shootout nothing else can be done, for either man.
  if (player && (await inShootoutNow(prisma, player.id))) {
    return NextResponse.json({ error: "You are in a shootout. Nothing else can be done until it is over." }, { status: 403 });
  }
  return null;
}
