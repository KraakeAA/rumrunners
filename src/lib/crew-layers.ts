import type { Prisma } from "@prisma/client";
import { crewLog } from "@/lib/crew-log";
import { CREW_OVERDRAFT, LAYER_FEE, LAYER_HOUR_MS, LOCKDOWN_MS, REVIVE_COUNT_MS } from "@/lib/crew";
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
// and the bank can still be spent. The boss dying ends the crew (crewOnDeath).

type Db = Prisma.TransactionClient;
const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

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
    const cost = due * LAYER_FEE;
    // The bank may run up to CREW_OVERDRAFT into debt for the fees. Past that, the whole crew falls.
    if (c.bank - cost < -CREW_OVERDRAFT) {
      const members = await db.player.findMany({ where: { crewId }, select: { id: true } });
      await crewLog(db, { crewId, kind: "layers", actor: "Layers", amount: 0, note: "The crew fell: the debt for the layers passed the limit" });
      await dissolveCrew(db, crewId, c.name, members.map((m) => m.id), `${c.name} has fallen`, `The crew bank owed more than ${gbp(CREW_OVERDRAFT)} for the layers, so ${c.name} was broken up. Everything in its bank is gone.`);
      return;
    }
    const done = await db.crew.updateMany({
      where: { id: crewId, layersOn: true, layersPaidUntil: c.layersPaidUntil, bank: c.bank },
      data: { bank: { decrement: cost }, layersPaidUntil: new Date(from + due * LAYER_HOUR_MS) }
    });
    if (done.count !== 1) continue; // someone else settled first: look again
    await crewLog(db, { crewId, kind: "layers", actor: "Layers", amount: cost, note: `${due} hour${due === 1 ? "" : "s"} of layers${c.bank - cost < 0 ? `, the bank now owes ${gbp(cost - c.bank)}` : ""}` });
    if (c.bank >= 0 && c.bank - cost < 0) {
      try {
        await db.message.create({
          data: {
            toId: c.leaderId,
            fromName: c.name,
            subject: "Your crew bank is in debt",
            body: `The layers cost more than the bank held. ${c.name} may owe up to ${gbp(CREW_OVERDRAFT)}. Nobody can take money out until it is paid back, and if the debt goes past that limit the whole crew falls.`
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

// The whole crew is gone, with its bank, gear, ledger and boards. Everyone in it is freed and told why.
async function dissolveCrew(tx: Db, crewId: string, crewName: string, memberIds: string[], subject: string, body: string) {
  await tx.forumTopic.deleteMany({ where: { category: `CREW:${crewId}` } });
  await tx.chatMessage.deleteMany({ where: { crewId } });
  await tx.player.updateMany({ where: { crewId }, data: { crewId: null, crewRole: "member", crewRevivedAt: null } });
  await tx.crew.delete({ where: { id: crewId } });
  for (const id of memberIds) {
    await tx.message.create({ data: { toId: id, fromName: crewName, subject, body } });
  }
}

// Someone in a crew has just died (shot by a player, or by their own backfire).
// The boss: the crew is gone, with its bank, gear, ledger and boards. Anyone else: the crew is locked down for
// 2 hours from the first death. A death while it is already locked doesn't extend it. The man who died drops to member.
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
    await dissolveCrew(tx, crew.id, crew.name, crew.members.map((m) => m.id).filter((id) => id !== victim.id), `${crew.name} has fallen`, `${victim.username}, the boss of ${crew.name}, was shot dead. The crew is gone, and so is everything in its bank.`);
    return "vanished";
  }

  // He is no longer an enforcer or on the council: the seat is empty until the boss promotes someone again.
  await tx.player.update({ where: { id: victim.id }, data: { crewRole: "member" } });

  if (!lockedNow(crew.lockUntil, now)) {
    await tx.crew.update({ where: { id: crew.id }, data: { lockUntil: new Date(now.getTime() + LOCKDOWN_MS) } });
    await tx.message.create({
      data: {
        toId: crew.leaderId,
        fromName: crew.name,
        subject: `${crew.name} is locked down`,
                body: `${victim.username} was shot dead. For the next 2 hours nobody can join or leave the crew. Money can still come out of the bank.`
      }
    });
    return "locked";
  }
  return null;
}
