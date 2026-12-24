import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { isAdminUser } from "@/lib/admin-bypass";
import { cleanGift } from "@/lib/forumgift";
import { advance, advanceAll, noteWatcher, viewOf, MIN_RANK, START_DELAY_MS, type Ev } from "@/lib/russianroulette";
import { RANKS } from "@/lib/ranks";

// The Game Room: Russian roulette hosted by an admin. The list, one game, and the actions (create, join, leave, start, cancel).

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const shuffle = <T,>(a: T[]) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

export async function GET(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return fail("Sign in first.", 401);

  try {
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, health: true } });
    const admin = await isAdminUser(userId);
    const id = request.nextUrl.searchParams.get("id");

    if (id) {
      await advance(id).catch((e) => console.error("Russian roulette advance failed:", e));
      const g = await prisma.russianRouletteGame.findUnique({ where: { id }, include: { seats: true } });
      if (!g) return fail("That game doesn't exist.", 404);
      noteWatcher(g.id, userId);
      return NextResponse.json({ game: viewOf(g, me?.id ?? null, true), isAdmin: admin, serverNow: new Date().toISOString() });
    }

    await advanceAll().catch(() => {});
    const games = await prisma.russianRouletteGame.findMany({
      where: { OR: [{ status: { in: ["lobby", "live"] } }, { status: "finished", finishedAt: { gte: new Date(Date.now() - 14 * 86400000) } }] },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { seats: true }
    });
    return NextResponse.json({
      games: games.map((g) => viewOf(g, me?.id ?? null, false)),
      isAdmin: admin,
      serverNow: new Date().toISOString()
    });
  } catch (err) {
    console.error("Russian roulette load error:", err);
    return fail("Unable to load the Game Room right now.", 500);
  }
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return fail("Sign in first.", 401);

  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";
    const gameId = typeof body.id === "string" ? body.id : "";
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true, health: true, rankLevel: true } });
    if (!me) return fail("Player not found.", 404);
    const admin = await isAdminUser(userId);

    if (action === "create") {
      if (!admin) return fail("Only an admin can host a game.", 403);
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 60) : "";
      if (title.length < 3) return fail("Give the game a title.");
      const seatCount = Math.floor(Number(body.seats));
      if (!Number.isFinite(seatCount) || seatCount < 2 || seatCount > 6) return fail("A game has between 2 and 6 seats.");
      const cleaned = cleanGift(body.prize);
      if ("error" in cleaned) return fail(cleaned.error);
      const open = await prisma.russianRouletteGame.count({ where: { status: { in: ["lobby", "live"] } } });
      if (open >= 3) return fail("There are already three games open. Finish or cancel one first.");
      const g = await prisma.russianRouletteGame.create({
        data: {
          title,
          seatCount,
          prizeKind: cleaned.gift.kind,
          prizeKey: cleaned.gift.key ?? null,
          prizeAmount: cleaned.gift.amount,
          hostName: me.username
        }
      });
      return NextResponse.json({ ok: true, id: g.id, message: "The game is open. Players can take a seat." });
    }

    if (!gameId) return fail("Choose a game.");

    if (action === "join") {
      if (admin) return fail("Hosts can't play in their own game.", 403);
      if (me.health <= 0) return fail("You're dead.", 403);
      if (me.rankLevel < MIN_RANK) return fail(`You need to reach ${RANKS[MIN_RANK - 1]} (rank ${MIN_RANK}) to take a seat.`, 403);
      await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        // Serialise everyone sitting at this game.
        const lock = await tx.russianRouletteGame.updateMany({ where: { id: gameId, status: "lobby" }, data: { version: { increment: 1 } } });
        if (lock.count !== 1) throw new Error("CLOSED");
        const g = await tx.russianRouletteGame.findUnique({ where: { id: gameId }, include: { seats: true } });
        if (!g) throw new Error("CLOSED");
        if (g.seats.some((s) => s.playerId === me.id)) throw new Error("SEATED");
        if (g.seats.length >= g.seatCount) throw new Error("FULL");
        const other = await tx.russianRouletteSeat.findFirst({ where: { playerId: me.id, alive: true, game: { status: { in: ["lobby", "live"] } } } });
        if (other) throw new Error("OTHER");
        const order = g.seats.reduce((m, s) => Math.max(m, s.order), -1) + 1;
        await tx.russianRouletteSeat.create({ data: { gameId, playerId: me.id, username: me.username, order } });
      });
      return NextResponse.json({ ok: true, message: "You have a seat. Stay close." });
    }

    if (action === "leave") {
      await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const g = await tx.russianRouletteGame.findUnique({ where: { id: gameId }, select: { status: true } });
        if (!g || g.status !== "lobby") throw new Error("STARTED");
        await tx.russianRouletteGame.update({ where: { id: gameId }, data: { version: { increment: 1 } } });
        await tx.russianRouletteSeat.deleteMany({ where: { gameId, playerId: me.id } });
      });
      return NextResponse.json({ ok: true, message: "You left the game." });
    }

    if (action === "start") {
      if (!admin) return fail("Only an admin can start the game.", 403);
      await prisma.$transaction(async (tx) => {
        const lock = await tx.russianRouletteGame.updateMany({ where: { id: gameId, status: "lobby" }, data: { version: { increment: 1 } } });
        if (lock.count !== 1) throw new Error("CLOSED");
        const g = await tx.russianRouletteGame.findUnique({ where: { id: gameId }, include: { seats: true } });
        if (!g) throw new Error("CLOSED");
        if (g.seats.length < 2) throw new Error("FEW");
        // Anyone who died since sitting down is removed before the gun is loaded.
        const players = await tx.player.findMany({ where: { id: { in: g.seats.map((s) => s.playerId) } }, select: { id: true, health: true } });
        const ok = new Set(players.filter((p) => p.health > 0).map((p) => p.id));
        const keep = g.seats.filter((s) => ok.has(s.playerId));
        for (const s of g.seats) if (!ok.has(s.playerId)) await tx.russianRouletteSeat.delete({ where: { id: s.id } });
        if (keep.length < 2) throw new Error("FEW");
        // The host can't pick who sits where: the order is drawn here.
        const drawn = shuffle(keep);
        for (let i = 0; i < drawn.length; i++) await tx.russianRouletteSeat.update({ where: { id: drawn[i].id }, data: { order: i } });
        const log: Ev[] = [{ t: new Date().toISOString(), k: "start", round: 1 }];
        await tx.russianRouletteGame.update({
          where: { id: gameId },
          data: {
            status: "live",
            seatCount: drawn.length,
            startedAt: new Date(),
            round: 1,
            pullIndex: 0,
            bulletSlot: Math.floor(Math.random() * drawn.length),
            turnOrder: 0,
            nextPullAt: new Date(Date.now() + START_DELAY_MS),
            log: log as unknown as object
          }
        });
        for (const s of drawn) {
          await tx.message.create({
            data: {
              toId: s.playerId,
              fromName: "Game Room",
              subject: "Russian Roulette is starting",
              body: `${g.title} has begun. The first trigger is pulled in a minute, then one every minute. Open the Game Room to watch. Good luck.`
            }
          });
        }
      });
      return NextResponse.json({ ok: true, message: "The game is live. First pull in one minute." });
    }

    if (action === "cancel") {
      if (!admin) return fail("Only an admin can cancel a game.", 403);
      const done = await prisma.russianRouletteGame.updateMany({
        where: { id: gameId, status: { in: ["lobby", "live"] } },
        data: { status: "cancelled", nextPullAt: null, finishedAt: new Date(), version: { increment: 1 } }
      });
      if (done.count !== 1) return fail("That game is already over.");
      return NextResponse.json({ ok: true, message: "The game was cancelled." });
    }

    return fail("Unknown action.");
  } catch (err) {
    const m = err instanceof Error ? err.message : "";
    const known: Record<string, string> = {
      CLOSED: "That game isn't open any more.",
      SEATED: "You already have a seat.",
      FULL: "The game is full.",
      OTHER: "You already have a seat in another game.",
      STARTED: "The game has already started.",
      FEW: "At least two living players must be seated to start."
    };
    if (known[m]) return fail(known[m], 409);
    if (typeof err === "object" && err && "code" in err && (err as { code?: string }).code === "P2002") return fail("You already have a seat.", 409);
    console.error("Russian roulette action error:", err);
    return fail("Unable to do that right now.", 500);
  }
}
