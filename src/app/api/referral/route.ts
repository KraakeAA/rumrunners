import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { rankForLevel } from "@/lib/ranks";
import { SITE_URL } from "@/lib/verify";
import { claimsOpen, monthStart, progressOf, REFERRAL_DAYS, REFERRAL_GOLD, REFERRAL_MONTHLY_CAP, REFERRAL_OCS, REFERRAL_RANK } from "@/lib/referral";

// The player's own referral page: their invitation link and how each friend is getting on.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true, user: { select: { email: true } } } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  const myEmail = me.user.email.trim().toLowerCase();

  const rows = await prisma.referral.findMany({ where: { referrerId: me.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const players = await prisma.player.findMany({
    where: { id: { in: rows.map((r) => r.friendId) } },
    select: { id: true, rankLevel: true, ocsDone: true, user: { select: { emailVerifiedAt: true } } }
  });
  const byId = new Map(players.map((p) => [p.id, p]));

  const friends = rows.map((r) => {
    const p = byId.get(r.friendId);
    const prog = progressOf({
      rankLevel: p?.rankLevel ?? 1,
      ocsDone: p?.ocsDone ?? 0,
      verified: !!p?.user.emailVerifiedAt,
      days: r.daysPlayed
    });
    return {
      username: r.friendName,
      // Blocked friends just show as not eligible.
      status: r.status === "blocked" ? "ineligible" : r.status,
      rank: rankForLevel(p?.rankLevel ?? 1),
      ...prog
    };
  });

  const paidThisMonth = await prisma.referral.count({
    where: { referrerId: me.id, status: "paid", paidAt: { gte: monthStart() } }
  });

  // Friends who have done everything and can be claimed (only with the same email the referral was made under).
  const readyCount = rows.filter((r, i) => r.status === "pending" && r.referrerEmail === myEmail && friends[i].ready).length;
  const left = Math.max(0, REFERRAL_MONTHLY_CAP - paidThisMonth);
  const waiting = Math.min(readyCount, left) * REFERRAL_GOLD;
  const claimable = rows
    .map((r, i) => ({ r, f: friends[i] }))
    .filter(({ r, f }) => r.status === "pending" && r.referrerEmail === myEmail && f.ready)
    .slice(0, left)
    .map(({ r }) => ({ id: r.id, friend: r.friendName, at: r.createdAt.toISOString() }));

  return NextResponse.json({
    claimsOpen: await claimsOpen(),
    waiting,
    claimable,
    link: `${SITE_URL}/register?ref=${encodeURIComponent(me.username)}`,
    friends,
    paidThisMonth,
    rules: {
      gold: REFERRAL_GOLD,
      days: REFERRAL_DAYS,
      rank: rankForLevel(REFERRAL_RANK),
      ocs: REFERRAL_OCS,
      cap: REFERRAL_MONTHLY_CAP
    }
  });
}

// Claim the gold for every friend who has done everything. Only works while an admin has claims open,
// and only with exactly the same email the referral was made under.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, user: { select: { email: true, emailVerifiedAt: true } } }
  });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  if (!(await claimsOpen())) return NextResponse.json({ error: "Claims aren't open yet." }, { status: 400 });
  if (!me.user.emailVerifiedAt) return NextResponse.json({ error: "Verify your email first." }, { status: 400 });

  const body = await req.json().catch(() => null);
  const only = typeof body?.id === "string" ? body.id : null;
  const myEmail = me.user.email.trim().toLowerCase();
  const rows = await prisma.referral.findMany({
    where: { status: "pending", referrerEmail: myEmail, ...(only ? { id: only } : {}) },
    orderBy: { createdAt: "asc" }
  });
  const players = await prisma.player.findMany({
    where: { id: { in: rows.map((r) => r.friendId) } },
    select: { id: true, rankLevel: true, ocsDone: true, user: { select: { emailVerifiedAt: true, banned: true } } }
  });
  const byId = new Map(players.map((p) => [p.id, p]));

  let left = REFERRAL_MONTHLY_CAP - (await prisma.referral.count({
    where: { referrerEmail: myEmail, status: "paid", paidAt: { gte: monthStart() } }
  }));
  let total = 0;
  for (const r of rows) {
    if (left <= 0) break;
    const p = byId.get(r.friendId);
    if (!p || p.user.banned) continue;
    const prog = progressOf({ rankLevel: p.rankLevel, ocsDone: p.ocsDone, verified: !!p.user.emailVerifiedAt, days: r.daysPlayed });
    if (!prog.ready) continue;
    // Each one can only move from pending to paid once, so it can't be claimed twice.
    const moved = await prisma.referral.updateMany({
      where: { id: r.id, status: "pending" },
      data: { status: "paid", paidAt: new Date(), gold: REFERRAL_GOLD }
    });
    if (moved.count === 1) {
      total += REFERRAL_GOLD;
      left -= 1;
    }
  }
  if (total > 0) await prisma.player.update({ where: { id: me.id }, data: { gold: { increment: total } } });
  return NextResponse.json({ ok: true, gold: total, message: total ? `${total} gold added to your account.` : "Nothing to claim." });
}
