// The two slot jackpots. Mini (the 77 symbol on all three reels) and Maximum (the 777 symbol on all three) each have a pot that grows
// from every Slots bet in every city. The pots are stored in the Settings table, so no database change is needed.
// Server only.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type JackpotKind = "double" | "triple";

// What each pot starts at, and drops back to after a win. Mini and Maximum both start high enough to look worth chasing.
export const SEED: Record<JackpotKind, number> = { double: 25_000, triple: 250_000 };
// The share of a qualifying bet that goes into each pot. Together with the seeds they give players back about 1% of every
// qualifying bet through the jackpots (Mini 1 in 100,000 and Maximum 1 in 500,000 for a bet of £100,000 or more, and a tenth of that at £10,000, so a typical Mini is
// about £50M and a typical Maximum about £250M however the bets are sized), so the machine pays back about 95% overall (the common wins in casino.ts make up the rest).
export const FEED: Record<JackpotKind, number> = { double: 0.005, triple: 0.005 };
// A bet this size or more has the full jackpot chance. A smaller bet has the same chance scaled down by its size
// (a £10,000 bet has a tenth of it), and feeds the pots by its size. That is what stops tiny bets taking a pot big bets filled.
export const QUALIFY = 100_000;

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

const fedKey = (casinoId: string) => `slots-fed-${casinoId}`;

// How much a casino has paid into the pots in total, for its owner's management screen.
export async function readFed(casinoIds: string[]): Promise<Record<string, number>> {
  if (casinoIds.length === 0) return {};
  const rows = await prisma.setting.findMany({ where: { key: { in: casinoIds.map(fedKey) } } });
  const out: Record<string, number> = {};
  for (const id of casinoIds) {
    const n = Math.floor(Number(rows.find((r) => r.key === fedKey(id))?.value));
    out[id] = Number.isFinite(n) && n > 0 ? n : 0;
  }
  return out;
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
  const basis = Math.min(bet, QUALIFY);
  const want = {
    double: Math.floor(basis * FEED.double),
    triple: Math.floor(basis * FEED.triple)
  };

  // The casino pays the feed out of its chips; if it has less, the pots get less.
  const need = want.double + want.triple;
  const casino = await tx.casino.findUnique({ where: { id: casinoId }, select: { chips: true } });
  const take = Math.max(0, Math.min(need, Math.floor(casino?.chips ?? 0)));
  const ratio = need > 0 ? take / need : 0;
  const fed = { double: Math.floor(want.double * ratio), triple: Math.floor(want.triple * ratio) };
  const fedTotal = fed.double + fed.triple;
  if (fedTotal > 0) {
    // The money leaves the casino's chips, so it also comes off the profit the owner sees.
    await tx.casino.update({ where: { id: casinoId }, data: { chips: { decrement: fedTotal }, profit: { decrement: fedTotal } } });
  }

  const pots = { double: await lockPot(tx, "double"), triple: await lockPot(tx, "triple") };
  pots.double += fed.double;
  pots.triple += fed.triple;

  // Remember what this casino has paid in. The pot rows are locked above, so spins take turns here.
  if (fedTotal > 0) {
    const cur = await tx.setting.findUnique({ where: { key: fedKey(casinoId) } });
    const next = Math.max(0, Math.floor(Number(cur?.value) || 0)) + fedTotal;
    await tx.setting.upsert({
      where: { key: fedKey(casinoId) },
      update: { value: String(next) },
      create: { key: fedKey(casinoId), value: String(next) }
    });
  }

  let extra = 0;
  if (hit) {
    // The winner takes the whole pot. It drops back to its starting amount.
    extra = pots[hit];
    pots[hit] = SEED[hit];
  }
  await setPot(tx, "double", pots.double);
  await setPot(tx, "triple", pots.triple);
  return {
    extra,
    hit,
    pots: { double: Math.max(SEED.double, pots.double), triple: Math.max(SEED.triple, pots.triple) }
  };
}
