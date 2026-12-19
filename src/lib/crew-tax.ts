import type { Prisma } from "@prisma/client";
import { crewTaxLog } from "@/lib/crew-log";
import { settleLayers } from "@/lib/crew-layers";

type Tx = Prisma.TransactionClient;

// The crew's tax on a member's winnings. Takes the percent off `amount`, pays it into the crew bank,
// and returns what was taken (whole pounds). Returns 0 if the player has no crew or the tax is off.
// Each member's tax is added to one line a day in the leader's crew ledger.
export async function crewTax(tx: Tx, playerId: string, amount: number): Promise<number> {
  if (!(amount > 0)) return 0;
  const me = await tx.player.findUnique({
    where: { id: playerId },
    select: { username: true, crew: { select: { id: true, tax: true, layersOn: true } } }
  });
  const crew = me?.crew;
  if (!me || !crew || !crew.tax) return 0;
  const taken = Math.floor((amount * crew.tax) / 100);
  if (taken <= 0) return 0;
  // Hours of layers already due are paid from the bank as it stood, before this money lands.
  if (crew.layersOn) await settleLayers(tx, crew.id);
  await tx.crew.update({ where: { id: crew.id }, data: { bank: { increment: taken } } });
  await crewTaxLog(tx, crew.id, me.username, taken);
  return taken;
}
