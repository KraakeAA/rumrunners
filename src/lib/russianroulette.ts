import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { giftLabel } from "@/lib/forumgift";
import { supplyOf, supplyType } from "@/lib/supplies";
import { dropCasinosOf } from "@/lib/death";
import { cancelLedOc } from "@/lib/oc";

// Russian roulette in the Game Room. The rules, all decided here on the server:
// every round the gun holds one bullet in as many chambers as there are players left, and nobody can see where it is.
// One player pulls each minute, in turn. Every round ends with exactly one death, until one player is left.
// A death is a real death on the account.

type Db = Prisma.TransactionClient;

export const PULL_MS = 60_000; // one pull a minute
export const START_DELAY_MS = 60_000; // a minute between "Start" and the first pull
export const MIN_RANK = 3; // same as forum gifts, so new throwaway accounts can't sit down
export const LOG_KEEP = 120;

export type Ev = { t: string; k: "start" | "click" | "bang" | "fell" | "win" | "cancel"; name?: string; round?: number };

const rand = (n: number) => Math.floor(Math.random() * n);

function logOf(value: unknown): Ev[] {
  return Array.isArray(value) ? (value as Ev[]) : [];
}

function pushEv(log: Ev[], ev: Omit<Ev, "t">) {
  log.push({ t: new Date().toISOString(), ...ev });
  while (log.length > LOG_KEEP) log.shift();
}

// A real death, the same as being shot.
async function killFor(tx: Db, playerId: string, username: string) {
  const done = await tx.player.updateMany({
    where: { id: playerId, health: { gt: 0 } },
    data: { health: 0, healthAt: null, diedAt: new Date(), killedBy: "Russian Roulette" }
  });
  if (done.count === 1) {
    await cancelLedOc(tx, playerId, username);
    await dropCasinosOf(tx, playerId);
  }
}

async function awardPrize(tx: Db, playerId: string, kind: string, key: string | null, amount: number) {
  if (kind === "cash") {
    await tx.player.update({ where: { id: playerId }, data: { money: { increment: amount } } });
  } else if (kind === "bullets") {
    await tx.player.update({ where: { id: playerId }, data: { bullets: { increment: amount } } });
  } else if (kind === "gold") {
    await tx.player.update({ where: { id: playerId }, data: { gold: { increment: amount } } });
  } else {
    const s = key ? supplyOf(key) : undefined;
    if (!s) return;
    const uses = amount * s.uses;
    await tx.inventoryItem.upsert({
      where: { playerId_itemType: { playerId, itemType: supplyType(s.key) } },
      create: { playerId, itemType: supplyType(s.key), quantity: uses },
      update: { quantity: { increment: uses } }
    });
  }
}

// Ends the game with a winner and pays the prize.
async function finish(
  tx: Db,
  g: { id: string; title: string; prizeKind: string; prizeKey: string | null; prizeAmount: number },
  winner: { playerId: string; username: string } | null,
  log: Ev[],
  round: number
) {
  if (winner) {
    pushEv(log, { k: "win", name: winner.username, round });
    await awardPrize(tx, winner.playerId, g.prizeKind, g.prizeKey, g.prizeAmount);
    await tx.message.create({
      data: {
        toId: winner.playerId,
        fromName: "Game Room",
        subject: "You survived Russian Roulette",
        body: `You were the last one standing in ${g.title}. Your prize, ${giftLabel(g.prizeKind, g.prizeKey, g.prizeAmount)}, has been paid to you.`
      }
    });
  } else {
    pushEv(log, { k: "cancel", round });
  }
  await tx.russianRouletteGame.update({
    where: { id: g.id },
    data: { status: "finished", finishedAt: new Date(), nextPullAt: null, winnerName: winner?.username ?? null, log: log as unknown as Prisma.InputJsonValue }
  });
}

