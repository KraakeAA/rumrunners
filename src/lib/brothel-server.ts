import type { Prisma } from "@prisma/client";
import { GYM_HALF_KEY, HALF_TIMERS_KEY, OC_SHAVE_KEY } from "@/lib/brothel";

type Db = { brothelVisit: Prisma.TransactionClient["brothelVisit"] };

async function active(db: Db, playerId: string, key: string, nowMs: number): Promise<boolean> {
  const row = await db.brothelVisit.findUnique({ where: { playerId_key: { playerId, key } } });
  return Boolean(row && row.readyAt.getTime() > nowMs);
}

// 0.5 while a player has Dolly's "half timers" running, otherwise 1. Multiply a crime or auto theft wait by this.
export async function timerFactor(db: Db, playerId: string, nowMs: number = Date.now()): Promise<number> {
  return (await active(db, playerId, HALF_TIMERS_KEY, nowMs)) ? 0.5 : 1;
}

// 0.5 while Maisie's effect is running, otherwise 1. Multiply a gym session's energy cost by this.
export async function gymFactor(db: Db, playerId: string, nowMs: number = Date.now()): Promise<number> {
  return (await active(db, playerId, GYM_HALF_KEY, nowMs)) ? 0.5 : 1;
}

// Milliseconds Vera has taken off the wait for the player's latest organised crime (which finished at lastOcAt).
export async function ocShaveMs(db: Db, playerId: string, lastOcAt: Date | null | undefined): Promise<number> {
  if (!lastOcAt) return 0;
  const row = await db.brothelVisit.findUnique({ where: { playerId_key: { playerId, key: OC_SHAVE_KEY } } });
  return row && row.readyAt.getTime() === lastOcAt.getTime() ? row.amount : 0;
}
