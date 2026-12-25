import type { Prisma } from "@prisma/client";
import { BUFF_MS, GYM_HALF_KEY, HALF_TIMERS_KEY, JAIL_HALF_KEY, OC_SHAVE_KEY } from "@/lib/brothel";
import { chaosOn, CHAOS_WAIT_FACTOR } from "@/lib/chaos";

type Db = { brothelVisit: Prisma.TransactionClient["brothelVisit"] };

async function active(db: Db, playerId: string, key: string, nowMs: number): Promise<boolean> {
  const row = await db.brothelVisit.findUnique({ where: { playerId_key: { playerId, key } } });
  return Boolean(row && row.readyAt.getTime() > nowMs);
}

// 0.5 while a player has Dolly's "half timers" running, otherwise 1. Multiply a crime or auto theft wait by this.
export async function timerFactor(db: Db, playerId: string, nowMs: number = Date.now()): Promise<number> {
  if (await chaosOn()) return CHAOS_WAIT_FACTOR; // Chaos mode: waits are a fraction of normal
  return (await active(db, playerId, HALF_TIMERS_KEY, nowMs)) ? 0.5 : 1;
}

// The hour Dolly's half timers last, as start and end times in milliseconds (null if she was never booked).
// A wait is fixed at the moment the job is done: if the favour was running then, the wait is half length, and it
// stays half length even after the favour ends. Dolly cannot be booked again while her favour is running, so the
// window is always the hour ending at readyAt.
export type HalfWindow = { from: number; to: number; f?: number } | null;

export async function halfWindow(db: Db, playerId: string): Promise<HalfWindow> {
  // Chaos mode: every wait is short, whenever the job was done.
  if (await chaosOn()) return { from: 0, to: Number.MAX_SAFE_INTEGER, f: CHAOS_WAIT_FACTOR };
  const row = await db.brothelVisit.findUnique({ where: { playerId_key: { playerId, key: HALF_TIMERS_KEY } } });
  if (!row) return null;
  const to = row.readyAt.getTime();
  return { from: to - BUFF_MS, to };
}

// 0.5 if the favour was running at the moment a job was done (atMs), otherwise 1.
export function factorAt(window: HalfWindow, atMs: number): number {
  return window && atMs >= window.from && atMs < window.to ? (window.f ?? 0.5) : 1;
}

// 0.5 while Maisie's effect is running, otherwise 1. Multiply a gym session's energy cost by this.
export async function gymFactor(db: Db, playerId: string, nowMs: number = Date.now()): Promise<number> {
  return (await active(db, playerId, GYM_HALF_KEY, nowMs)) ? 0.5 : 1;
}

// 0.5 while Vera's favour is running, otherwise 1. Multiply a sentence from a crime or auto theft by this.
export async function jailFactor(db: Db, playerId: string, nowMs: number = Date.now()): Promise<number> {
  return (await active(db, playerId, JAIL_HALF_KEY, nowMs)) ? 0.5 : 1;
}

// Milliseconds the old Vera perk took off the wait for the player's latest organised crime (which finished at lastOcAt).
export async function ocShaveMs(db: Db, playerId: string, lastOcAt: Date | null | undefined): Promise<number> {
  if (!lastOcAt) return 0;
  const row = await db.brothelVisit.findUnique({ where: { playerId_key: { playerId, key: OC_SHAVE_KEY } } });
  return row && row.readyAt.getTime() === lastOcAt.getTime() ? row.amount : 0;
}