// Settles one pull if it is due. Safe to call from anywhere, as often as you like: only one caller wins each pull.
export async function advance(gameId: string): Promise<void> {
  const now = new Date();
  const peek = await prisma.russianRouletteGame.findUnique({ where: { id: gameId }, select: { status: true, nextPullAt: true } });
  if (!peek || peek.status !== "live" || !peek.nextPullAt || peek.nextPullAt > now) return;

  await prisma.$transaction(
    async (tx) => {
      const g = await tx.russianRouletteGame.findUnique({ where: { id: gameId }, include: { seats: true } });
      if (!g || g.status !== "live" || !g.nextPullAt || g.nextPullAt > new Date()) return;

      // Whoever gets this update in first settles the pull; anyone else stops here.
      const cas = await tx.russianRouletteGame.updateMany({
        where: { id: g.id, version: g.version, status: "live" },
        data: { version: { increment: 1 } }
      });
      if (cas.count !== 1) return;
            const log = logOf(g.log).slice();
      let round = g.round;
      let pullIndex = g.pullIndex;
      let bulletSlot = g.bulletSlot;
      let turnOrder = g.turnOrder;

      let alive = g.seats.filter((s) => s.alive).sort((a, b) => a.order - b.order);

      // Anyone who has died some other way since sitting down is out.
      const players = await tx.player.findMany({ where: { id: { in: alive.map((s) => s.playerId) } }, select: { id: true, health: true } });
      const healthy = new Set(players.filter((p) => p.health > 0).map((p) => p.id));
      const fell = alive.filter((s) => !healthy.has(s.playerId));
      for (const s of fell) {
        await tx.russianRouletteSeat.update({ where: { id: s.id }, data: { alive: false, diedRound: round } });
        pushEv(log, { k: "fell", name: s.username, round });
      }
      if (fell.length) {
        alive = alive.filter((s) => healthy.has(s.playerId));
        if (alive.length >= 2) {
          bulletSlot = rand(alive.length);
          pullIndex = 0;
        }
      }

      if (alive.length <= 1) {
        const w = alive[0] ?? null;
        await finish(tx, g, w ? { playerId: w.playerId, username: w.username } : null, log, round);
        return;
      }

      const cur = alive.find((s) => s.order >= turnOrder) ?? alive[0];

      if (pullIndex >= bulletSlot) {
        // Bang.
        await tx.russianRouletteSeat.update({ where: { id: cur.id }, data: { alive: false, diedRound: round } });
        await killFor(tx, cur.playerId, cur.username);
        pushEv(log, { k: "bang", name: cur.username, round });
        const left = alive.filter((s) => s.id !== cur.id);
        if (left.length <= 1) {
          const w = left[0] ?? null;
          await finish(tx, g, w ? { playerId: w.playerId, username: w.username } : null, log, round);
          return;
        }
        round += 1;
        pullIndex = 0;
        bulletSlot = rand(left.length);
        turnOrder = cur.order + 1;
      } else {
        pushEv(log, { k: "click", name: cur.username, round });
        pullIndex += 1;
        turnOrder = cur.order + 1;
      }

      await tx.russianRouletteGame.update({
        where: { id: g.id },
        data: { round, pullIndex, bulletSlot, turnOrder, nextPullAt: new Date(Date.now() + PULL_MS), log: log as unknown as Prisma.InputJsonValue }
      });
    },
    { timeout: 20000, maxWait: 10000 }
  );
}

// Settles every pull that is due, in every live game.
export async function advanceAll(): Promise<void> {
  const due = await prisma.russianRouletteGame.findMany({
    where: { status: "live", nextPullAt: { lte: new Date() } },
    select: { id: true }
  });
  for (const g of due) {
    try {
      await advance(g.id);
    } catch (err) {
      console.error("Russian roulette advance failed:", err);
    }
  }
}

// Who is watching: a player counts for 20 seconds after their screen last asked.
const watch = globalThis as unknown as { __rrRussianRouletteWatch?: Map<string, Map<string, number>> };
export function noteWatcher(gameId: string, userId: string): number {
  const all = (watch.__rrRussianRouletteWatch ??= new Map());
  const m = all.get(gameId) ?? new Map<string, number>();
  const now = Date.now();
  m.set(userId, now);
  for (const [u, t] of m) if (now - t > 20_000) m.delete(u);
  all.set(gameId, m);
  return m.size;
}
export function watcherCount(gameId: string): number {
  const m = watch.__rrRussianRouletteWatch?.get(gameId);
  if (!m) return 0;
  const now = Date.now();
  let n = 0;
  for (const t of m.values()) if (now - t <= 20_000) n++;
  return n;
}

export type SeatView = { username: string; order: number; alive: boolean; diedRound: number | null };
export type GameView = {
  id: string;
  title: string;
  status: string;
  seatCount: number;
  taken: number;
  prize: { label: string; kind: string; key: string | null; amount: number };
  hostName: string;
  round: number;
  rounds: number;
  nextPullAt: string | null;
  turnName: string | null;
  winnerName: string | null;
  watching: number;
  seats?: SeatView[];
  log?: Ev[];
  mine?: { seated: boolean; alive: boolean };
};

type FullGame = Prisma.RussianRouletteGameGetPayload<{ include: { seats: true } }>;

// What the app is shown. The bullet position and the turn counters never leave the server.
export function viewOf(g: FullGame, myPlayerId: string | null, detail: boolean): GameView {
  const seats = [...g.seats].sort((a, b) => a.order - b.order);
  const alive = seats.filter((s) => s.alive);
  const turn = g.status === "live" ? alive.find((s) => s.order >= g.turnOrder) ?? alive[0] ?? null : null;
  const mine = myPlayerId ? seats.find((s) => s.playerId === myPlayerId) : undefined;
  const v: GameView = {
    id: g.id,
    title: g.title,
    status: g.status,
    seatCount: g.seatCount,
    taken: seats.length,
    prize: { label: giftLabel(g.prizeKind, g.prizeKey, g.prizeAmount), kind: g.prizeKind, key: g.prizeKey, amount: g.prizeAmount },
    hostName: g.hostName,
    round: g.round,
    rounds: Math.max(1, g.seatCount - 1),
    nextPullAt: g.nextPullAt ? g.nextPullAt.toISOString() : null,
    turnName: turn ? turn.username : null,
    winnerName: g.winnerName,
    watching: watcherCount(g.id)
  };
  if (detail) {
    v.seats = seats.map((s) => ({ username: s.username, order: s.order, alive: s.alive, diedRound: s.diedRound }));
    v.log = logOf(g.log).slice(-40);
    v.mine = { seated: !!mine, alive: !!mine?.alive };
  }
  return v;
}
