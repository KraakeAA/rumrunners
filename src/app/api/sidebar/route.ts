import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { cleanEquipped, findByType } from "@/lib/store";
import { CASINO_GAMES } from "@/lib/venues";

// Small read-only summary for the desktop right-hand column: the gun and protection
// being worn, and the casinos the player owns with their profit.
export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, equipped: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const worn = cleanEquipped(me.equipped);
    const gun = worn.primary ? findByType(worn.primary)?.name ?? null : null;
    const vest = worn.protection ? findByType(worn.protection)?.name ?? null : null;

    const owned = await prisma.casino.findMany({
      where: { ownerId: me.id },
      select: { city: true, game: true, profit: true },
      orderBy: { ownedSince: "asc" }
    });
    const casinos = owned.map((c) => ({
      city: c.city,
      game: CASINO_GAMES.find((g) => g.key === c.game)?.label ?? c.game,
      profit: c.profit
    }));

    return NextResponse.json({ gun, vest, casinos });
  } catch (error) {
    console.error("Sidebar load failed:", error);
    return NextResponse.json({ error: "Could not load." }, { status: 500 });
  }
}
