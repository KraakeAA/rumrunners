// The database side of the poker rooms: taking and paying chips, locking a room while it changes,
// and remembering who is looking at which table.
import { randomInt } from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { credit } from "@/lib/wallet";
import { needsTick, removePlayer, seatedIds, tick, type Credit, type Room } from "@/lib/holdem/room";

type Tx = Prisma.TransactionClient;
const asJson = (v: unknown) => v as unknown as object;

// Big blinds a player can pick when opening a room. The small blind is half. Buy-in is 20 to 100 big blinds.
export const BIG_BLINDS = [
  10, 20, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 5_000_000, 10_000_000,
  50_000_000, 100_000_000, 500_000_000, 1_000_000_000
];
export const MIN_BUY_BB = 20;
export const MAX_BUY_BB = 100;
export const MAX_ROOMS = 30;
export const EMPTY_ROOM_MS = 10 * 60_000;

export class UserError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const rng = (n: number) => randomInt(n);

// ---- who has looked at which table lately. Kept in memory (one server), so a plain look costs no database write.
const g = globalThis as unknown as { __pokerSeen?: Map<string, number>; __pokerDead?: Map<string, number> };
const seenMem: Map<string, number> = (g.__pokerSeen ??= new Map());
const deadMem: Map<string, number> = (g.__pokerDead ??= new Map());

export function markSeen(roomId: string, playerId: string, now: number) {
  seenMem.set(`${roomId}|${playerId}`, now);
  if (seenMem.size > 5000) for (const [k, t] of seenMem) if (now - t > 10 * 60_000) seenMem.delete(k);
}

export function mergeSeen(roomId: string, room: Room) {
  for (const s of room.table.seats) {
    if (!s) continue;
    const m = seenMem.get(`${roomId}|${s.playerId}`);
    if (m && m > (room.seen[s.playerId] ?? 0)) room.seen[s.playerId] = m;
  }
}

// Players at this table who have died. Asked at most every ten seconds per room.
export async function deadAt(roomId: string, room: Room, now: number): Promise<Set<string>> {
  const last = deadMem.get(roomId) ?? 0;
  if (now - last < 10_000) return new Set();
  deadMem.set(roomId, now);
  const ids = seatedIds(room);
  if (ids.length === 0) return new Set();
  const rows = await prisma.player.findMany({ where: { id: { in: ids }, health: { lte: 0 } }, select: { id: true } });
  return new Set(rows.map((r: { id: string }) => r.id));
}

type Row = { id: string; name: string; ownerId: string; bigBlind: number; smallBlind: number; minBuyIn: number; maxBuyIn: number; state: unknown };

async function lockRoom(tx: Tx, id: string): Promise<Row> {
  await tx.$queryRaw`SELECT id FROM "PokerRoom" WHERE id = ${id} FOR UPDATE`;
  const row = (await tx.pokerRoom.findUnique({ where: { id } })) as Row | null;
  if (!row) throw new UserError("That room has closed.", 404);
  return row;
}

async function saveRoom(tx: Tx, id: string, room: Room, touch: boolean) {
  await tx.pokerRoom.update({
    where: { id },
    data: {
      state: asJson(room),
      rev: room.rev,
      playerIds: seatedIds(room),
      ...(touch ? { lastActiveAt: new Date() } : {})
    }
  });
}

// Runs `fn` on a room while it is locked, then lets time pass (next hand, folding the idle),
// pays or collects any chips, and saves it. Throw a UserError inside `fn` to undo everything.
export async function withRoom<T>(
  id: string,
  dead: Set<string>,
  fn: (tx: Tx, room: Room, row: Row, credits: Credit[], now: number) => Promise<T>
): Promise<{ room: Room; out: T; row: Row }> {
  return prisma.$transaction(
    async (tx: Tx) => {
      const row = await lockRoom(tx, id);
      const room = row.state as Room;
      const now = Date.now();
      mergeSeen(id, room);
      const credits: Credit[] = [];
      const out = await fn(tx, room, row, credits, now);
      if (needsTick(room, now) || dead.size > 0) tick(room, now, rng, dead, credits);
      for (const c of credits) await credit(tx, c.playerId, "cash", c.amount);
      await saveRoom(tx, id, room, seatedIds(room).length > 0);
      return { room, out, row };
    },
    { maxWait: 5000, timeout: 10000 }
  );
}

// A player starts a new life: any seat they hold is given up and the chips are lost with the old life.
export async function dropPokerSeats(tx: Tx, playerId: string) {
  const rooms = (await tx.pokerRoom.findMany({ where: { playerIds: { has: playerId } }, select: { id: true } })) as { id: string }[];
  for (const r of rooms) {
    const row = await lockRoom(tx, r.id);
    const room = row.state as Room;
    const credits: Credit[] = [];
    removePlayer(room, Date.now(), playerId, credits, true);
    await saveRoom(tx, r.id, room, false);
  }
}

// Called when a dead player starts a new life, before the old one is wiped: their seat goes, and the chips with it.
export async function dropPokerSeatsForRebirth(userId: string) {
  const p = await prisma.player.findUnique({ where: { userId }, select: { id: true, health: true } });
  if (!p || p.health > 0) return;
  await prisma.$transaction(async (tx: Tx) => {
    await dropPokerSeats(tx, p.id);
  });
}
