// The Safe House, database side. Server only. The rules are in lib/safehouse.ts.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { inShootoutNow } from "@/lib/shootout";
import { layerState, settleLayers } from "@/lib/crew-layers";
import { SAFE_CREW_LOCK_MS, SAFE_FIRED_LOCK_MS, SAFE_REENTRY_MS, inSafeHouse, leaveFields, settleExpired, type SafeFields } from "@/lib/safehouse";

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

// Anyone already inside who owns a casino or a bullet factory is put out. The rule that stops them going in does not
// reach someone who was in before it, or who bought the property while inside. Called from the presence ping,
// at most once a minute, and admins are left alone.
let lastEvictSweep = 0;
export async function evictPropertyOwners(now = Date.now()) {
  if (now - lastEvictSweep < 60_000) return;
  lastEvictSweep = now;
  const [casinos, factories] = await Promise.all([
    prisma.casino.findMany({ where: { ownerId: { not: null } }, select: { ownerId: true } }),
    prisma.bulletFactory.findMany({ where: { ownerId: { not: null } }, select: { ownerId: true } })
  ]);
  const owners = [...new Set([...casinos, ...factories].map((x) => x.ownerId).filter((x): x is string => Boolean(x)))];
  if (owners.length === 0) return;
  const inside = await prisma.player.findMany({
    where: { id: { in: owners }, safeEnteredAt: { not: null }, safeUntil: { gt: new Date(now) }, user: { is: { isAdmin: false } } },
    select: { id: true, ...SAFE_SELECT }
  });
  for (const p of inside) await wakeUp(p.id, p, now);
}

// Why this player can't go in right now, or null if they can. Money and the time bank are checked by the caller.
export async function safeBlock(
  db: Db,
  me: { id: string; crewId: string | null; crewRole: string; lastFiredAt: Date | null; jailUntil: Date | null; travelArrivesAt: Date | null; driveArrivesAt: Date | null } & SafeFields,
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
  // Just came out: the door stays shut for a while, whether you stepped out, were woken up or ran out of time.
  const lastOut = (settleExpired(me, now)?.safeLastOut ?? me.safeLastOut)?.getTime() ?? 0;
  if (lastOut && now - lastOut < SAFE_REENTRY_MS) {
    const m = Math.ceil((SAFE_REENTRY_MS - (now - lastOut)) / 60_000);
    return `You only just came out. You can go back in after another ${m} minute${m === 1 ? "" : "s"}.`;
  }
  // Boss, council and enforcers can't hide while their crew's layers are up: the walls are theirs to stand behind.
  if (me.crewId) {
    await settleLayers(db as Prisma.TransactionClient, me.crewId, new Date(now));
    const crew = await db.crew.findUnique({ where: { id: me.crewId }, select: { leaderId: true, layersOn: true, layersStartAt: true, layersPaidUntil: true } });
    if (crew && layerState(crew, new Date(now)) === "up" && (crew.leaderId === me.id || me.crewRole === "council" || me.crewRole === "enforcer")) {
      return "Your crew's layers are up. The boss, council and enforcers can't hide in the safe house while the walls stand.";
    }
  }
  // Hunting someone yourself: a detective you hired is still searching, or has found his man and your shot is still open.
  // Being hunted does not stop you going in; the safe house is exactly where you hide from that.
  const hunting = await db.hunt.findMany({
    where: { hunterId: me.id, status: { in: ["searching", "found"] } },
    select: { status: true, windowEndsAt: true }
  });
  const active = hunting.some((h) => (h.status === "found" ? Boolean(h.windowEndsAt && h.windowEndsAt.getTime() > now) : true));
  if (active) return "You have a detective out on a hunt. You can't hide away while you're hunting someone.";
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
