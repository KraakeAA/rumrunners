import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { denyIfUnverified } from "@/lib/verified";
import { BANNED_MESSAGE, hasBannedWord } from "@/lib/filter";
import { staffLevel } from "@/lib/staff";
import { jailRemaining } from "@/lib/jail";
import { tooMany } from "@/lib/ratelimit";

const SHOWN = 60; // lines shown
const MAX_LEN = 300;
const KEEP_DAYS = 7;

async function who(userId: string) {
  const me = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, username: true, jailUntil: true, user: { select: { emailVerifiedAt: true, isAdmin: true, staffRole: true } } }
  });
  return me;
}

// The latest lines in the global chat. Lines from players you have blocked are left out.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const me = await who(userId);
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const staff = staffLevel(me.user);
  const blocks = await prisma.mailBlock.findMany({ where: { blockerId: me.id }, select: { blockedId: true } });
  const blockedIds = blocks.map((b) => b.blockedId);

  const rows = await prisma.chatMessage.findMany({
    where: blockedIds.length ? { authorId: { notIn: blockedIds } } : {},
    orderBy: { createdAt: "desc" },
    take: SHOWN,
    select: {
      id: true,
      body: true,
      reports: true,
      createdAt: true,
      author: { select: { id: true, username: true, rank: true, crew: { select: { name: true, color: true } }, user: { select: { isAdmin: true, staffRole: true } } } }
    }
  });

  return NextResponse.json(
    {
    canPost: Boolean(me.user.emailVerifiedAt) || staff >= 2,
    staff,
    me: me.username,
    messages: rows
      .reverse()
      .map((m) => ({
        id: m.id,
        name: m.author.username,
        rank: m.author.rank,
        crew: m.author.crew?.name ?? "",
        crewColor: m.author.crew?.color ?? "",
        role: staffLevel(m.author.user) >= 3 ? "Admin" : staffLevel(m.author.user) === 2 ? "Mod" : "",
        body: m.body,
        mine: m.author.id === me.id,
        reports: staff >= 2 ? m.reports : 0,
        at: m.createdAt.toISOString()
      }))
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const me = await who(userId);
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const staff = staffLevel(me.user);
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  if (action === "send") {
    const unverified = await denyIfUnverified(userId);
    if (unverified) return unverified;

    if (staff < 2 && jailRemaining(me.jailUntil, new Date()) > 0) {
      return NextResponse.json({ error: "You can't chat while you're locked up." }, { status: 403 });
    }

    // One line a second, and no more than ten in half a minute. Staff are never held up.
    if (staff < 2 && (tooMany(`chat-gap:${me.id}`, 1, 1000) || tooMany(`chat-burst:${me.id}`, 10, 30_000))) {
      return NextResponse.json({ error: "Slow down." }, { status: 429 });
    }

    // One line only. A player's own "[[" is broken up so it can never act as one of the game's name tags.
    const text = String(body.body ?? "").replace(/\s+/g, " ").trim().replace(/\[\[/g, "[ [");
    if (!text) return NextResponse.json({ error: "Type something first." }, { status: 400 });
    if (text.length > MAX_LEN) {
      return NextResponse.json({ error: `Chat lines can be up to ${MAX_LEN} characters.` }, { status: 400 });
    }
    if (hasBannedWord(text)) return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });

    await prisma.chatMessage.create({ data: { authorId: me.id, body: text } });

    // Now and then, clear out old lines so the table stays small.
    if (Math.random() < 0.02) {
      await prisma.chatMessage
        .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } } })
        .catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "report") {
    const id = String(body.id ?? "");
    const msg = await prisma.chatMessage.findUnique({ where: { id }, select: { id: true, authorId: true } });
    if (!msg) return NextResponse.json({ error: "That line has gone." }, { status: 404 });
    if (msg.authorId === me.id) return NextResponse.json({ error: "You can't report your own line." }, { status: 400 });

    try {
      await prisma.$transaction([
        prisma.chatReport.create({ data: { messageId: id, reporterId: me.id } }),
        prisma.chatMessage.update({ where: { id }, data: { reports: { increment: 1 } } })
      ]);
    } catch {
      // Already reported by this player.
    }
    return NextResponse.json({ ok: true });
  }

  // Blocking hides a player's chat lines and stops their letters (it is the same block list as the mailbox).
  if (action === "block") {
    const target = await prisma.player.findFirst({
      where: { username: { equals: String(body.name ?? ""), mode: "insensitive" } },
      select: { id: true, user: { select: { isAdmin: true, staffRole: true } } }
    });
    if (!target) return NextResponse.json({ error: "There is no player with that name." }, { status: 404 });
    if (target.id === me.id) return NextResponse.json({ error: "You can't block yourself." }, { status: 400 });
    if (staffLevel(target.user) >= 2) {
      return NextResponse.json({ error: "Staff can't be blocked. Report them if there is a problem." }, { status: 400 });
    }
    await prisma.mailBlock.upsert({
      where: { blockerId_blockedId: { blockerId: me.id, blockedId: target.id } },
      create: { blockerId: me.id, blockedId: target.id },
      update: {}
    });
    return NextResponse.json({ ok: true });
  }

  // Moderators and admins remove a line.
  if (action === "delete") {
    if (staff < 2) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
    await prisma.chatMessage.deleteMany({ where: { id: String(body.id ?? "") } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
