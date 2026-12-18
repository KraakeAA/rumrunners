// The two slot jackpots. Double 7 (7 7 on the first two reels) and Triple 7 (7 7 7) each have a pot that grows
// from every Slots bet in every city. The pots are stored in the Settings table, so no database change is needed.
// Server only.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { MIN_BET } from "@/lib/venues";

export type JackpotKind = "double" | "triple";

// What each pot starts at, and drops back to after a win. They match what the old 10x and 500x wins paid on the smallest bet.
export const SEED: Record<JackpotKind, number> = { double: MIN_BET * 10, triple: MIN_BET * 500 };
// The share of every bet that goes into each pot. It is exactly what the old 7 7 (10x) and 7 7 7 (500x) wins cost the casino,
// so the casino owner is no worse off and the player is no worse off on average.
export const FEED: Record<JackpotKind, number> = { double: 0.0462, triple: 0.1065 };
// A win pays the whole pot, but never more than this many times the bet. A small bet cannot take a pot a big bettor filled.
export const CAP: Record<JackpotKind, number> = { double: 50, triple: 2000 };

const key = (k: JackpotKind) => `slots-jackpot-${k}`;
type Tx = Prisma.TransactionClient;

async function ensure(tx: Tx, k: JackpotKind) {
  await tx.setting.createMany({ data: [{ key: key(k), value: String(SEED[k]) }], skipDuplicates: true });
}

// The current pots, for showing on the page.
export async function readPots(): Promise<Record<JackpotKind, number>> {
  const rows = await prisma.setting.findMany({ where: { key: { in: [key("double"), key("triple")] } } });
  const get = (k: JackpotKind) => {
    const n = Math.floor(Number(rows.find((r) => r.key === key(k))?.value));
    return Number.isFinite(n) && n >= SEED[k] ? n : SEED[k];
  };
  return { double: get("double"), triple: get("triple") };
}

// Locks a pot row and returns what is in it.
async function lockPot(tx: Tx, k: JackpotKind): Promise<number> {
  await ensure(tx, k);
  const rows = await tx.$queryRaw<{ value: string }[]>`SELECT "value" FROM "Setting" WHERE "key" = ${key(k)} FOR UPDATE`;
  const n = Math.floor(Number(rows[0]?.value));
  return Number.isFinite(n) && n >= SEED[k] ? n : SEED[k];
}

async function setPot(tx: Tx, k: JackpotKind, amount: number) {
  await tx.setting.update({ where: { key: key(k) }, data: { value: String(Math.max(SEED[k], Math.floor(amount))) } });
}

// Called inside the spin's transaction. Adds this bet's share to both pots (taken from the casino's chips, up to what it has),
// then pays the pot out if this spin hit one. Returns the extra win for the player and the pots afterwards.
export async function slotJackpotStep(
  tx: Tx,
  opts: { bet: number; casinoId: string; hit: JackpotKind | null }
): Promise<{ extra: number; hit: JackpotKind | null; pots: Record<JackpotKind, number> }> {
  const { bet, casinoId, hit } = opts;
  const want = {
    double: Math.floor(bet * FEED.double),
    triple: Math.floor(bet * FEED.triple)
  };

  // The casino pays the feed out of its chips; if it has less, the pots get less.
  const need = want.double + want.triple;
  const casino = await tx.casino.findUnique({ where: { id: casinoId }, select: { chips: true } });
  const take = Math.max(0, Math.min(need, Math.floor(casino?.chips ?? 0)));
  const ratio = need > 0 ? take / need : 0;
  const fed = { double: Math.floor(want.double * ratio), triple: Math.floor(want.triple * ratio) };
  if (fed.double + fed.triple > 0) {
    await tx.casino.update({ where: { id: casinoId }, data: { chips: { decrement: fed.double + fed.triple } } });
  }

  const pots = { double: await lockPot(tx, "double"), triple: await lockPot(tx, "triple") };
  pots.double += fed.double;
  pots.triple += fed.triple;

  let extra = 0;
  if (hit) {
    extra = Math.min(pots[hit], Math.floor(bet * CAP[hit]));
    pots[hit] -= extra;
  }
  await setPot(tx, "double", pots.double);
  await setPot(tx, "triple", pots.triple);
  return {
    extra,
    hit,
    pots: { double: Math.max(SEED.double, pots.double), triple: Math.max(SEED.triple, pots.triple) }
  };
}
