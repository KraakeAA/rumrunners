import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";
import { rankForLevel } from "@/lib/ranks";
import { logAdmin } from "@/lib/adminlog";
import { claimsOpen, monthStart, progressOf, REFERRAL_GOLD, REFERRAL_MONTHLY_CAP } from "@/lib/referral";

// Referral rewards are reviewed and paid by admins only.
async function requireAdmin() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { id: true, username: true } } }
  });
  if (!user?.player || staffLevel(user) < 3) return null;
  return user.player;
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const rows = await prisma.referral.findMany({
    where: { status: { in: ["pending", "blocked"] } },
    orderBy: { createdAt: "asc" },
    take: 200
  });
  const recent = await prisma.referral.findMany({
    where: { status: { in: ["earned", "paid", "rejected"] } },
    orderBy: { paidAt: "desc" },
    take: 15
  });

  const all = [...rows, ...recent];
  const friends = await prisma.player.findMany({
    where: { id: { in: all.map((r) => r.friendId) } },
    select: {
      id: true,
      rankLevel: true,
      ocsDone: true,
      user: { select: { emailVerifiedAt: true } },
      ocRecords: { select: { leaderName: true }, orderBy: { createdAt: "desc" }, take: 3 }
    }
  });
  const byId = new Map(friends.map((p) => [p.id, p]));

  // How many accounts were made from the friend's connection: a quick duplicate-account signal.
  const ips = [...new Set(all.map((r) => r.signupIp).filter((x): x is string => !!x))];
  const counts = ips.length
    ? await prisma.user.groupBy({ by: ["signupIp"], where: { signupIp: { in: ips } }, _count: { _all: true } })
    : [];
  const sameIp = new Map(counts.map((c) => [c.signupIp, c._count._all]));

  const referrerIds = [...new Set(all.map((r) => r.referrerId))];
  const paid = await prisma.referral.groupBy({
    by: ["referrerId"],
    where: { referrerId: { in: referrerIds }, status: { in: ["earned", "paid"] }, paidAt: { gte: monthStart() } },
    _count: { _all: true }
  });
  const paidBy = new Map(paid.map((p) => [p.referrerId, p._count._all]));

  const shape = (r: (typeof all)[number]) => {
    const p = byId.get(r.friendId);
    const prog = progressOf({
      rankLevel: p?.rankLevel ?? 1,
      ocsDone: p?.ocsDone ?? 0,
      verified: !!p?.user.emailVerifiedAt,
      days: r.daysPlayed
    });
    return {
      id: r.id,
      status: r.status,
      blockReason: r.blockReason,
      referrer: r.referrerName,
      friend: r.friendName,
      rank: rankForLevel(p?.rankLevel ?? 1),
      ...prog,
      sameConnection: r.signupIp ? sameIp.get(r.signupIp) ?? 1 : 0,
      ocLeaders: [...new Set((p?.ocRecords ?? []).map((o) => o.leaderName))],
      referrerPaidThisMonth: paidBy.get(r.referrerId) ?? 0,
      gold: r.gold
    };
  };

  return NextResponse.json({
    claims: await claimsOpen(),
    earned: await prisma.referral.count({ where: { status: "earned" } }),
    gold: REFERRAL_GOLD,
    cap: REFERRAL_MONTHLY_CAP,
    open: rows.map(shape),
    done: recent.map(shape)
  });
}

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const data = await req.json().catch(() => null);
  const id = typeof data?.id === "string" ? data.id : "";
  const action = data?.action;
  if (action === "claims") {
    const value = data?.open ? "open" : "closed";
    await prisma.setting.upsert({ where: { key: "referralClaims" }, update: { value }, create: { key: "referralClaims", value } });
    await logAdmin(admin.id, admin.username, "referral-claims", "", value === "open" ? "Opened referral claims." : "Closed referral claims.");
    return NextResponse.json({ ok: true, message: value === "open" ? "Claims are now open." : "Claims are now closed." });
  }
  if (!id || (action !== "pay" && action !== "reject")) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const r = await prisma.referral.findUnique({ where: { id } });
  if (!r || (r.status !== "pending" && r.status !== "blocked")) {
    return NextResponse.json({ error: "That referral has already been dealt with." }, { status: 409 });
  }

  if (action === "reject") {
    const done = await prisma.referral.updateMany({
      where: { id, status: { in: ["pending", "blocked"] } },
      data: { status: "rejected", reviewedBy: admin.username, paidAt: new Date() }
    });
    if (done.count !== 1) return NextResponse.json({ error: "That referral has already been dealt with." }, { status: 409 });
    await logAdmin(admin.id, admin.username, "referral-reject", r.referrerName, `Rejected the referral of ${r.friendName}.`);
    return NextResponse.json({ ok: true, message: "Rejected." });
  }

  // Paying: blocked ones can never be paid, and everything is checked again here.
  if (r.status !== "pending") {
    return NextResponse.json({ error: "This one was blocked as a likely duplicate account, so it can't be paid." }, { status: 400 });
  }
  const friend = await prisma.player.findUnique({
    where: { id: r.friendId },
    select: { rankLevel: true, ocsDone: true, user: { select: { emailVerifiedAt: true, banned: true } } }
  });
  if (!friend) return NextResponse.json({ error: "The friend's account no longer exists." }, { status: 400 });
  if (friend.user.banned) return NextResponse.json({ error: "The friend's account is banned." }, { status: 400 });
  const prog = progressOf({
    rankLevel: friend.rankLevel,
    ocsDone: friend.ocsDone,
    verified: !!friend.user.emailVerifiedAt,
    days: r.daysPlayed
  });
  if (!prog.ready) return NextResponse.json({ error: "The friend hasn't met all the requirements yet." }, { status: 400 });

  const paidThisMonth = await prisma.referral.count({
    where: { referrerId: r.referrerId, status: { in: ["earned", "paid"] }, paidAt: { gte: monthStart() } }
  });
  if (paidThisMonth >= REFERRAL_MONTHLY_CAP) {
    return NextResponse.json({ error: `${r.referrerName} has already been paid ${REFERRAL_MONTHLY_CAP} referrals this month.` }, { status: 400 });
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Only one request can move it from pending to paid, so it can never pay twice.
      const moved = await tx.referral.updateMany({
        where: { id, status: "pending" },
        data: { status: "earned", paidAt: new Date(), reviewedBy: admin.username, gold: REFERRAL_GOLD }
      });
      if (moved.count !== 1) throw new Error("done");
      await tx.message.create({
        data: {
          toId: r.referrerId,
          fromName: "Rumrunners",
          subject: "Referral recorded",
          body: `Your friend ${r.friendName} has done everything needed to count as a referral. ${REFERRAL_GOLD} gold has been set aside for you. You can claim it from the Referrals tab when claims open.`
        }
      });
    });
  } catch {
    return NextResponse.json({ error: "That referral has already been dealt with." }, { status: 409 });
  }
  await logAdmin(admin.id, admin.username, "referral-pay", r.referrerName, `Recorded ${REFERRAL_GOLD} gold for the referral of ${r.friendName}.`);
  return NextResponse.json({ ok: true, message: `Recorded ${REFERRAL_GOLD} gold for ${r.referrerName} to claim later.` });
}
