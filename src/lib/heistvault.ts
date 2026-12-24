import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { giftLabel } from "@/lib/forumgift";
import { supplyOf, supplyType } from "@/lib/supplies";

// The Heist Vault in the Game Room. The rules, all decided here on the server:
// every round each player secretly picks one of nine safes. Two or more players on the same safe are caught and out.
// Players who pick a safe on their own clear the round. Players who don't lock in before the timer ends are caught.
// After the last round the prize is split between whoever is left. Nobody dies: being caught only puts you out of the game.

type Db = Prisma.TransactionClient;

export const SAFES = 9;
export const PICK_MS = 30_000; // time to choose each round
export const FIRST_PICK_MS = 45_000; // a little longer to settle in for round 1
export const REVEAL_MS = 15_000; // how long a result stays on screen
export const MIN_RANK = 3; // same as forum drops, so new throwaway accounts can't sit down
export const MAX_REPLAYS = 3; // if everyone is caught this many times in a row the game ends with no winner
export const LOG_KEEP = 80;

export type Ev = { t: string; k: "start" | "reveal" | "replay" | "win" | "cancel"; round?: number; names?: string[] };
export type Reveal = {
  round: number;
  picks: { username: string; safe: number | null }[];
  caught: string[];
  clean: string[];
  replay: boolean;
  final: boolean;
};

const shuffle = <T,>(a: T[]) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

function logOf(value: unknown): Ev[] {
  return Array.isArray(value) ? (value as Ev[]) : [];
}
function revealOf(value: unknown): Reveal | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Reveal) : null;
}
function pushEv(log: Ev[], ev: Omit<Ev, "t">) {
  log.push({ t: new Date().toISOString(), ...ev });
  while (log.length > LOG_KEEP) log.shift();
}

async function awardPrize(tx: Db, playerId: string, kind: string, key: string | null, amount: number) {
  if (amount <= 0) return;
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

type Seat = { id: string; playerId: string; username: string; order: number; alive: boolean; pick: number | null };
type GameRow = { id: string; title: string; prizeKind: string; prizeKey: string | null; prizeAmount: number };

// Ends the game and pays the prize, split between the winners. Cash and bullets are split evenly (to the whole number);
// gold and items are split in whole pieces, and any odd ones go to winners picked by chance.
async function finish(tx: Db, g: GameRow, winners: Seat[], log: Ev[], round: number, reveal: Reveal | null) {
  if (winners.length) {
    pushEv(log, { k: "win", round, names: winners.map((w) => w.username) });
    const n = winners.length;
    const whole = g.prizeKind === "gold" || g.prizeKind === "supply";
    const base = Math.floor(g.prizeAmount / n);
    const extra = whole ? g.prizeAmount - base * n : 0;
    const order = shuffle(winners);
    for (let i = 0; i < order.length; i++) {
      const w = order[i];
      const share = base + (i < extra ? 1 : 0);
      await awardPrize(tx, w.playerId, g.prizeKind, g.prizeKey, share);
      if (share > 0) {
        await tx.message.create({
          data: {
            toId: w.playerId,
            fromName: "Game Room",
            subject: "You cracked the Heist Vault",
            body: `You cleared every round of ${g.title}${n > 1 ? `, sharing the vault with ${n - 1} other${n > 2 ? "s" : ""}` : ""}. Your share, ${giftLabel(g.prizeKind, g.prizeKey, share)}, has been paid to you.`
          }
        });
      }
    }
  } else {
    pushEv(log, { k: "cancel", round });
  }
  await tx.heistGame.update({
    where: { id: g.id },
    data: {
      status: "finished",
      phase: "done",
      finishedAt: new Date(),
      phaseEndsAt: null,
      winners: winners.map((w) => w.username) as unknown as Prisma.InputJsonValue,
      ...(reveal ? { reveal: reveal as unknown as Prisma.InputJsonValue } : {}),
      log: log as unknown as Prisma.InputJsonValue
    }
  });
}

// Moves a game on if it is due: works out the round when the picking time is over (or everyone has locked in),
// or starts the next round when the result has been on screen long enough. Safe to call from anywhere, as often as you like.
export async function advance(gameId: string): Promise<void> {
  const now = new Date();
  const peek = await prisma.heistGame.findUnique({ where: { id: gameId }, select: { status: true, phase: true, phaseEndsAt: true } });
  if (!peek || peek.status !== "live" || !peek.phaseEndsAt) return;
  const due = peek.phaseEndsAt <= now;
  if (!due) {
    if (peek.phase !== "pick") return;
    const waiting = await prisma.heistSeat.count({ where: { gameId, alive: true, pick: null } });
    if (waiting > 0) return;
  }

  await prisma.$transaction(
    async (tx) => {
      const g = await tx.heistGame.findUnique({ where: { id: gameId }, include: { seats: true } });
      if (!g || g.status !== "live" || !g.phaseEndsAt || g.phase !== peek.phase) return;

      const cas = await tx.heistGame.updateMany({ where: { id: g.id, version: g.version, status: "live" }, data: { version: { increment: 1 } } });
      if (cas.count !== 1) return;

      const log = logOf(g.log).slice();
      const alive = g.seats.filter((s) => s.alive).sort((a, b) => a.order - b.order);

      if (g.phase === "reveal") {
