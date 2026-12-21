import { NextResponse } from "next/server";
import { sharesWithPlayer, SAME_CONNECTION_MESSAGE } from "@/lib/sameconn";
import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { tooMany } from "@/lib/ratelimit";
import { getSessionUserId } from "@/lib/session";
import { act, leave, needsTick, rebuy, seatOf, seatedIds, sit, view, type Room } from "@/lib/holdem/room";
import type { Action } from "@/lib/holdem/engine";
import { debit } from "@/lib/wallet";
import { deadAt, markSeen, mergeSeen, UserError, withRoom } from "@/lib/holdem/server";

async function me() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true, money: true, jailUntil: true } });
  return player ? { userId, player } : null;
}

type Ctx = { params: Promise<{ id: string }> };

function reply(room: Room, row: { id: string; name: string; bigBlind: number; smallBlind: number; minBuyIn: number; maxBuyIn: number }, playerId: string, cash: number) {
  return {
    room: { id: row.id, name: row.name, bigBlind: row.bigBlind, smallBlind: row.smallBlind, minBuyIn: row.minBuyIn, maxBuyIn: row.maxBuyIn },
    table: view(room, playerId, Date.now()),
    cash
  };
}

// Look at the table. `?v=` is the version the screen already has: if nothing has changed it just says so.
export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const who = await me();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany("pokerview:" + who.userId, 90, 10_000)) return NextResponse.json({ error: "Slow down." }, { status: 429 });

  const now = Date.now();
  markSeen(id, who.player.id, now);
  let row = await prisma.pokerRoom.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ error: "That room has closed.", closed: true }, { status: 404 });
  let room = row.state as unknown as Room;
  mergeSeen(id, room);
  const dead = await deadAt(id, room, now);
  if (dead.size > 0 || needsTick(room, now)) {
    const res = await withRoom(id, dead, async () => null).catch((e: unknown) => {
      if (e instanceof UserError) return null;
      throw e;
    });
    if (!res) return NextResponse.json({ error: "That room has closed.", closed: true }, { status: 404 });
    room = res.room;
    row = res.row as typeof row;
  }
  const v = Number(new URL(req.url).searchParams.get("v"));
  const seatChanged = Number.isFinite(v) && v === room.rev;
  // Timers on the screen tick down by themselves, so an unchanged table only needs the cash and version.
  if (seatChanged) {
    const t = view(room, who.player.id, Date.now());
    return NextResponse.json({ same: true, rev: room.rev, clockMsLeft: t.clockMsLeft, nextHandInMs: t.nextHandInMs, cash: who.player.money });
  }
  return NextResponse.json(reply(room, row, who.player.id, who.player.money));
}

type Body = { action?: unknown; seat?: unknown; amount?: unknown; move?: unknown };

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const dead = await denyIfDead();
  if (dead) return dead;
  const who = await me();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany("poker:" + who.userId, 60, 10_000)) return NextResponse.json({ error: "Slow down." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as Body;
  const kind = body.action;
  const pid = who.player.id;
  markSeen(id, pid, Date.now());

  try {
    const res = await withRoom(id, new Set(), async (tx, room, row, credits, now) => {
      if (kind === "sit" || kind === "rebuy") {
        await lockPlayer(tx, who.userId);
        // Poker can be played from a cell: being in jail doesn't stop you sitting down or adding chips.
        const amount = Number(body.amount);
        if (!Number.isSafeInteger(amount) || amount <= 0) throw new UserError("Choose an amount.");
        if (kind === "sit") {
          const seat = Number(body.seat);
          if (!Number.isInteger(seat) || seat < 0 || seat > 8) throw new UserError("Choose a seat.");
          if (seatOf(room, pid) >= 0) throw new UserError("You are already sitting here.");
          for (const other of seatedIds(room)) {
            if (other !== pid && (await sharesWithPlayer(who.userId, other))) throw new UserError("You can't sit at a table with a player on the same connection as you.");
          }
          const elsewhere = await tx.pokerRoom.findFirst({ where: { playerIds: { has: pid }, NOT: { id } }, select: { name: true } });
          if (elsewhere) throw new UserError(`You are already sitting at ${elsewhere.name}. Leave that table first.`);
          const err = sit(room, now, seat, pid, who.player.username, amount, { min: row.minBuyIn, max: row.maxBuyIn });
          if (err) throw new UserError(err);
        } else {
          const err = rebuy(room, now, pid, amount, row.maxBuyIn);
          if (err) throw new UserError(err);
        }
        if (!(await debit(tx, pid, "cash", amount))) throw new UserError("You haven't got that much cash on you.");
        return null;
      }
      if (kind === "act") {
        const m = (body.move ?? {}) as { type?: unknown; amount?: unknown };
        const type = String(m.type);
        if (!["fold", "check", "call", "raise", "allin"].includes(type)) throw new UserError("Not a move.");
        const a: Action = { type: type as Action["type"] };
        if (type === "raise") {
          const n = Number(m.amount);
          if (!Number.isSafeInteger(n)) throw new UserError("Choose an amount.");
          a.amount = n;
        }
        const err = act(room, now, pid, a, credits);
        if (err) throw new UserError(err);
        return null;
      }
      if (kind === "leave") {
        const err = leave(room, now, pid, credits);
        if (err) throw new UserError(err);
        return null;
      }
      throw new UserError("Not an action.");
    });
    const cash = (await prisma.player.findUnique({ where: { id: pid }, select: { money: true } }))?.money ?? 0;
    return NextResponse.json({ ok: true, ...reply(res.room, res.row, pid, cash) });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
