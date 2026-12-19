import type { Prisma } from "@prisma/client";
import { crewLog } from "@/lib/crew-log";
import { LAYER_FEE, LAYER_HOUR_MS, LOCKDOWN_MS, REVIVE_COUNT_MS } from "@/lib/crew";
import { inSafeHouse } from "@/lib/safehouse";
import { isShielded } from "@/lib/whack";

// Crew layers. Four layers, outside in:
//   Members    the outer wall. Always open to a shot.
//   Enforcers  can only be shot once every counting member is dead.
//   Council    can only be shot once every counting member and enforcer is dead.
//   Boss       can only be shot once every counting member, enforcer and council member is dead.
// With layers off (or still warming up, or the fee missed) nobody is protected.
// Shooting someone whose layers are still standing backfires: the shooter dies (see api/whack).
//
// The boss switches layers on and the walls go up 24 hours later, at no cost. From then on the crew bank pays LAYER_FEE
// at the start of every hour. Miss one and the walls fall at once; switching them on again takes another 24 hours.
// There is no timer: the fee is settled whenever the crew is touched (settleLayers), the same way a bullet factory is.
//
// Who counts towards a wall: alive, not freshly revived, and actually shootable (not under new-player protection and
// not holed up in a safe house), so nobody can stand in a wall that can't be broken.
//
// A member dying locks the crew down for 2 hours from the first death: nobody can join, leave, be removed or promoted,
// and nothing leaves the crew bank. The boss dying ends the crew (crewOnDeath).

type Db = Prisma.TransactionClient;

type WallMember = {
  id: string;
  crewRole: string;
  health: number;
  shieldUntil: Date | null;
  money: number;
  bank: number;
  crewRevivedAt: Date | null;
  safeEnteredAt: Date | null;
  safeUntil: Date | null;
};

export const WALL_SELECT = {
  id: true,
  username: true,
  crewRole: true,
  health: true,
  shieldUntil: true,
  money: true,
  bank: true,
  crewRevivedAt: true,
  safeEnteredAt: true,
  safeUntil: true
} as const;

export const lockedNow = (lockUntil: Date | null | undefined, now = new Date()) => !!lockUntil && lockUntil.getTime() > now.getTime();

// Seconds before a freshly revived member counts towards a wall again (0 if they already do).
export function wallInSeconds(m: Pick<WallMember, "crewRevivedAt">, now = new Date()): number {
  if (!m.crewRevivedAt) return 0;
  return Math.max(0, Math.ceil((m.crewRevivedAt.getTime() + REVIVE_COUNT_MS - now.getTime()) / 1000));
}

// Does this member hold up a wall right now?
export function counts(m: WallMember, now = new Date()): boolean {
  if (m.health <= 0) return false;
  if (wallInSeconds(m, now) > 0) return false;
  if (isShielded(m, now)) return false;
  if (inSafeHouse(m, now.getTime())) return false;
  return true;
}

type LayerFields = { layersOn: boolean; layersStartAt: Date | null; layersPaidUntil: Date | null };

// "off", "warming" (switched on, walls not up yet) or "up".
export function layerState(c: LayerFields, now = new Date()): "off" | "warming" | "up" {
  if (!c.layersOn || !c.layersStartAt) return "off";
  if (c.layersStartAt.getTime() > now.getTime()) return "warming";
  if (c.layersPaidUntil && c.layersPaidUntil.getTime() > now.getTime()) return "up";
  return "off";
}

// Pays the hours that have come due, from the crew bank, and drops the walls if the bank can't cover one.
// Call it before reading the layers and before anything changes the bank.
export async function settleLayers(db: Db, crewId: string, now = new Date()): Promise<void> {
  for (let tries = 0; tries < 3; tries++) {
    const c = await db.crew.findUnique({
      where: { id: crewId },
      select: { name: true, leaderId: true, bank: true, layersOn: true, layersStartAt: true, layersPaidUntil: true }
    });
    if (!c || !c.layersOn || !c.layersStartAt) return;
    const start = c.layersStartAt.getTime();
    if (now.getTime() < start) return; // still warming up
    const from = c.layersPaidUntil ? c.layersPaidUntil.getTime() : start;
    if (from > now.getTime()) return; // paid ahead
    // Each hour is paid at its start: `from`, then every hour after, up to now.
    const due = Math.floor((now.getTime() - from) / LAYER_HOUR_MS) + 1;
    const affordable = Math.min(due, Math.floor(c.bank / LAYER_FEE));
    const lapsed = affordable < due;
    const cost = affordable * LAYER_FEE;
    const done = await db.crew.updateMany({
      where: { id: crewId, layersOn: true, layersPaidUntil: c.layersPaidUntil, bank: { gte: cost } },
      data: lapsed
        ? { bank: { decrement: cost }, layersOn: false, layersStartAt: null, layersPaidUntil: null }
        : { bank: { decrement: cost }, layersPaidUntil: new Date(from + affordable * LAYER_HOUR_MS) }
    });
    if (done.count !== 1) continue; // someone else settled first: look again
    if (affordable > 0) {
      await crewLog(db, { crewId, kind: "layers", actor: "Layers", amount: cost, note: `${affordable} hour${affordable === 1 ? "" : "s"} of layers` });
    }
    if (lapsed) {
      await crewLog(db, { crewId, kind: "layers", actor: "Layers", amount: 0, note: "The layers fell: the bank could not pay the next hour" });
      try {
        await db.message.create({
          data: {
            toId: c.leaderId,
            fromName: c.name,
            subject: "Your crew's layers have fallen",
            body: `The crew bank couldn't pay the next hour of layers, so they fell. Everyone in ${c.name} is open to a shot. Switching them on again takes 24 hours.`
          }
        });
      } catch {
        /* the letter is a courtesy */
      }
    }
    return;
  }
}

