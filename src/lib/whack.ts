import { prisma } from "@/lib/prisma";
import { userTag } from "@/lib/mailtext";
import { SHIELD_BREAK_WEALTH } from "@/lib/wealth";
import { protectionMultiplier, protectionTier } from "@/lib/store";
import { inSafeHouse, stayCovering } from "@/lib/safehouse";

export type DetectiveKey = "slow" | "medium" | "fast";

// A detective reports at a random moment between minMinutes and maxMinutes after he is hired.
// Once he reports, the hunter has windowMinutes to reach the city and take the one shot.
// The dearest detective reports fastest but leaves only a short window: an emergency job.
export const DETECTIVES: {
  key: DetectiveKey;
  name: string;
  note: string;
  price: number;
  minMinutes: number;
  maxMinutes: number;
  windowMinutes: number;
}[] = [
  { key: "slow", name: "Back-street Gumshoe", note: "Cheap and patient. Could take most of a day.", price: 100_000, minMinutes: 360, maxMinutes: 480, windowMinutes: 60 },
  { key: "medium", name: "Private Enquiry Agent", note: "A proper agency with a proper office.", price: 1_000_000, minMinutes: 120, maxMinutes: 180, windowMinutes: 30 },
  { key: "fast", name: "Yard Man, Off the Books", note: "A Scotland Yard inspector who moonlights. Finds anyone, fast, but you must move at once.", price: 15_000_000, minMinutes: 10, maxMinutes: 20, windowMinutes: 5 }
];

export function windowMinutesFor(tier: string): number {
  return DETECTIVES.find((d) => d.key === tier)?.windowMinutes ?? 30;
}

// A random moment for the detective to report, anywhere inside his range.
export function rollFindMinutes(d: { minMinutes: number; maxMinutes: number }, rng: () => number = Math.random) {
  return d.minMinutes + rng() * (d.maxMinutes - d.minMinutes);
}

// Bullets for a 50% chance of killing a target on full health. One volley, one chance. A 100% chance costs twice this
// (75% costs 1.5 times, 90% costs 1.8 times), so top v top with the best protection is 87,500 at 50% and 175,000 at 100%.
// Two amounts added together: what his RANK costs, plus what his PROTECTION costs. Then the shooter's rank
// adjusts it: every rank the shooter is BELOW his target multiplies the price by 1.436, and every rank he is
// ABOVE his target takes 5% off (never more than 60% off). The gun does not change the price.
//   Legendary Crime Baron v Legendary Crime Baron wearing protection 70: 32,500 + 55,000 = 87,500.
export const BULLET_MIN = 5000; // no man costs less than this on full health
const GAP_GROWTH = 1.436; // per rank the shooter is below the target

// Bullets for the target's rank, from Scum (rank 1) up to Legendary Crime Baron (rank 13).
export const RANK_BULLETS = [500, 1000, 1500, 2500, 3500, 5000, 7500, 10000, 13500, 17500, 22500, 27500, 32500];

// Bullets for the protection he is wearing: none, then 10, 20 and so on up to 70 (one entry per 10 points).
export const PROTECTION_BULLETS = [0, 2500, 5000, 10000, 17500, 27500, 40000, 55000];

export function bulletsForFullHealth(shooterRankIn: number, targetRankIn: number, _firepower: number, protectionIn: number): number {
  const shooterRank = Math.min(RANK_BULLETS.length, Math.max(1, Math.floor(Number(shooterRankIn) || 1)));
  const targetRank = Math.min(RANK_BULLETS.length, Math.max(1, Math.floor(Number(targetRankIn) || 1)));
  const protection = Math.min(PROTECTION_BULLETS.length - 1, protectionTier(protectionIn));
  const gap =
    targetRank > shooterRank
      ? Math.pow(GAP_GROWTH, targetRank - shooterRank)
      : Math.max(0.4, Math.pow(0.95, shooterRank - targetRank));
  return Math.max(BULLET_MIN, Math.ceil((RANK_BULLETS[targetRank - 1] + PROTECTION_BULLETS[protection]) * gap));
}

// Bullets to finish a target on the health he has now (health is a percentage).
export function bulletsToKill(
  shooterRank: number,
  targetRank: number,
  firepower: number,
  protection: number,
  targetHealth: number
): number {
  const full = bulletsForFullHealth(shooterRank, targetRank, firepower, protection);
  return Math.max(1, Math.ceil((full * Math.max(1, Math.min(100, targetHealth))) / 100));
}

