// Plinko's on/off switch and maximum bet. Server only.
// One setting for the whole game: it applies to Plinko in every city at once.
// The maximum bet follows the money in the game by itself (see economy-bet.ts). The head administrator
// can still set a fixed figure of their own; saving 0 puts it back to automatic.
import { prisma } from "@/lib/prisma";
import { getEconomyMaxBet } from "@/lib/economy-bet";
import { ABSOLUTE_MAX_BET, MIN_BET } from "@/lib/venues";

export type PlinkoSettings = { open: boolean; maxBet: number };

const KEY = "plinko";
// What is saved: the switch, and a fixed maximum bet (0 means automatic).
type Stored = { open: boolean; fixed: number };
const DEFAULTS: Stored = { open: true, fixed: 0 };

// Read at most every few seconds, so busy tables don't ask the database on every drop.
let cached: { at: number; value: Stored } | null = null;
const CACHE_MS = 5000;

async function readStored(): Promise<Stored> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  let value = DEFAULTS;
  try {
    const row = await prisma.setting.findUnique({ where: { key: KEY } });
    if (row) {
      const saved = JSON.parse(row.value) as { open?: boolean; maxBet?: number; fixed?: number };
      // Older saves kept the old default of £100,000 in maxBet; that is not a choice anyone made, so it counts as automatic.
      const fixed = Math.floor(Number(saved.fixed));
      value = { open: saved.open !== false, fixed: Number.isSafeInteger(fixed) && fixed >= MIN_BET && fixed <= ABSOLUTE_MAX_BET ? fixed : 0 };
    }
  } catch (error) {
    console.error("Plinko settings could not be read:", error);
  }
  cached = { at: Date.now(), value };
  return value;
}

export async function getPlinkoSettings(): Promise<PlinkoSettings> {
  const s = await readStored();
  return { open: s.open, maxBet: s.fixed > 0 ? s.fixed : await getEconomyMaxBet() };
}

// Saves a change. Anything left out stays as it was. Returns the new settings, or an error to show.
export async function savePlinkoSettings(input: { open?: unknown; maxBet?: unknown }): Promise<PlinkoSettings | { error: string }> {
  const now = await readStored();
  const next: Stored = { ...now };
  if (typeof input.open === "boolean") next.open = input.open;
  if (input.maxBet !== undefined) {
    const n = Math.floor(Number(input.maxBet));
    if (n === 0) next.fixed = 0;
    else {
      if (!Number.isSafeInteger(n) || n < MIN_BET) return { error: `The maximum bet can't be less than £${MIN_BET.toLocaleString("en-GB")}. Save 0 to follow the game's money automatically.` };
      if (n > ABSOLUTE_MAX_BET) return { error: "That maximum bet is too high." };
      next.fixed = n;
    }
  }
  const value = JSON.stringify(next);
  await prisma.setting.upsert({ where: { key: KEY }, update: { value }, create: { key: KEY, value } });
  cached = { at: Date.now(), value: next };
  return { open: next.open, maxBet: next.fixed > 0 ? next.fixed : await getEconomyMaxBet() };
}
