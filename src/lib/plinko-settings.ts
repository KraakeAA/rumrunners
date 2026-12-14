// Plinko's on/off switch and maximum bet, set by the head administrator from the Plinko page. Server only.
// One setting for the whole game: it applies to Plinko in every city at once.
import { prisma } from "@/lib/prisma";
import { ABSOLUTE_MAX_BET, MIN_BET, PLINKO_MAX_BET } from "@/lib/venues";

export type PlinkoSettings = { open: boolean; maxBet: number };

const KEY = "plinko";
const DEFAULTS: PlinkoSettings = { open: true, maxBet: PLINKO_MAX_BET };

// Read at most every few seconds, so busy tables don't ask the database on every drop.
let cached: { at: number; value: PlinkoSettings } | null = null;
const CACHE_MS = 5000;

const cleanMax = (v: unknown, fallback: number) => {
  const n = Math.floor(Number(v));
  return Number.isSafeInteger(n) && n >= MIN_BET && n <= ABSOLUTE_MAX_BET ? n : fallback;
};

export async function getPlinkoSettings(): Promise<PlinkoSettings> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  let value = DEFAULTS;
  try {
    const row = await prisma.setting.findUnique({ where: { key: KEY } });
    if (row) {
      const saved = JSON.parse(row.value) as Partial<PlinkoSettings>;
      value = { open: saved.open !== false, maxBet: cleanMax(saved.maxBet, DEFAULTS.maxBet) };
    }
  } catch (error) {
    console.error("Plinko settings could not be read:", error);
  }
  cached = { at: Date.now(), value };
  return value;
}

// Saves a change. Anything left out stays as it was. Returns the new settings, or an error to show.
export async function savePlinkoSettings(input: { open?: unknown; maxBet?: unknown }): Promise<PlinkoSettings | { error: string }> {
  const now = await getPlinkoSettings();
  const next: PlinkoSettings = { ...now };
  if (typeof input.open === "boolean") next.open = input.open;
  if (input.maxBet !== undefined) {
    const n = Math.floor(Number(input.maxBet));
    if (!Number.isSafeInteger(n) || n < MIN_BET) return { error: `The maximum bet can't be less than £${MIN_BET.toLocaleString("en-GB")}.` };
    if (n > ABSOLUTE_MAX_BET) return { error: "That maximum bet is too high." };
    next.maxBet = n;
  }
  const value = JSON.stringify(next);
  await prisma.setting.upsert({ where: { key: KEY }, update: { value }, create: { key: KEY, value } });
  cached = { at: Date.now(), value: next };
  return next;
}
