import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { CRIMES, gunCrimeBonus } from "@/lib/game";
import { canWield, cleanEquipped, findByType } from "@/lib/store";
import { levelOf } from "@/lib/training";

// How many times the player has tried each crime, keyed by crime id.
// A player's chance at a crime grows with every attempt.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true, equipped: true, strengthPts: true } });
  if (!player) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }
  const groups = await prisma.crimeLog.groupBy({
    by: ["crimeType"],
    where: { playerId: player.id },
    _count: { _all: true }
  });
  const byName = new Map(groups.map((g) => [g.crimeType, g._count._all]));
  const practice: Record<string, number> = {};
  for (const c of CRIMES) {
    const n = byName.get(c.name);
    if (n) practice[c.id] = n;
  }
  // The best gun in hand that the player is strong enough to hold, and the small boost it gives every crime.
  const strength = levelOf(player.strengthPts);
  let gun: { name: string; value: number } | null = null;
  for (const key of Object.values(cleanEquipped(player.equipped))) {
    const item = key ? findByType(key) : undefined;
    if (item && item.kind === "gun" && canWield(item, strength) && (!gun || item.value > gun.value)) gun = { name: item.name, value: item.value };
  }
  return NextResponse.json({ practice, gun: gun ? { name: gun.name, bonus: gunCrimeBonus(gun.value) } : null });
}
