import { hasPerk } from "@/lib/crew-perks";
import { memberLevel, perksOf } from "@/lib/bank-member";
import type { Prisma } from "@prisma/client";
import { jailShareNow } from "@/lib/supplies";
import { jailFactor } from "@/lib/brothel-server";

type Db = Prisma.TransactionClient;

// Seconds left on a sentence (0 when free).
export function jailRemaining(until: Date | null | undefined, now = new Date()): number {
  if (!until) return 0;
  return Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 1000));
}

// A bigger job means a longer sentence in a tougher cell, and sentences grow a
// little as you climb the ranks. "units" is the size of the job: 1 for the
// smallest crimes up to about 6 for the biggest. A rank 1 pickpocket gets 8
// seconds; even a top-rank bullion heist is only a couple of minutes.
export function sentenceFor(
  units: number,
  rankLevel: number
): { seconds: number; security: number } {
  const u = Math.max(1, units);
  // The 13 ranks are the top: a rank level set higher by an admin must not stretch sentences further.
  const rank = Math.min(13, Math.max(1, Math.floor(Number(rankLevel) || 1)));
  const rankFactor = 1 + (rank - 1) * 0.03;

  return {
    seconds: Math.max(5, Math.round(8 * Math.pow(u, 1.4) * rankFactor)),
    security: Math.min(5, Math.max(1, Math.round(u)))
  };
}

export async function sendToJail(
  tx: Db,
  playerId: string,
  seconds: number,
  security: number,
  reason: string,
  now = new Date(),
  viaCrime = false
): Promise<number> {
  // A joint smoked in the last 10 minutes cuts the sentence in half.
  const p = await tx.player.findUnique({ where: { id: playerId }, select: { suppliesUsedAt: true, crewId: true } });
  const share = jailShareNow(p?.suppliesUsedAt, now.getTime());
  if (share < 1) seconds = Math.max(1, Math.ceil(seconds * share));
  // Vera's favour: sentences from crimes and auto theft (and only those) are half length for an hour.
  if (viaCrime) seconds = Math.max(1, Math.ceil(seconds * (await jailFactor(tx, playerId, now.getTime()))));
  // The Short stretch crew perk: a quarter off every sentence.
  if (await hasPerk(tx, p?.crewId, "stretch", now.getTime())) seconds = Math.max(1, Math.ceil(seconds * 0.75));
  // Bank membership: Bronze to Diamond take 5 to 25 percent off every sentence.
  const memberJail = perksOf(await memberLevel(tx, playerId, now.getTime()))?.jail ?? 0;
  if (memberJail > 0) seconds = Math.max(1, Math.ceil(seconds * (1 - memberJail)));
  await tx.player.update({
    where: { id: playerId },
    data: {
      jailUntil: new Date(now.getTime() + seconds * 1000),
      jailReason: reason,
      jailSecurity: security,
      selfBustUsed: false
    }
  });
  return seconds; // the time actually given, after any joint
}

export const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

// The chance of busting someone else out. A new player frees the odd one; it climbs with rank and Agility.
// Skill runs from 15% (rank 1, no Agility) to 70% (top rank, Agility 30): rank adds up to 35%, Agility up to 20%.
// A tougher cell cuts it: full skill in a security 1 cell, 40% of it in a security 5 cell.
// Rank 1 with no training: 15%, 13%, 11%, 8% and 6%. Top rank, full Agility: 70%, 60%, 49%, 39% and 28%.
const BUST_CELL = [1, 0.85, 0.7, 0.55, 0.4];
export function bustChance(rankLevel: number, agilityLevel: number, security: number): number {
  const rank = clamp(Math.floor(Number(rankLevel) || 1), 1, 13);
  const agility = clamp(Number(agilityLevel) || 0, 0, 30);
  const skill = 0.15 + (0.35 * (rank - 1)) / 12 + (0.2 * agility) / 30;
  const cell = BUST_CELL[clamp(Math.round(Number(security) || 1), 1, 5) - 1];
  return skill * cell;
}
