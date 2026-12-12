import { NextResponse } from "next/server";
import { denyIfDead } from "@/lib/alive";
import { hasBannedWord } from "@/lib/filter";
import { prisma } from "@/lib/prisma";
import { tooMany } from "@/lib/ratelimit";
import { getSessionUserId } from "@/lib/session";
import { newRoom, seatedIds, type Room } from "@/lib/holdem/room";
import { BIG_BLINDS, EMPTY_ROOM_MS, MAX_BUY_BB, MAX_ROOMS, MIN_BUY_BB } from "@/lib/holdem/server";

async function me() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });
  return player ? { userId, player } : null;
}

// The lobby: every open room, and which one (if any) the player is already sitting in.
export async function GET() {
  const who = await me();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  // Rooms nobody has sat in for a while are closed.
  await prisma.pokerRoom.deleteMany({
    where: { playerIds: { isEmpty: true }, lastActiveAt: { lt: new Date(Date.now() - EMPTY_ROOM_MS) } }
  });

  const rows = await prisma.pokerRoom.findMany({
    orderBy: [{ bigBlind: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, bigBlind: true, smallBlind: true, minBuyIn: true, maxBuyIn: true, playerIds: true, ownerId: true }
  });
  const rooms = rows.map((r: (typeof rows)[number]) => ({
    id: r.id,
    name: r.name,
    bigBlind: r.bigBlind,
    smallBlind: r.smallBlind,
    minBuyIn: r.minBuyIn,
    maxBuyIn: r.maxBuyIn,
    seated: r.playerIds.length,
    mine: r.ownerId === who.player.id,
    here: r.playerIds.includes(who.player.id)
  }));
  const here = rooms.find((r: { here: boolean }) => r.here)?.id ?? null;
  return NextResponse.json({ rooms, here, blinds: BIG_BLINDS, minBuyBB: MIN_BUY_BB, maxBuyBB: MAX_BUY_BB, seats: 9 });
}

// Open a new room at a stake of your choosing.
export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;
  const who = await me();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany("pokerroom:" + who.userId, 5, 60_000)) return NextResponse.json({ error: "Slow down." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { name?: unknown; bigBlind?: unknown };
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const bb = Number(body.bigBlind);
  if (name.length < 3 || name.length > 24) return NextResponse.json({ error: "Give the room a name of 3 to 24 letters." }, { status: 400 });
  if (hasBannedWord(name)) return NextResponse.json({ error: "Choose a different name." }, { status: 400 });
  if (!BIG_BLINDS.includes(bb)) return NextResponse.json({ error: "Choose one of the stakes on the list." }, { status: 400 });

  try {
    const id = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7770001)`; // one at a time, so the limits below hold
      if ((await tx.pokerRoom.count()) >= MAX_ROOMS) throw new Error("FULL");
      if (await tx.pokerRoom.findFirst({ where: { bigBlind: bb } })) throw new Error("STAKE");
      const sb = bb / 2;
      const room: Room = newRoom({ smallBlind: sb, bigBlind: bb });
      const made = await tx.pokerRoom.create({
        data: {
          name,
          ownerId: who.player.id,
          bigBlind: bb,
          smallBlind: sb,
          minBuyIn: bb * MIN_BUY_BB,
          maxBuyIn: bb * MAX_BUY_BB,
          state: room as unknown as object,
          playerIds: seatedIds(room)
        }
      });
      return made.id;
    });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (m === "FULL") return NextResponse.json({ error: "Too many rooms are open. Join one, or wait for one to close." }, { status: 400 });
    if (m === "STAKE") return NextResponse.json({ error: "There is already a room at those stakes. Join it, or pick other stakes." }, { status: 400 });
    throw e;
  }
}
