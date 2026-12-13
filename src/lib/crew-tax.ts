import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

// The crew's tax on a member's winnings. Takes the percent off `amount`, pays it into the crew bank,
// and returns what was taken (whole pounds). Returns 0 if the player has no crew or the tax is off.
export async function crewTax(tx: Tx, playerId: string, amount: number): Promise<number> {
  if (!(amount > 0)) return 0;
  const me = await tx.player.findUnique({
    where: { id: playerId },
    select: { crew: { select: { id: true, tax: true } } }
  });
  const crew = me?.crew;
  if (!crew || !crew.tax) return 0;
  const taken = Math.floor((amount * crew.tax) / 100);
  if (taken <= 0) return 0;
  await tx.crew.update({ where: { id: crew.id }, data: { bank: { increment: taken } } });
  return taken;
}
