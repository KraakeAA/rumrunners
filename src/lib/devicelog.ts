// Remembers every device each account plays from (for the duplicate-account tools in Admin). Server only.
// Each browser gets its own random ID in a cookie the first time it opens the game. That ID stays the same when the
// player switches between Wi-Fi and mobile data, so two accounts on one phone show up even when their addresses differ.
import { prisma } from "@/lib/prisma";

export const DEVICE_COOKIE = "rr_dev";
const HOUR = 60 * 60 * 1000;

// A readable name for a device, from what its browser says about itself, e.g. "iPhone · Safari (iOS 18.2)".
export function deviceLabel(ua: string): string {
  if (!ua) return "Unknown device";
  let device = "Unknown device";
  let os = "";
  const android = /Android\s*([\d.]+)?;\s*([^;)]+)?/i.exec(ua);
  if (/iPhone/i.test(ua)) {
    device = "iPhone";
    os = /OS (\d+)[_.](\d+)/.exec(ua)?.slice(1, 3).join(".") ?? "";
    if (os) os = `iOS ${os}`;
  } else if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile\//.test(ua))) {
    device = "iPad";
  } else if (android) {
    const model = (android[2] ?? "").replace(/Build\/.*$/i, "").trim();
    device = model && model !== "K" && !/^wv$/i.test(model) ? `Android (${model})` : "Android phone";
    if (android[1]) os = `Android ${android[1]}`;
  } else if (/Windows NT/i.test(ua)) device = "Windows PC";
  else if (/CrOS/i.test(ua)) device = "Chromebook";
  else if (/Macintosh|Mac OS X/i.test(ua)) device = "Mac";
  else if (/Linux/i.test(ua)) device = "Linux PC";

  let browser = "";
  if (/EdgA?\/|EdgiOS/i.test(ua)) browser = "Edge";
  else if (/OPR\/|OPiOS|Opera/i.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/Firefox|FxiOS/i.test(ua)) browser = "Firefox";
  else if (/Chrome|CriOS/i.test(ua)) browser = "Chrome";
  else if (/Safari/i.test(ua)) browser = "Safari";
  if (/bot|crawl|spider|curl|python|headless/i.test(ua)) browser = browser ? `${browser}, automated?` : "Automated?";

  return [device, browser].filter(Boolean).join(" · ") + (os ? ` (${os})` : "");
}

// The last time each account and device was written, so the online heartbeat only writes about once an hour.
const recent = new Map<string, number>();

export async function noteDevice(userId: string, deviceId: string, ua: string): Promise<void> {
  if (!/^[a-f0-9-]{36}$/i.test(deviceId)) return;
  const key = `${userId}|${deviceId}`;
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < HOUR) return;
  recent.set(key, now);
  if (recent.size > 20000) recent.clear();
  const label = deviceLabel(ua).slice(0, 120);
  try {
    await prisma.deviceLog.upsert({
      where: { userId_deviceId: { userId, deviceId } },
      create: { userId, deviceId, label, firstSeen: new Date(now), lastSeen: new Date(now) },
      update: { lastSeen: new Date(now), label }
    });
  } catch (error) {
    recent.delete(key);
    console.error("Device log failed:", error);
  }
}

// The browser fingerprint (see lib/fingerprint.ts) is kept the same way, in its own table.
const recentPrint = new Map<string, number>();

export async function noteFingerprint(userId: string, print: unknown, ua: string): Promise<void> {
  if (typeof print !== "string" || !/^[a-f0-9]{64}$/.test(print)) return;
  const key = `${userId}|${print}`;
  const now = Date.now();
  const last = recentPrint.get(key);
  if (last && now - last < HOUR) return;
  recentPrint.set(key, now);
  if (recentPrint.size > 20000) recentPrint.clear();
  const label = deviceLabel(ua).slice(0, 120);
  try {
    await prisma.fingerprintLog.upsert({
      where: { userId_print: { userId, print } },
      create: { userId, print, label, firstSeen: new Date(now), lastSeen: new Date(now) },
      update: { lastSeen: new Date(now), label }
    });
  } catch (error) {
    recentPrint.delete(key);
    console.error("Fingerprint log failed:", error);
  }
}

export type DeviceRow = { label: string; first: string; last: string; sharedWith: string[] };
export type SameDevice = { username: string; label: string; first: boolean };
export type DeviceReport = { devices: DeviceRow[]; sameDevice: SameDevice[]; maybeSame: SameDevice[] };

// One player's devices, every other (real) account seen on any of them, and accounts whose browser fingerprint
// matches one of theirs (possible same device: weaker evidence, as identical phones can match).
export async function devicesOf(userId: string): Promise<DeviceReport> {
  const [mine, myPrints] = await Promise.all([
    prisma.deviceLog.findMany({ where: { userId }, orderBy: { lastSeen: "desc" }, take: 30 }),
    prisma.fingerprintLog.findMany({ where: { userId }, take: 30 })
  ]);
  const [others, printMatches] = await Promise.all([
    mine.length
      ? prisma.deviceLog.findMany({
          where: { deviceId: { in: mine.map((m) => m.deviceId) }, userId: { not: userId } },
          orderBy: { firstSeen: "asc" },
          take: 500
        })
      : Promise.resolve([]),
    myPrints.length
      ? prisma.fingerprintLog.findMany({
          where: { print: { in: myPrints.map((m) => m.print) }, userId: { not: userId } },
          orderBy: { firstSeen: "asc" },
          take: 500
        })
      : Promise.resolve([])
  ]);
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set([...others.map((o) => o.userId), ...printMatches.map((o) => o.userId)])] } },
    select: { id: true, player: { select: { username: true, isNpc: true } } }
  });
  const nameOf = new Map(users.filter((u) => u.player && !u.player.isNpc).map((u) => [u.id, u.player!.username]));

  const devices: DeviceRow[] = mine.map((m) => ({
    label: m.label,
    first: m.firstSeen.toISOString(),
    last: m.lastSeen.toISOString(),
    sharedWith: [...new Set(others.filter((o) => o.deviceId === m.deviceId).map((o) => nameOf.get(o.userId)).filter((n): n is string => Boolean(n)))]
  }));

  const sameDevice: SameDevice[] = [];
  const seen = new Set<string>();
  for (const o of others) {
    const name = nameOf.get(o.userId);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const myFirst = mine.find((m) => m.deviceId === o.deviceId)?.firstSeen ?? new Date();
    sameDevice.push({ username: name, label: o.label, first: o.firstSeen < myFirst });
  }
  const maybeSame: SameDevice[] = [];
  for (const o of printMatches) {
    const name = nameOf.get(o.userId);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const myFirst = myPrints.find((m) => m.print === o.print)?.firstSeen ?? new Date();
    maybeSame.push({ username: name, label: o.label, first: o.firstSeen < myFirst });
  }
  return { devices, sameDevice: sameDevice.slice(0, 20), maybeSame: maybeSame.slice(0, 20) };
}
