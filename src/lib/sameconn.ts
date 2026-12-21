// Two accounts that play from the same connection (a household, or one person with two accounts) can still be in a crew,
// chat and mail each other, but they cannot do things together that move money or earn XP: bank transfers, trades, busts,
// organised crime, whacks, shootouts, casino games against each other. Server only.
// Only addresses seen in the last 30 days count, and an address used by many different accounts (a school, a mobile
// network, a shared office) is ignored, so unrelated players are not caught by accident.
import { prisma } from "@/lib/prisma";

const DAY = 24 * 60 * 60 * 1000;
const CROWDED = 6; // an address with more accounts than this is treated as public

export const SAME_CONNECTION_MESSAGE = "You can't do that with a player on the same connection as you.";

const pairKey = (a: string, b: string) => `ipallow:${[a, b].sort().join(":")}`;
const RESET_KEY = "ipreset";

// Wipes the slate for good: every recorded address (and each account's sign-up address) is deleted, so nobody is paired
// with anybody until they play again from a real address. It cannot be undone. Device records are left alone.
export async function resetConnectionHistory(): Promise<{ addresses: number; signups: number }> {
  const now = new Date();
  const logs = await prisma.ipLog.deleteMany({});
  const signups = await prisma.user.updateMany({ where: { signupIp: { not: null } }, data: { signupIp: null } });
  await prisma.setting.upsert({ where: { key: RESET_KEY }, create: { key: RESET_KEY, value: now.toISOString() }, update: { value: now.toISOString() } });
  return { addresses: logs.count, signups: signups.count };
}

async function countingSince(): Promise<Date> {
  const month = new Date(Date.now() - 30 * DAY);
  const row = await prisma.setting.findUnique({ where: { key: RESET_KEY } });
  const at = row ? new Date(row.value) : null;
  return at && !Number.isNaN(at.getTime()) && at > month ? at : month;
}

// An admin can let a real family or a pair of friends through.
export async function allowPair(a: string, b: string, allowed: boolean): Promise<void> {
  const key = pairKey(a, b);
  if (allowed) await prisma.setting.upsert({ where: { key }, create: { key, value: "1" }, update: { value: "1" } });
  else await prisma.setting.deleteMany({ where: { key } });
}

export async function sharesConnection(a: string, b: string): Promise<boolean> {
  if (!a || !b || a === b) return false;
  try {
    const since = await countingSince();
    const mine = await prisma.ipLog.findMany({ where: { userId: a, lastSeen: { gte: since } }, select: { ip: true } });
    if (mine.length === 0) return false;
    const theirs = await prisma.ipLog.findMany({
      where: { userId: b, lastSeen: { gte: since }, ip: { in: mine.map((m) => m.ip) } },
      select: { ip: true }
    });
    if (theirs.length === 0) return false;
    let real = false;
    for (const t of theirs) {
      const crowd = await prisma.ipLog.count({ where: { ip: t.ip, lastSeen: { gte: since } } });
      if (crowd <= CROWDED) {
        real = true;
        break;
      }
    }
    if (!real) return false;
    const ok = await prisma.setting.findUnique({ where: { key: pairKey(a, b) } });
    return !ok;
  } catch (e) {
    console.error("Same connection check failed:", e);
    return false; // never block play because the check broke
  }
}

// For routes that already catch a plain Error and show its words.
export async function assertDifferentConnection(a: string, b: string): Promise<void> {
  if (await sharesConnection(a, b)) throw new Error(SAME_CONNECTION_MESSAGE);
}

// Same check, when all you have is the other player's id (not their account id).
export async function sharesWithPlayer(myUserId: string, otherPlayerId: string): Promise<boolean> {
  const p = await prisma.player.findUnique({ where: { id: otherPlayerId }, select: { userId: true } });
  return p ? sharesConnection(myUserId, p.userId) : false;
}
