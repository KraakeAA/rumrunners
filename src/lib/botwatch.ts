// Watches HOW a player acts, not just what they do, to spot scripts and macros. Server only.
// A person taps unevenly and sleeps. A script clicks to a clock and never stops. Two signs are checked:
//  - Rhythm: 80 actions in 10 minutes whose gaps are almost identical (a timer firing).
//  - No sleep: active in 40 or more of the last 48 half-hours (a bot that plays all day and night).
// A rhythm hit asks the player to pass a quick human check before they can act again; every hit is logged
// for an admin to look at. The timings are kept in memory only and are never stored.
import { prisma } from "@/lib/prisma";

const times = new Map<string, number[]>();
const buckets = new Map<string, Set<number>>();
const lastFlag = new Map<string, number>();
const HALF_HOUR = 30 * 60_000;
const SIX_HOURS = 6 * 60 * 60_000;

function regular(ts: number[]): { n: number; mean: number; cv: number } {
  const gaps: number[] = [];
  for (let i = 1; i < ts.length; i++) gaps.push(ts[i] - ts[i - 1]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length);
  return { n: gaps.length, mean, cv: mean > 0 ? sd / mean : 1 };
}

async function raise(userId: string, kind: string, detail: string, challenge: boolean) {
  const k = `${userId}:${kind}`;
  const now = Date.now();
  if (now - (lastFlag.get(k) ?? 0) < SIX_HOURS) return;
  lastFlag.set(k, now);
  try {
    const me = await prisma.player.findUnique({ where: { userId }, select: { username: true } });
    await prisma.securityFlag.create({ data: { userId, username: me?.username ?? "?", kind, detail } });
    if (challenge) await prisma.user.update({ where: { id: userId }, data: { humanCheckAt: new Date() } });
  } catch (e) {
    console.error("Bot watch could not save a flag:", e);
  }
}

// Called once for every action (a call that changes something) by a signed-in player.
export function noteAction(userId: string): void {
  const now = Date.now();

  const ts = times.get(userId) ?? [];
  ts.push(now);
  while (ts.length > 0 && now - ts[0] > 10 * 60_000) ts.shift();
  if (ts.length > 400) ts.splice(0, ts.length - 400);
  times.set(userId, ts);

  if (ts.length >= 80) {
    const r = regular(ts);
    if (r.cv < 0.12 && r.mean < 6000) {
      void raise(userId, "rhythm", `${r.n + 1} actions in 10 minutes, one every ${(r.mean / 1000).toFixed(2)}s, with almost no variation (${r.cv.toFixed(3)}).`, true);
    }
  }

  const b = buckets.get(userId) ?? new Set<number>();
  const cur = Math.floor(now / HALF_HOUR);
  b.add(cur);
  for (const x of b) if (x < cur - 47) b.delete(x);
  buckets.set(userId, b);
  if (b.size >= 40) void raise(userId, "no-sleep", `Active in ${b.size} of the last 48 half-hours.`, false);

  if (times.size > 20000) {
    for (const [k, v] of times) if (now - v[v.length - 1] > 10 * 60_000) times.delete(k);
    for (const [k, v] of buckets) if (v.size === 0) buckets.delete(k);
  }
}

// Forget the timing history once a player has passed the check, so old clicks can't flag them again straight away.
export function clearWatch(userId: string): void {
  times.delete(userId);
}
