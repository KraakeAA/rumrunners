// Remembers every address each account plays from (for the duplicate-account tools in Admin). Server only.
import { prisma } from "@/lib/prisma";

const HOUR = 60 * 60 * 1000;

// The last time each account and address was written, so the online heartbeat only writes about once an hour.
const recent = new Map<string, number>();

export async function noteIp(userId: string, ip: string): Promise<void> {
  if (!ip || ip === "unknown") return;
  const key = `${userId}|${ip}`;
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < HOUR) return;
  recent.set(key, now);
  if (recent.size > 20000) recent.clear();
  try {
    await prisma.ipLog.upsert({
      where: { userId_ip: { userId, ip } },
      create: { userId, ip, firstSeen: new Date(now), lastSeen: new Date(now) },
      update: { lastSeen: new Date(now) }
    });
  } catch (error) {
    recent.delete(key);
    console.error("IP log failed:", error);
  }
}

export type IpUse = { userId: string; ip: string; first: Date; last: Date };

// Every known use of an address: the address log, plus the address each account signed up from
// (which counts from the day the account was made, so accounts from before the log started are included).
export async function allIpUses(filter?: { ips?: string[]; userId?: string }): Promise<IpUse[]> {
  const [logs, users] = await Promise.all([
    prisma.ipLog.findMany({
      where: { ...(filter?.ips ? { ip: { in: filter.ips } } : {}), ...(filter?.userId ? { userId: filter.userId } : {}) },
      select: { userId: true, ip: true, firstSeen: true, lastSeen: true },
      take: 100000
    }),
    prisma.user.findMany({
      where: { signupIp: filter?.ips ? { in: filter.ips } : { not: null }, ...(filter?.userId ? { id: filter.userId } : {}) },
      select: { id: true, signupIp: true, createdAt: true },
      take: 100000
    })
  ]);
  const map = new Map<string, IpUse>();
  const add = (u: IpUse) => {
    const k = `${u.userId}|${u.ip}`;
    const had = map.get(k);
    if (!had) map.set(k, { ...u });
    else {
      if (u.first < had.first) had.first = u.first;
      if (u.last > had.last) had.last = u.last;
    }
  };
  for (const l of logs) add({ userId: l.userId, ip: l.ip, first: l.firstSeen, last: l.lastSeen });
  for (const u of users) if (u.signupIp) add({ userId: u.id, ip: u.signupIp, first: u.createdAt, last: u.createdAt });
  return [...map.values()];
}
