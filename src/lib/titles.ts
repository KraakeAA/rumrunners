import type { Prisma } from "@prisma/client";
import { CITIES } from "@/lib/venues";
import { TOP_RANK_LEVEL, rankForLevel } from "@/lib/ranks";
import { userTag } from "@/lib/mailtext";

type Tx = Prisma.TransactionClient;

// City Don of a city and Nation Don. The top-ranked players are invited to fill each seat.
export const NATION_TITLE = "Nation Don";
export const cityTitle = (city: string) => `City Don of ${city}`;
export const OFFER_MS = 24 * 60 * 60 * 1000;

// Shares of what other players earn, paid to the title holders.
export const CRIME_CUT = 0.05; // of a successful crime's cash, taken from the criminal (the City Don and the Nation Don each)
export const TRANSFER_CUT = 0.01; // of a transfer, each, out of the existing 10% fee
export const OC_CUT = 0.02; // of an organised crime vault, each, out of the leader's share

// The rank a player shows: Nation Don or City Don while they hold a seat, otherwise the rank for their level.
export async function rankFor(tx: Tx, playerId: string, level: number): Promise<string> {
  const seat = await tx.title.findFirst({ where: { holderId: playerId }, orderBy: { kind: "desc" }, select: { kind: true } });
  return seat ? (seat.kind === "nation" ? NATION_TITLE : "City Don") : rankForLevel(level);
}

// Puts a player's saved rank right after they gain or lose a seat.
export async function syncRank(tx: Tx, playerId: string) {
  const p = await tx.player.findUnique({ where: { id: playerId }, select: { rank: true, rankLevel: true } });
  if (!p) return;
  const want = await rankFor(tx, playerId, p.rankLevel);
  if (want !== p.rank) await tx.player.update({ where: { id: playerId }, data: { rank: want } });
}

type Seat = { kind: "nation" | "city"; city: string };
const SEATS: Seat[] = [{ kind: "nation", city: "" }, ...CITIES.map((c) => ({ kind: "city" as const, city: c }))];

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
        const lost = t.holderId;
        await tx.title.update({ where: { id: t.id }, data: { holderId: null, heldSince: null } });
        t.holderId = null;
        await syncRank(tx, lost);
      }
    }
    if (t.offeredToId && t.offerEndsAt && t.offerEndsAt <= now) {
      await tx.title.update({ where: { id: t.id }, data: { offeredToId: null, offerEndsAt: null } });
      t.offeredToId = null;
    }
  }

  // The Nation Don gives up their City Don seat, so it can go to the next player in line.
  const boss = titles.find((t) => t.kind === "nation" && t.holderId);
  if (boss) {
    await tx.title.updateMany({ where: { kind: "city", holderId: boss.holderId }, data: { holderId: null, heldSince: null } });
    await syncRank(tx, boss.holderId as string);
  }

  // Nation Don is only for a sitting City Don: drop an offer whose invitee no longer holds a city seat.
  const first = await tx.title.findMany();
  const guvnorIds = new Set(first.filter((t) => t.kind === "city" && t.holderId).map((t) => t.holderId as string));
  for (const t of first) {
    if (t.kind === "nation" && t.offeredToId && !guvnorIds.has(t.offeredToId)) {
      await tx.title.update({ where: { id: t.id }, data: { offeredToId: null, offerEndsAt: null } });
    }
  }

  const fresh = await tx.title.findMany();
  const busy = new Set<string>();
  for (const t of fresh) {
    if (t.holderId) busy.add(t.holderId);
    if (t.offeredToId) busy.add(t.offeredToId);
  }
  const declined = new Set((await tx.titleDecline.findMany({ select: { playerId: true } })).map((d) => d.playerId));
  const emptyOf = (kind: Seat["kind"]) => fresh.filter((t) => t.kind === kind && !t.holderId && !t.offeredToId);

  async function invite(t: (typeof fresh)[number], next: string) {
    // A city offer is for any free city: the player picks which one when they accept.
    const name = t.kind === "nation" ? NATION_TITLE : "a City Don";
    await tx.title.update({ where: { id: t.id }, data: { offeredToId: next, offerEndsAt: new Date(now.getTime() + OFFER_MS) } });
    await tx.message.create({
      data: {
        toId: next,
        fromName: "The Underworld",
        subject: `You are invited to become ${name}`,
        body: `You have reached the top. The underworld wants you as ${name}${t.kind === "nation" ? "" : ", and you choose the city"}.\n\nOpen **Office** in the menu within 24 hours to accept or decline. If you decline, you will never be offered a title again.`
      }
    });
  }

  // Cities first, to the highest-XP top-rank players who hold nothing yet.
  const emptyCities = emptyOf("city");
  if (emptyCities.length > 0) {
    const candidates = await tx.player.findMany({
      where: { rankLevel: { gte: TOP_RANK_LEVEL }, health: { gt: 0 } },
      orderBy: [{ experience: "desc" }, { createdAt: "asc" }],
      select: { id: true },
      take: 50
    });
    const pool = candidates.map((c) => c.id).filter((id) => !busy.has(id) && !declined.has(id));
    for (const t of emptyCities) {
      const next = pool.shift();
      if (!next) break;
      await invite(t, next);
      busy.add(next);
    }
  }

  // Nation Don: only a sitting City Don, highest XP first, who doesn't already hold or have been offered it.
  const emptyBoss = emptyOf("nation");
  if (emptyBoss.length > 0) {
    const holdsBoss = new Set(fresh.filter((t) => t.kind === "nation").flatMap((t) => [t.holderId, t.offeredToId]).filter(Boolean) as string[]);
    const eligible = [...guvnorIds].filter((id) => !holdsBoss.has(id) && !declined.has(id));
    if (eligible.length > 0) {
      const best = await tx.player.findMany({
        where: { id: { in: eligible }, rankLevel: { gte: TOP_RANK_LEVEL }, health: { gt: 0 } },
        orderBy: [{ experience: "desc" }, { createdAt: "asc" }],
        select: { id: true },
        take: 1
      });
      if (best[0]) await invite(emptyBoss[0], best[0].id);
    }
  }

  // Every sitting holder shows their title as their rank.
  for (const t of await tx.title.findMany({ where: { holderId: { not: null } }, select: { holderId: true } })) {
    await syncRank(tx, t.holderId as string);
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

// A cut of a successful crime in `city`, to the City Don and the Nation Don, taken from the criminal. Returns what was taken.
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
