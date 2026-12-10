import type { Prisma } from "@prisma/client";
import type { Currency } from "@/lib/fees";

// Takes cash or gold from a player. False if they can't afford it.
export async function debit(tx: Prisma.TransactionClient, playerId: string, c: Currency, n: number): Promise<boolean> {
  if (n <= 0) return true;
  if (c === "gold") {
    const r = await tx.player.updateMany({ where: { id: playerId, gold: { gte: n } }, data: { gold: { decrement: n } } });
    return r.count === 1;
  }
  const r = await tx.player.updateMany({ where: { id: playerId, money: { gte: n } }, data: { money: { decrement: n } } });
  return r.count === 1;
}

// Gives cash or gold to a player.
export async function credit(tx: Prisma.TransactionClient, playerId: string, c: Currency, n: number): Promise<void> {
  if (n <= 0) return;
  if (c === "gold") await tx.player.update({ where: { id: playerId }, data: { gold: { increment: n } } });
  else await tx.player.update({ where: { id: playerId }, data: { money: { increment: n } } });
}
