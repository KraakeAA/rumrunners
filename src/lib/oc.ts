import type { Prisma } from "@prisma/client";
import { userTag } from "@/lib/mailtext";
import { MAX_LEVEL, xpForLevel } from "@/lib/game";
// Organised crime: pure data, safe for server and browser.

export const OC_START_COST = 25000; // £ the leader pays to start a team at the top rank (lower ranks pay less)
export const OC_MIN_RANK = 4; // rank level needed to start a team (4 = Crook)

export type OcRole = "weapons" | "explosives" | "driver";

export const OC_ROLES: { key: OcRole; name: string }[] = [
  { key: "weapons", name: "Weapons Expert" },
  { key: "explosives", name: "Explosive Expert" },
  { key: "driver", name: "Driver" }
];

export function roleName(key: string): string {
  return OC_ROLES.find((r) => r.key === key)?.name ?? key;
}

export type OcChoice = "cheap" | "middle" | "high";

// Only two options are offered: the 70% kit ("cheap") or the 99% kit ("high").
export const OC_CHOICES: OcChoice[] = ["cheap", "high"];

// What each member can bring. The driver brings the car they have equipped (see lib/cars.ts);
// the Ford V8 lines below only describe jobs lined up before cars were used.
export const OC_ITEMS: Record<OcRole, Record<OcChoice, string>> = {
  weapons: {
    cheap: "2 Thompson submachine guns",
    middle: "3 Thompson submachine guns",
    high: "4 Thompson submachine guns"
  },
  explosives: {
    cheap: "Dynamite",
    middle: "TNT charges",
    high: "Gelignite charges"
  },
  driver: {
    cheap: "A Ford V8 Saloon",
    middle: "A Ford V8 Saloon with a tuned engine",
    high: "An armoured Ford V8 Saloon"
  }
};

// ---- The vault ----
// A job pays a random vault. The gear the team brought changes how big it is,
// and now and then the take is boosted by a lucky break.
export const VAULT_MIN = 180000;
export const VAULT_MAX = 330000;
// Every vault is this many times bigger. Only the money changes: XP, kit costs and odds are worked out as before.
export const VAULT_SCALE = 2;

// What each person pays for their own kit, charged to them when the leader commits the job.
// The driver pays running costs (fuel, false plates, bribes) by the class of car they bring.
export const OC_COSTS: Record<"weapons" | "explosives" | "driver", Record<OcChoice, number>> = {
  weapons: { cheap: 17500, middle: 26000, high: 35000 }, // £8,750 a Thompson
  explosives: { cheap: 15000, middle: 22000, high: 30000 },
  driver: { cheap: 15000, middle: 22000, high: 30000 }
};

// Everything in organised crime grows with rank: the vault, the kits and the cost of starting a team.
// 1.0 is the top rank. A job's vault uses the average rank of all four people on it.
export const OC_RANK_SCALE = [0.06, 0.07, 0.08, 0.1, 0.14, 0.2, 0.28, 0.4, 0.55, 0.7, 0.82, 0.92, 1];

export function ocScale(rank: number): number {
  const r = Math.max(1, Math.min(OC_RANK_SCALE.length, rank));
  const lo = Math.floor(r);
  const hi = Math.min(OC_RANK_SCALE.length, lo + 1);
  return OC_RANK_SCALE[lo - 1] + (OC_RANK_SCALE[hi - 1] - OC_RANK_SCALE[lo - 1]) * (r - lo);
}

export function ocTeamScale(ranks: number[]): number {
  if (ranks.length === 0) return 1;
  return ocScale(ranks.reduce((n, x) => n + x, 0) / ranks.length);
}

export function ocStartCost(rank: number): number {
  return Math.max(500, Math.round((OC_START_COST * ocScale(rank)) / 100) * 100);
}

export function ocCost(role: string, choice: string | null | undefined, rank = OC_RANK_SCALE.length): number {
  if (!choice) return 0;
  const byRole = OC_COSTS[role as "weapons" | "explosives" | "driver"];
  const base = byRole?.[choice as OcChoice] ?? 0;
  return Math.round((base * ocScale(rank)) / 50) * 50;
}

// You can only take part in one organised crime every 8 hours (a failed one counts too).
export const OC_COOLDOWN_HOURS = 8;
export const OC_COOLDOWN_MS = OC_COOLDOWN_HOURS * 60 * 60 * 1000;

// The wait can be cleared in the Gold Shop for gold, but only once this many hours or fewer remain.
export const OC_RESET_GOLD = 60;
export const OC_RESET_WITHIN_HOURS = 6;

// Seconds left on the wait, given the end of their last job and when the wait was last cleared.
export function ocWaitLeft(last: Date | null | undefined, resetAt: Date | null | undefined, now: Date, shaveMs = 0): number {
  if (!last) return 0;
  if (resetAt && resetAt.getTime() >= last.getTime()) return 0;
  return Math.max(0, Math.ceil((last.getTime() + OC_COOLDOWN_MS - shaveMs - now.getTime()) / 1000));
}

