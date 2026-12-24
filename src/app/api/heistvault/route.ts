import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { isAdminUser } from "@/lib/admin-bypass";
import { cleanGift } from "@/lib/forumgift";
import { advance, advanceAll, noteWatcher, viewOf, FIRST_PICK_MS, MIN_RANK, SAFES, type Ev } from "@/lib/heistvault";
import { RANKS } from "@/lib/ranks";
import { isHeadAdmin } from "@/lib/staff";

// The Game Room: the Heist Vault hosted by an admin. The list, one game, and the actions (create, join, leave, start, pick, cancel).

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
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    const admin = await isAdminUser(userId);
    const id = request.nextUrl.searchParams.get("id");

    if (id) {
      await advance(id).catch((e) => console.error("Heist Vault advance failed:", e));
      const g = await prisma.heistGame.findUnique({ where: { id }, include: { seats: true } });
      if (!g) return fail("That game doesn't exist.", 404);
      noteWatcher(g.id, userId);
      return NextResponse.json({ game: viewOf(g, me?.id ?? null, true), isAdmin: admin, serverNow: new Date().toISOString() });
    }

    await advanceAll().catch(() => {});
    const games = await prisma.heistGame.findMany({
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
    console.error("Heist Vault load error:", err);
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
      if (![4, 5, 6, 8].includes(seatCount)) return fail("A game has 4, 5, 6 or 8 players.");
      const rounds = Math.floor(Number(body.rounds));
      if (![1, 2, 3].includes(rounds)) return fail("A game has 1, 2 or 3 rounds.");
      const cleaned = cleanGift(body.prize);
      if ("error" in cleaned) return fail(cleaned.error);
      // Same rule as forum drops: only the head administrator can give gold.
      if (cleaned.gift.kind === "gold") {
        const u = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } });
        if (!isHeadAdmin(u)) return fail("Only the head administrator can give gold.", 403);
      }
      const open = await prisma.heistGame.count({ where: { status: { in: ["lobby", "live"] } } });
      if (open >= 3) return fail("There are already three games open. Finish or cancel one first.");
      const g = await prisma.heistGame.create({
        data: {
          title,
          seatCount,
          rounds,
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
        const lock = await tx.heistGame.updateMany({ where: { id: gameId, status: "lobby" }, data: { version: { increment: 1 } } });
        if (lock.count !== 1) throw new Error("CLOSED");
        const g = await tx.heistGame.findUnique({ where: { id: gameId }, include: { seats: true } });
                if (!g) throw new Error("CLOSED");
        if (g.seats.some((s) => s.playerId === me.id)) throw new Error("SEATED");
        if (g.seats.length >= g.seatCount) throw new Error("FULL");
        const other = await tx.heistSeat.findFirst({ where: { playerId: me.id, alive: true, game: { status: { in: ["lobby", "live"] } } } });
        if (other) throw new Error("OTHER");
        const order = g.seats.reduce((m, s) => Math.max(m, s.order), -1) + 1;
        await tx.heistSeat.create({ data: { gameId, playerId: me.id, username: me.username, order } });
      });
      return NextResponse.json({ ok: true, message: "You have a seat. Stay close." });
    }

    if (action === "leave") {
      await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const g = await tx.heistGame.findUnique({ where: { id: gameId }, select: { status: true } });
        if (!g || g.status !== "lobby") throw new Error("STARTED");
        await tx.heistGame.update({ where: { id: gameId }, data: { version: { increment: 1 } } });
        await tx.heistSeat.deleteMany({ where: { gameId, playerId: me.id } });
      });
      return NextResponse.json({ ok: true, message: "You left the game." });
    }

    if (action === "start") {
      if (!admin) return fail("Only an admin can start the game.", 403);
      await prisma.$transaction(async (tx) => {
        const lock = await tx.heistGame.updateMany({ where: { id: gameId, status: "lobby" }, data: { version: { increment: 1 } } });
        if (lock.count !== 1) throw new Error("CLOSED");
        const g = await tx.heistGame.findUnique({ where: { id: gameId }, include: { seats: true } });
        if (!g) throw new Error("CLOSED");
        // Anyone who died since sitting down is removed before the game starts.
        const players = await tx.player.findMany({ where: { id: { in: g.seats.map((s) => s.playerId) } }, select: { id: true, health: true } });
        const ok = new Set(players.filter((p) => p.health > 0).map((p) => p.id));
        const keep = g.seats.filter((s) => ok.has(s.playerId));
        for (const s of g.seats) if (!ok.has(s.playerId)) await tx.heistSeat.delete({ where: { id: s.id } });
        if (keep.length < 3) throw new Error("FEW");
        const drawn = shuffle(keep);
        for (let i = 0; i < drawn.length; i++) await tx.heistSeat.update({ where: { id: drawn[i].id }, data: { order: i } });
        const log: Ev[] = [{ t: new Date().toISOString(), k: "start", round: 1 }];
        await tx.heistGame.update({
          where: { id: gameId },
          data: {
            status: "live",
            seatCount: drawn.length,
            startedAt: new Date(),
            round: 1,
            phase: "pick",
            replays: 0,
            phaseEndsAt: new Date(Date.now() + FIRST_PICK_MS),
            log: log as unknown as object
          }
        });
        for (const s of drawn) {
          await tx.message.create({
            data: {
              toId: s.playerId,
              fromName: "Game Room",
              subject: "The Heist Vault is starting",
              body: `${g.title} has begun. Open the Game Room and lock in a safe. Pick one nobody else picks, or the police catch you. Good luck.`
            }
          });
        }
      });
      return NextResponse.json({ ok: true, message: "The game is live. Players are picking their safes." });
    }

    if (action === "pick") {
      const safe = Math.floor(Number(body.safe));
      if (!Number.isFinite(safe) || safe < 1 || safe > SAFES) return fail("Choose one of the nine safes.");
      // Locks in only while the game is live, the picking time is still running and this player hasn't locked in yet.
      const done = await prisma.heistSeat.updateMany({
        where: {
          gameId,
          playerId: me.id,
          alive: true,
          pick: null,
          game: { status: "live", phase: "pick", phaseEndsAt: { gt: new Date() } }
        },
        data: { pick: safe }
      });
      if (done.count !== 1) return fail("You can't lock in right now.", 409);
      return NextResponse.json({ ok: true, message: `Locked in safe ${safe}.` });
    }

    if (action === "cancel") {
      if (!admin) return fail("Only an admin can cancel a game.", 403);
      const done = await prisma.heistGame.updateMany({
        where: { id: gameId, status: { in: ["lobby", "live"] } },
        data: { status: "cancelled", phase: "done", phaseEndsAt: null, finishedAt: new Date(), version: { increment: 1 } }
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
      FEW: "At least three living players must be seated to start."
    };
    if (known[m]) return fail(known[m], 409);
    if (typeof err === "object" && err && "code" in err && (err as { code?: string }).code === "P2002") return fail("You already have a seat.", 409);
    console.error("Heist Vault action error:", err);
    return fail("Unable to do that right now.", 500);
  }
}
