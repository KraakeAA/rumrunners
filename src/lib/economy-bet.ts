// The biggest bet the Sportsbook and Plinko allow. It follows the money in the game by itself:
// when players hold more cash and bank money, the limit rises; when money leaves the game, it falls.
// Server only.
import { prisma } from "@/lib/prisma";
import { notStaff } from "@/lib/gamestats";

// The limit is this share of all the cash and bank money held by living players (not staff).
// 0.001 is 0.1%: with £100,000,000 in the game, the biggest bet is £100,000.
export const ECONOMY_BET_SHARE = 0.001;
// It never drops below this, however poor the game gets.
export const ECONOMY_BET_FLOOR = 10_000;

// Rounds down to a tidy figure (1, 2.5 or 5 times a power of ten) so the limit does not change by a few pounds every minute.
export function tidyBet(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return ECONOMY_BET_FLOOR;
  const p = Math.pow(10, Math.floor(Math.log10(n)));
  const steps = [1, 2.5, 5, 10];
  let best = p;
  for (const s of steps) if (s * p <= n) best = s * p;
  return Math.max(ECONOMY_BET_FLOOR, Math.floor(best));
}

// Worked out at most once a minute, so busy tables do not add up every player's money on every bet.
let cached: { at: number; value: number } | null = null;
const CACHE_MS = 60_000;

export async function getEconomyMaxBet(): Promise<number> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  let value = cached?.value ?? ECONOMY_BET_FLOOR;
  try {
    const sums = await prisma.player.aggregate({ where: { ...notStaff, health: { gt: 0 } }, _sum: { money: true, bank: true } });
    const total = (sums._sum.money ?? 0) + (sums._sum.bank ?? 0);
    value = tidyBet(total * ECONOMY_BET_SHARE);
  } catch (error) {
    console.error("The economy bet limit could not be worked out:", error);
  }
  cached = { at: Date.now(), value };
  return value;
}
