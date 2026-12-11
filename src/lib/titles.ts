import type { Prisma } from "@prisma/client";
import { CITIES } from "@/lib/venues";
import { TOP_RANK_LEVEL } from "@/lib/ranks";
import { userTag } from "@/lib/mailtext";

type Tx = Prisma.TransactionClient;

// Guv'nor of a city and Boss of Britain. The top-ranked players are invited to fill each seat.
export const NATION_TITLE = "Boss of Britain";
export const cityTitle = (city: string) => `Guv'nor of ${city}`;
export const OFFER_MS = 24 * 60 * 60 * 1000;

// Shares of what other players earn, paid to the title holders.
export const CRIME_CUT = 0.05; // of a successful crime's cash, taken from the criminal (the Guv'nor of the city and the Boss each)
export const TRANSFER_CUT = 0.01; // of a transfer, each, out of the existing 10% fee
export const OC_CUT = 0.02; // of an organised crime vault, each, out of the leader's share

type Seat = { kind: "nation" | "city"; city: string };
const SEATS: Seat[] = [{ kind: "nation", city: "" }, ...CITIES.map((c) => ({ kind: "city" as const, city: c }))];
const seatName = (s: Seat) => (s.kind === "nation" ? NATION_TITLE : cityTitle(s.city));

async function ensureSeats(tx: Tx) {
  for (const s of SEATS) {
    await tx.title.upsert({ where: { kind_city: { kind: s.kind, city: s.city } }, update: {}, create: { kind: s.kind, city: s.city } });
  }
}

// Fills empty seats, expires old offers and vacates seats whose holder has died or dropped in rank.
// Cheap enough to run often; the caller throttles it.
export async function processTitles(tx: Tx, now = new Date()) {
  await ensureSeats(tx);
  const titles = await tx.title.findMany();

  for (const t of titles) {
    if (t.holderId) {
      const h = await tx.player.findUnique({ where: { id: t.holderId }, select: { health: true, rankLevel: true } });
      if (!h || h.health <= 0 || h.rankLevel < TOP_RANK_LEVEL) {
        await tx.title.update({ where: { id: t.id }, data: { holderId: null, heldSince: null } });
        t.holderId = null;
      }
    }
    if (t.offeredToId && t.offerEndsAt && t.offerEndsAt <= now) {
      await tx.title.update({ where: { id: t.id }, data: { offeredToId: null, offerEndsAt: null } });
      t.offeredToId = null;
    }
  }

  const fresh = await tx.title.findMany();
  const busy = new Set<string>();
  for (const t of fresh) {
    if (t.holderId) busy.add(t.holderId);
    if (t.offeredToId) busy.add(t.offeredToId);
  }
  const declined = new Set((await tx.titleDecline.findMany({ select: { playerId: true } })).map((d) => d.playerId));
  const empty = SEATS.map((s) => fresh.find((t) => t.kind === s.kind && t.city === s.city)!).filter((t) => t && !t.holderId && !t.offeredToId);
  if (empty.length === 0) return;

  const candidates = await tx.player.findMany({
    where: { rankLevel: { gte: TOP_RANK_LEVEL }, health: { gt: 0 } },
    orderBy: [{ experience: "desc" }, { createdAt: "asc" }],
    select: { id: true },
    take: 50
  });
  const pool = candidates.map((c) => c.id).filter((id) => !busy.has(id) && !declined.has(id));

  for (const t of empty) {
    const next = pool.shift();
    if (!next) break;
    await tx.title.update({ where: { id: t.id }, data: { offeredToId: next, offerEndsAt: new Date(now.getTime() + OFFER_MS) } });
    await tx.message.create({
      data: {
        toId: next,
        fromName: "The Underworld",
        subject: `You are invited to become ${seatName({ kind: t.kind as Seat["kind"], city: t.city })}`,
        body: `You have reached the top. ${seatName({ kind: t.kind as Seat["kind"], city: t.city })} is free and the underworld wants you in it.\n\nOpen **Office** in the menu within 24 hours to accept or decline. If you decline, you will never be offered a title again.`
      }
    });
  }
}

// Pays a share to a holder's cash and adds it to their running total.
async function pay(tx: Tx, titleId: string, holderId: string, amount: number) {
  if (amount <= 0) return;
  await tx.player.update({ where: { id: holderId }, data: { money: { increment: amount } } });
  await tx.title.update({ where: { id: titleId }, data: { earned: { increment: amount } } });
}

async function holders(tx: Tx, city: string) {
  const rows = await tx.title.findMany({
    where: { holderId: { not: null }, OR: [{ kind: "nation" }, { kind: "city", city }] }
  });
  return rows as (typeof rows[number] & { holderId: string })[];
}

// A cut of a successful crime in `city`, to the Guv'nor and the Boss, taken from the criminal. Returns what was taken.
export async function crimeCut(tx: Tx, criminalId: string, city: string, cash: number): Promise<number> {
  if (cash <= 0) return 0;
  let taken = 0;
  for (const t of await holders(tx, city)) {
    if (t.holderId === criminalId) continue;
    const share = Math.floor(cash * CRIME_CUT);
    if (share <= 0) continue;
    await pay(tx, t.id, t.holderId, share);
    taken += share;
  }
  return taken;
}

// Shares of a bank transfer's fee for the sender's city and the nation. They come out of the fee that was already charged.
export async function transferCut(tx: Tx, senderId: string, city: string, amount: number, fee: number) {
  let left = fee;
  for (const t of await holders(tx, city)) {
    if (t.holderId === senderId) continue;
    const share = Math.min(left, Math.floor(amount * TRANSFER_CUT));
    if (share <= 0) continue;
    await pay(tx, t.id, t.holderId, share);
    left -= share;
  }
}

// A cut of an organised crime vault, paid by the leader from their own share. Returns what was taken.
export async function ocCut(tx: Tx, leaderId: string, city: string, vault: number, leaderAmount: number): Promise<number> {
  let taken = 0;
  for (const t of await holders(tx, city)) {
    if (t.holderId === leaderId) continue;
    const share = Math.min(leaderAmount - taken, Math.floor(vault * OC_CUT));
    if (share <= 0) continue;
    await pay(tx, t.id, t.holderId, share);
    taken += share;
  }
  return taken;
}

export { userTag };
