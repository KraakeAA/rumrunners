import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";
import { logAdmin } from "@/lib/adminlog";

async function whoAmI() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { id: true, username: true } } }
  });
  if (!user?.player) return null;
  return { playerId: user.player.id, name: user.player.username, level: staffLevel(user) };
}

const DAY_MS = 86_400_000;

// GET: every poll, newest first, with how it stands. Results stay hidden until you have voted or it has closed,
// so nobody is swayed by the count.
export async function GET() {
  try {
    const me = await whoAmI();
    if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const rows = await prisma.poll.findMany({ orderBy: { createdAt: "desc" }, take: 40 });
    const ids = rows.map((r) => r.id);
    const [yesCounts, noCounts, mine, players] = await Promise.all([
      prisma.pollVote.groupBy({ by: ["pollId"], where: { pollId: { in: ids }, yes: true }, _count: { _all: true } }),
      prisma.pollVote.groupBy({ by: ["pollId"], where: { pollId: { in: ids }, yes: false }, _count: { _all: true } }),
      prisma.pollVote.findMany({ where: { pollId: { in: ids }, playerId: me.playerId }, select: { pollId: true, yes: true } }),
      prisma.player.count()
    ]);
    const yes = new Map(yesCounts.map((c) => [c.pollId, c._count._all]));
    const no = new Map(noCounts.map((c) => [c.pollId, c._count._all]));
    const myVote = new Map(mine.map((v) => [v.pollId, v.yes]));
    const now = Date.now();
    return NextResponse.json({
      admin: me.level >= 3,
      players,
      polls: rows.map((p) => {
        const closed = Boolean(p.closedAt) || (p.closesAt !== null && p.closesAt.getTime() <= now);
        const voted = myVote.has(p.id);
        const showResults = closed || voted || me.level >= 3;
        return {
          id: p.id,
          question: p.question,
          details: p.details,
          authorName: p.authorName,
          createdAt: p.createdAt.toISOString(),
          closesAt: p.closesAt ? p.closesAt.toISOString() : null,
          closed,
          myVote: voted ? (myVote.get(p.id) ? "yes" : "no") : null,
          results: showResults ? { yes: yes.get(p.id) ?? 0, no: no.get(p.id) ?? 0 } : null
        };
      })
    });
  } catch (error) {
    console.error("Polls load failed:", error);
    return NextResponse.json({ error: "Polls could not be loaded." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const me = await whoAmI();
    if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    if (action === "vote") {
      const poll = await prisma.poll.findUnique({ where: { id: String(body.id ?? "") } });
      if (!poll) return NextResponse.json({ error: "That poll is gone." }, { status: 404 });
      const closed = Boolean(poll.closedAt) || (poll.closesAt !== null && poll.closesAt.getTime() <= Date.now());
      if (closed) return NextResponse.json({ error: "Voting on this poll has closed." }, { status: 400 });
      const choice = String(body.choice ?? "");
      if (choice !== "yes" && choice !== "no") return NextResponse.json({ error: "Vote yes or no." }, { status: 400 });
      const yes = choice === "yes";
      await prisma.pollVote.upsert({
        where: { pollId_playerId: { pollId: poll.id, playerId: me.playerId } },
        create: { pollId: poll.id, playerId: me.playerId, yes },
        update: { yes }
      });
      return NextResponse.json({ ok: true });
    }

    // Everything below is for admins.
    if (me.level < 3) return NextResponse.json({ error: "Admins only." }, { status: 403 });

    if (action === "create") {
      const question = String(body.question ?? "").trim();
      const details = String(body.details ?? "").trim();
      if (question.length < 5 || question.length > 200) {
        return NextResponse.json({ error: "The question needs 5 to 200 characters." }, { status: 400 });
      }
      if (details.length > 2000) return NextResponse.json({ error: "Keep the details under 2,000 characters." }, { status: 400 });
      const days = Math.floor(Number(body.days));
      const closesAt = Number.isFinite(days) && days > 0 ? new Date(Date.now() + Math.min(days, 90) * DAY_MS) : null;
      const poll = await prisma.poll.create({ data: { question, details, authorName: me.name, closesAt } });
      await logAdmin(me.playerId, me.name, "pollcreate", "", question.slice(0, 200), "poll");
      return NextResponse.json({ ok: true, id: poll.id });
    }

    const id = String(body.id ?? "");
    const poll = await prisma.poll.findUnique({ where: { id } });
    if (!poll) return NextResponse.json({ error: "That poll is gone." }, { status: 404 });

    if (action === "close") {
      await prisma.poll.update({ where: { id }, data: { closedAt: new Date() } });
      await logAdmin(me.playerId, me.name, "pollclose", "", poll.question.slice(0, 200), "poll");
      return NextResponse.json({ ok: true });
    }
    if (action === "reopen") {
      await prisma.poll.update({ where: { id }, data: { closedAt: null, closesAt: null } });
      await logAdmin(me.playerId, me.name, "pollreopen", "", poll.question.slice(0, 200), "poll");
      return NextResponse.json({ ok: true });
    }
    if (action === "delete") {
      await prisma.poll.delete({ where: { id } });
      await logAdmin(me.playerId, me.name, "polldelete", "", poll.question.slice(0, 200), "poll");
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    console.error("Poll action failed:", error);
    return NextResponse.json({ error: "That could not be done." }, { status: 500 });
  }
}