// Is this man behind a wall that is still standing? Returns which one, or null if he can be shot.
export async function layerBlock(
  db: Db,
  target: { id: string; crewId: string | null },
  now = new Date()
): Promise<{ layer: "members" | "enforcers" | "council"; crewName: string } | null> {
  if (!target.crewId) return null;
  await settleLayers(db, target.crewId, now);
  const crew = await db.crew.findUnique({
    where: { id: target.crewId },
    select: {
      name: true,
      leaderId: true,
      layersOn: true,
      layersStartAt: true,
      layersPaidUntil: true,
      members: { select: WALL_SELECT }
    }
  });
  if (!crew || layerState(crew, now) !== "up") return null;
  const me = crew.members.find((m) => m.id === target.id);
  if (!me) return null;
  const roleOf = (m: WallMember) =>
    m.id === crew.leaderId ? "leader" : m.crewRole === "council" ? "council" : m.crewRole === "enforcer" ? "enforcer" : "member";
  const role = roleOf(me);
  if (role === "member") return null; // the outer wall is always open
  const standing = (r: string) => crew.members.some((m) => roleOf(m) === r && counts(m, now));
  // Walls outside this man, nearest the street first. The first one still standing is the one that blocks him.
  const walls: [string, "members" | "enforcers" | "council"][] =
    role === "enforcer" ? [["member", "members"]]
    : role === "council" ? [["member", "members"], ["enforcer", "enforcers"]]
    : [["member", "members"], ["enforcer", "enforcers"], ["council", "council"]];
  for (const [r, layer] of walls) if (standing(r)) return { layer, crewName: crew.name };
  return null;
}

// Someone in a crew has just died (shot by a player, or by their own backfire).
// The boss: the crew is gone, with its bank, gear, ledger and boards. Anyone else: the crew is locked down for
// 2 hours from the first death. A death while it is already locked doesn't extend it.
export async function crewOnDeath(
  tx: Db,
  victim: { id: string; username: string; crewId: string | null },
  now = new Date()
): Promise<"vanished" | "locked" | null> {
  if (!victim.crewId) return null;
  const crew = await tx.crew.findUnique({
    where: { id: victim.crewId },
    select: { id: true, name: true, leaderId: true, lockUntil: true, members: { select: { id: true } } }
  });
  if (!crew) return null;

  if (crew.leaderId === victim.id) {
    const others = crew.members.filter((m) => m.id !== victim.id);
    await tx.forumTopic.deleteMany({ where: { category: `CREW:${crew.id}` } });
    await tx.chatMessage.deleteMany({ where: { crewId: crew.id } });
    await tx.player.updateMany({ where: { crewId: crew.id }, data: { crewId: null, crewRole: "member", crewRevivedAt: null } });
    await tx.crew.delete({ where: { id: crew.id } });
    for (const o of others) {
      await tx.message.create({
        data: {
          toId: o.id,
          fromName: crew.name,
          subject: `${crew.name} has fallen`,
          body: `${victim.username}, the boss of ${crew.name}, was shot dead. The crew is gone, and so is everything in its bank.`
        }
      });
    }
    return "vanished";
  }

  if (!lockedNow(crew.lockUntil, now)) {
    await tx.crew.update({ where: { id: crew.id }, data: { lockUntil: new Date(now.getTime() + LOCKDOWN_MS) } });
    await tx.message.create({
      data: {
        toId: crew.leaderId,
        fromName: crew.name,
        subject: `${crew.name} is locked down`,
        body: `${victim.username} was shot dead. For the next 2 hours nobody can join or leave the crew, and nothing can leave the crew bank.`
      }
    });
    return "locked";
  }
  return null;
}
