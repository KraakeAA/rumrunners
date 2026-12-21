import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export type CrewLogKind = "donate" | "tax" | "withdraw" | "pay" | "gear" | "layers" | "perk";

// Money coming into the crew bank; everything else is money going out.
export const CREW_LOG_IN: readonly string[] = ["donate", "tax"];

// Today's date in London, e.g. "2026-12-16". Crew tax is added up per member per day.
export function londonDay(at = new Date()): string {
  return at.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
}

// One line in the crew's ledger, written in the same transaction as the money it records.
export async function crewLog(
  tx: Tx,
  row: { crewId: string; kind: CrewLogKind; actor: string; amount: number; target?: string | null; note?: string | null }
) {
  try {
    await tx.crewLog.create({
      data: {
        crewId: row.crewId,
        kind: row.kind,
        actor: row.actor,
        amount: row.amount,
        target: row.target ?? null,
        note: row.note ?? null
      }
    });
  } catch (error) {
    console.error("Crew log failed:", error);
  }
}

// Crew tax comes in on every crime, so it is kept as one running line per member per day.
export async function crewTaxLog(tx: Tx, crewId: string, actor: string, amount: number) {
  if (!(amount > 0)) return;
  const day = londonDay();
  try {
    const row = await tx.crewLog.findFirst({ where: { crewId, kind: "tax", actor, day }, select: { id: true } });
    if (row) {
      await tx.crewLog.update({ where: { id: row.id }, data: { amount: { increment: amount }, createdAt: new Date() } });
    } else {
      await tx.crewLog.create({ data: { crewId, kind: "tax", actor, amount, day } });
    }
  } catch (error) {
    console.error("Crew tax log failed:", error);
  }
}