// Rank comes from experience, and a job's XP is set by how far along the rank ladder each person is,
// so ranking by organised crime has the same pace for everyone:
//   Scum / Mug: one job is worth two ranks.   Thug: one job is one rank.   Crook: two jobs a rank.
//   Villain: two jobs.  Gunman: three.  Gangster: four.  After that one more job per rank each time.
// A risky team earns up to double (1 + the chance of failure). The size of the vault doesn't change XP.
const OC_JOBS_PER_RANK = [0, 0, 0, 1, 2, 2, 3, 4]; // by level (index = level); levels above this use level - 3
export function ocXp(level: number, chancePercent: number): number {
  const lv = Math.max(1, Math.min(MAX_LEVEL - 1, Math.floor(level)));
  const risk = 1 - Math.min(100, Math.max(0, chancePercent)) / 100;
  let base: number;
  if (lv <= 2) base = xpForLevel(3); // Scum and Mug: two ranks from nothing
  else {
    const jobs = lv < OC_JOBS_PER_RANK.length ? OC_JOBS_PER_RANK[lv] : lv - 3;
    base = (xpForLevel(lv + 1) - xpForLevel(lv)) / jobs;
  }
  return Math.max(1, Math.round(base * (1 + risk)));
}

// Chance (out of 100) that each person's part of the job goes right, by the kit they bring.
// The job only succeeds if every one of them gets away with it.
export const OC_ODDS: Record<OcChoice, number> = { cheap: 70, middle: 85, high: 99 };

export function ocOdds(choice: string | null | undefined): number {
  return OC_ODDS[choice as OcChoice] ?? 0;
}

// Chance of the whole job going right, as a whole percent, from each person's own chance (out of 100).
export function jobChanceFromOdds(odds: number[]): number {
  return Math.round(odds.reduce((p, o) => p * (o / 100), 1) * 100);
}

// Chance of the whole job going right, as a whole percent, from the three people's choices.
export function jobChance(choices: (string | null | undefined)[]): number {
  return Math.round(choices.reduce((p, c) => p * (ocOdds(c) / 100), 1) * 100);
}

// Each of the four shares the take equally unless the leader agrees otherwise.
export const OC_DEFAULT_SHARE = 25;

export const GEAR_MULTIPLIER: Record<"weapons" | "explosives" | "driver", Record<OcChoice, number>> = {
  weapons: { cheap: 0.9, middle: 1, high: 1.15 },
  explosives: { cheap: 0.85, middle: 1, high: 1.3 },
  driver: { cheap: 0.9, middle: 1.2, high: 1.5 }
};

// The driver's side of the gear is either an old-style kit or the vault multiplier of their car.
export type DriverGear = OcChoice | { multiplier: number; bonus?: number };
const driverMult = (d: DriverGear) => (typeof d === "string" ? GEAR_MULTIPLIER.driver[d] : d.multiplier);

export function rollVault(
  gear: { weapons: OcChoice; explosives: OcChoice; driver: DriverGear },
  rng: () => number = Math.random,
  ranks: number[] = []
): { vault: number; boost: number; boostNote: string } {
  // Better gear pushes the take towards the top of the range; luck decides the rest.
  const lo = GEAR_MULTIPLIER.weapons.cheap * GEAR_MULTIPLIER.explosives.cheap * GEAR_MULTIPLIER.driver.cheap;
  const hi = GEAR_MULTIPLIER.weapons.high * GEAR_MULTIPLIER.explosives.high * GEAR_MULTIPLIER.driver.high;
  const equipment =
    GEAR_MULTIPLIER.weapons[gear.weapons] *
    GEAR_MULTIPLIER.explosives[gear.explosives] *
    driverMult(gear.driver);
  const gearScore = Math.max(0, Math.min(1, (equipment - lo) / (hi - lo)));
  const position = 0.5 * rng() + 0.5 * gearScore;
  const base = (VAULT_MIN + position * (VAULT_MAX - VAULT_MIN)) * ocTeamScale(ranks) * VAULT_SCALE;

  const roll = rng();
  const boost = roll < 0.05 ? 3 : roll < 0.2 ? 1.5 : 1;
  const boostNote =
    boost === 3
      ? "The vault was packed to the rafters. Three times the usual take."
      : boost === 1.5
        ? "There was more in the vault than anyone dared hope. Half as much again."
        : "";

  return {
    vault: Math.max(100, Math.round((base * boost * (typeof gear.driver === "string" ? 1 : (gear.driver.bonus ?? 1))) / 100) * 100),
    boost,
    boostNote
  };
}

// When a player dies: if they led a team it is called off and everyone in it is told; if they were
// a member (or had been invited) their seat is freed so the team isn't left waiting on a dead man.
export async function cancelLedOc(
  tx: Pick<Prisma.TransactionClient, "organisedCrime" | "ocSlot" | "message">,
  playerId: string,
  playerName: string
) {
  const led = await tx.organisedCrime.findUnique({
    where: { leaderId: playerId },
    include: { slots: true }
  });
  if (led) {
    for (const s of led.slots) {
      if (!s.playerId) continue;
      await tx.message.create({
        data: {
          toId: s.playerId,
          fromName: playerName,
          subject: "Team cancelled",
          body: `${userTag(playerName)} died, so the organised crime in ${led.city} has been cancelled.`
        }
      });
    }
    await tx.organisedCrime.delete({ where: { id: led.id } });
  }

  const seats = await tx.ocSlot.findMany({
    where: { playerId },
    include: { oc: { select: { leaderId: true, city: true } } }
  });
  for (const seat of seats) {
    await tx.ocSlot.update({
      where: { id: seat.id },
      data: { state: "empty", playerId: null, choice: null, carId: null }
    });
    if (seat.state !== "invited") {
      await tx.message.create({
        data: {
          toId: seat.oc.leaderId,
          fromName: playerName,
          subject: "Team member died",
          body: `${userTag(playerName)} has died. The ${seat.role} position in your ${seat.oc.city} team is open again.`
        }
      });
    }
  }
}