// The volley is never exact: a bad day is 15% weaker, a good day 15% stronger.
export const LUCK_SPREAD = 0.15;
export function rollLuck(rng: () => number = Math.random) {
  return 1 - LUCK_SPREAD + rng() * LUCK_SPREAD * 2;
}

// Health heals one point every three minutes.
export const HEALTH_REGEN_MS = 3 * 60_000;

// The one-week shield protects a player until they get too rich.
export function isShielded(
  p: { shieldUntil: Date | null; money: number; bank: number },
  now = new Date()
): boolean {
  return !!p.shieldUntil && p.shieldUntil > now && p.money + p.bank < SHIELD_BREAK_WEALTH;
}

export function regenHealth(health: number, healthAt: Date | null, now = Date.now()) {
  if (health <= 0 || health >= 100) return { health, healthAt: null as Date | null };
  const base = healthAt ? healthAt.getTime() : now;
  const points = Math.floor((now - base) / HEALTH_REGEN_MS);
  if (points <= 0) return { health, healthAt: healthAt ?? new Date(now) };
  const next = Math.min(100, health + points);
  return { health: next, healthAt: next >= 100 ? null : new Date(base + points * HEALTH_REGEN_MS) };
}

// Health taken by one volley: firepower, a bit of luck, less what protection soaks up.
export function rollDamage(firepower: number, protection: number, rng: () => number = Math.random) {
  const luck = 0.6 + rng() * 0.6;
  return Math.max(1, Math.round((firepower * luck) / protectionMultiplier(protection)));
}

const when = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" }).format(d);

// Turns finished searches into "found" and sends the letter. Safe to run any time.
export async function settleHunts(hunterId: string) {
  const now = new Date();

  const due = await prisma.hunt.findMany({
    where: { hunterId, status: "searching", foundAt: { lte: now } }
  });

  for (const h of due) {
    const target = await prisma.player.findUnique({
      where: { id: h.targetId },
      select: {
        currentCity: true,
        health: true,
        username: true,
        safeEnteredAt: true,
        safeUntil: true,
        safeDay: true,
        safeUsedMs: true,
        safeLastIn: true,
        safeLastOut: true
      }
    });

    if (!target || target.health <= 0) {
      const moved = await prisma.hunt.updateMany({ where: { id: h.id, status: "searching" }, data: { status: "lost" } });
      if (moved.count === 1) {
        await prisma.message.create({
          data: {
            toId: hunterId,
            fromName: "The Detective Agency",
            subject: "The trail has gone cold",
            body: `${userTag(h.targetName)} can no longer be found. Your fee is not refunded.`
          }
        });
      }
      continue;
    }

    // Safe House: while the target is inside, the detective can't find him. If he would have reported during a
    // stay, he picks up the trail the moment the target came out instead.
    if (inSafeHouse(target, now.getTime())) continue;
    let foundAt = h.foundAt;
    const stay = stayCovering(target, foundAt.getTime(), now.getTime());
    if (stay && Number.isFinite(stay.out)) {
      foundAt = new Date(stay.out);
      await prisma.hunt.updateMany({ where: { id: h.id, status: "searching" }, data: { foundAt } });
    }

    const endsAt = new Date(foundAt.getTime() + windowMinutesFor(h.tier) * 60_000);
    const moved = await prisma.hunt.updateMany({
      where: { id: h.id, status: "searching" },
      data: { status: "found", foundCity: target.currentCity, windowEndsAt: endsAt }
    });
    if (moved.count === 1) {
      await prisma.message.create({
        data: {
          toId: hunterId,
          fromName: "The Detective Agency",
          subject: `${userTag(h.targetName)} has been found`,
          body: `Our man has tracked ${userTag(h.targetName)} to ${target.currentCity}. You have until ${when(endsAt)} (${windowMinutesFor(h.tier)} minutes) to get to ${target.currentCity} and take your one shot. If they leave the city or the time runs out, you will have to hire again.`
        }
      });
    }
  }

  await prisma.hunt.updateMany({
    where: { hunterId, status: "found", windowEndsAt: { lte: now } },
    data: { status: "expired" }
  });
}
