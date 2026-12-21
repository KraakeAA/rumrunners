import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { denyIfUnverified } from "@/lib/verified";
import { BANNED_MESSAGE, hasBannedWord } from "@/lib/filter";
import { staffLevel } from "@/lib/staff";
import { tooMany } from "@/lib/ratelimit";

type Ctx = { params: Promise<{ id: string }> };

const SHOWN = 40;
const MAX_LEN = 200;

async function who(userId: string) {
  return prisma.player.findUnique({
    where: { userId },
    select: { id: true, username: true, user: { select: { isAdmin: true, staffRole: true } } }
  });
}

// Table talk for one poker room. ?since= is the time (in ms) of the newest line the screen already has.
export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany("pokerchatview:" + userId, 40, 10_000)) return NextResponse.json({ error: "Slow down." }, { status: 429 });
  const me = await who(userId);
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const since = Number(new URL(req.url).searchParams.get("since")) || 0;
  const blocks = await prisma.mailBlock.findMany({ where: { blockerId: me.id }, select: { blockedId: true } });
  const blockedIds = blocks.map((b) => b.blockedId);

  const rows = await prisma.pokerChatLine.findMany({
    where: {
      roomId: id,
      ...(since ? { createdAt: { gt: new Date(since) } } : {}),
      ...(blockedIds.length ? { authorId: { notIn: blockedIds } } : {})
    },
    orderBy: { createdAt: "desc" },
    take: SHOWN,
    select: { id: true, authorId: true, name: true, body: true, createdAt: true }
  });
  return NextResponse.json(
    {
      lines: rows.reverse().map((r) => ({ id: r.id, name: r.name, body: r.body, mine: r.authorId === me.id, at: r.createdAt.getTime() }))
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const dead = await denyIfDead();
  if (dead) return dead;
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const unverified = await denyIfUnverified(userId);
  if (unverified) return unverified;
  const me = await who(userId);
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  const staff = staffLevel(me.user);

  if (staff < 2 && (tooMany(`pchat-gap:${me.id}`, 1, 1500) || tooMany(`pchat-burst:${me.id}`, 6, 20_000))) {
    return NextResponse.json({ error: "Slow down." }, { status: 429 });
  }

  const room = await prisma.pokerRoom.findUnique({ where: { id }, select: { id: true } });
  if (!room) return NextResponse.json({ error: "That room has closed." }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const text = String(body.body ?? "").replace(/\s+/g, " ").trim().replace(/\[\[/g, "[ [");
  if (!text) return NextResponse.json({ error: "Type something first." }, { status: 400 });
  if (text.length > MAX_LEN) return NextResponse.json({ error: `Table talk can be up to ${MAX_LEN} characters.` }, { status: 400 });
  if (hasBannedWord(text)) return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });
  if (staff < 2) {
    if (/(.)\1{7,}/i.test(text)) return NextResponse.json({ error: "Too many repeated letters." }, { status: 400 });
    if (/(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|co|uk|io|gg|ly|xyz|me|tv|ru)\b)/i.test(text)) {
      return NextResponse.json({ error: "Links aren't allowed in chat." }, { status: 400 });
    }
  }

  await prisma.pokerChatLine.create({ data: { roomId: id, authorId: me.id, name: me.username, body: text } });
  return NextResponse.json({ ok: true });
}
