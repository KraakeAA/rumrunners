// The Safe House, database side. Server only. The rules are in lib/safehouse.ts.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { windowMinutesFor } from "@/lib/whack";
import { inShootoutNow } from "@/lib/shootout";
import { SAFE_CREW_LOCK_MS, SAFE_FIRED_LOCK_MS, inSafeHouse, leaveFields, settleExpired, type SafeFields } from "@/lib/safehouse";

type Db = Prisma.TransactionClient | typeof prisma;

export const SAFE_SELECT = {
  safeEnteredAt: true,
  safeUntil: true,
  safeDay: true,
  safeUsedMs: true,
  safeLastIn: true,
  safeLastOut: true
} as const;

// Any action in the game wakes you up: if you were in the safe house you leave it, and a stay that ran out is
// closed off. Called from denyIfDead, which every action calls first.
export async function wakeUp(playerId: string, p: SafeFields, now = Date.now()) {
  const data = inSafeHouse(p, now) ? leaveFields(p, now) : settleExpired(p, now);
  if (!data || Object.keys(data).length === 0) return;
  // Only if the stay is still the one we read, so two actions at once can't count the time twice.
  await prisma.player.updateMany({ where: { id: playerId, safeEnteredAt: p.safeEnteredAt }, data });
  // A detective who was waiting outside picks up the trail now (see settleHunts in lib/whack.ts).
}

// Why this player can't go in right now, or null if they can. Money and the time bank are checked by the caller.
export async function safeBlock(
  db: Db,
  me: { id: string; crewId: string | null; lastFiredAt: Date | null; jailUntil: Date | null; travelArrivesAt: Date | null; driveArrivesAt: Date | null },
  now = Date.now()
): Promise<string | null> {
  if (me.jailUntil && me.jailUntil.getTime() > now) return "You can't reach your safe house from a prison cell.";
  if (await inShootoutNow(db, me.id, now)) return "You are in a shootout. There's no hiding until it is over.";
  // Anyone who owns a casino or a bullet factory can't use it: the safe house was being used to sit on property.
  const [casinos, factories] = await Promise.all([
    db.casino.count({ where: { ownerId: me.id } }),
    db.bulletFactory.count({ where: { ownerId: me.id } })
  ]);
  if (casinos + factories > 0) return "You own a casino or a bullet factory. Property owners can't use the safe house.";
  // Travel is instant: travelArrivesAt and driveArrivesAt are only the wait before the next trip, so they don't block.
  if (me.lastFiredAt && now - me.lastFiredAt.getTime() < SAFE_FIRED_LOCK_MS) {
    const m = Math.ceil((SAFE_FIRED_LOCK_MS - (now - me.lastFiredAt.getTime())) / 60_000);
    return `You fired on someone a moment ago. The safe house won't have you for another ${m} minute${m === 1 ? "" : "s"}.`;
  }
  // Already found by a detective: no running for cover once you've been spotted.
  const hunts = await db.hunt.findMany({
    where: { targetId: me.id, status: { in: ["searching", "found"] } },
    select: { status: true, foundAt: true, windowEndsAt: true, tier: true }
  });
  const spotted = hunts.some((h) =>
    h.status === "found"
      ? Boolean(h.windowEndsAt && h.windowEndsAt.getTime() > now)
      : h.foundAt.getTime() <= now && h.foundAt.getTime() + windowMinutesFor(h.tier) * 60_000 > now
  );
  if (spotted) return "Someone has already tracked you down. It's too late to hide.";
  if (me.crewId) {
    const hit = await db.player.findFirst({
      where: { crewId: me.crewId, lastShotAt: { gte: new Date(now - SAFE_CREW_LOCK_MS) } },
      orderBy: { lastShotAt: "desc" },
      select: { username: true, lastShotAt: true }
    });
    if (hit?.lastShotAt) {
      const m = Math.ceil((SAFE_CREW_LOCK_MS - (now - hit.lastShotAt.getTime())) / 60_000);
      return `${hit.username} from your crew was shot ${Math.max(1, Math.floor((now - hit.lastShotAt.getTime()) / 60_000))} minutes ago. The safe house is shut to your crew for another ${m} minute${m === 1 ? "" : "s"}.`;
    }
  }
  return null;
}
