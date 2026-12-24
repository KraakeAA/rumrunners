import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isAdminUser } from "@/lib/admin-bypass";

// Chat for a Game Room game. Anyone signed in can read it and, while alive, write in it. The host's lines are marked.
// An admin can remove a line. Nothing here touches the game itself.

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const MAX_LEN = 200;
const KEEP_DAYS = 14;

async function gameOf(kind: string, id: string): Promise<{ hostName: string; status: string } | null> {
  if (kind === "roulette") {
    return prisma.russianRouletteGame.findUnique({ where: { id }, select: { hostName: true, status: true } });
  }
  if (kind === "heist") {
    return prisma.heistGame.findUnique({ where: { id }, select: { hostName: true, status: true } });
  }
  return null;
}

export async function GET(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return fail("Sign in first.", 401);
  const kind = request.nextUrl.searchParams.get("kind") ?? "";
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const since = request.nextUrl.searchParams.get("since");
  if (!id || !(await gameOf(kind, id))) return fail("That game doesn't exist.", 404);

  const sinceDate = since ? new Date(since) : null;
  const rows = await prisma.gameChat.findMany({
    where: { gameId: id, ...(sinceDate && !Number.isNaN(sinceDate.getTime()) ? { createdAt: { gt: sinceDate } } : {}) },
    orderBy: { createdAt: sinceDate ? "asc" : "desc" },
    take: 60
  });
  const list = sinceDate ? rows : rows.reverse();
  return NextResponse.json(
    { messages: list.map((m) => ({ id: m.id, name: m.name, host: m.isHost, body: m.body, t: m.createdAt.toISOString() })) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return fail("Sign in first.", 401);
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "send";
    const kind = typeof body.kind === "string" ? body.kind : "";
    const id = typeof body.id === "string" ? body.id : "";

    if (action === "delete") {
      if (!(await isAdminUser(userId))) return fail("Only an admin can remove a line.", 403);
      const lineId = typeof body.lineId === "string" ? body.lineId : "";
      if (!lineId) return fail("Choose a line.");
      await prisma.gameChat.deleteMany({ where: { id: lineId } });
      return NextResponse.json({ ok: true });
    }

    const game = id ? await gameOf(kind, id) : null;
    if (!game) return fail("That game doesn't exist.", 404);
    if (game.status === "cancelled") return fail("This game is over.");

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true, health: true } });
    if (!me) return fail("Player not found.", 404);
    const isHost = me.username === game.hostName;
    if (me.health <= 0 && !isHost) return fail("The dead don't talk.", 403);

    const text = (typeof body.body === "string" ? body.body : "").replace(/\s+/g, " ").trim().slice(0, MAX_LEN);
    if (!text) return fail("Write something first.");

    // One line every two seconds, per player.
    const last = await prisma.gameChat.findFirst({ where: { playerId: me.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    if (last && Date.now() - last.createdAt.getTime() < 2000) return fail("Slow down a little.", 429);

    await prisma.gameChat.create({ data: { kind, gameId: id, playerId: me.id, name: me.username, isHost, body: text } });
    // Old lines are cleared out now and then.
    if (Math.random() < 0.05) {
      await prisma.gameChat.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86400000) } } }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Game chat error:", err);
    return fail("Unable to send that right now.", 500);
  }
}
