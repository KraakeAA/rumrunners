import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isHeadAdmin, staffLevel } from "@/lib/staff";
import { allowPair, resetConnectionHistory, sharesConnection } from "@/lib/sameconn";

// Two accounts that play from the same connection can't trade, bust, team up or fight each other. A real family or
// pair of friends can be let through here, one pair at a time (and put back again).
async function requireStaff() {
  const userId = await getSessionUserId();
  if (!userId) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } });
  return !!user && staffLevel(user) >= 2;
}

export async function POST(req: Request) {
  if (!(await requireStaff())) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (body.reset === true) {
    const userId = await getSessionUserId();
    const me = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } }) : null;
    if (!isHeadAdmin(me)) return NextResponse.json({ error: "Only the head administrator can reset this." }, { status: 403 });
    const done = await resetConnectionHistory();
    return NextResponse.json({
      ok: true,
      message: `Wiped ${done.addresses.toLocaleString("en-GB")} saved addresses and ${done.signups.toLocaleString("en-GB")} sign-up addresses. Everyone starts fresh and is only paired from new activity.`
    });
  }
  const a = String(body.a ?? "").trim();
  const b = String(body.b ?? "").trim();
  const allowed = body.allowed !== false;
  if (!a || !b) return NextResponse.json({ error: "Enter both names." }, { status: 400 });
  const [pa, pb] = await Promise.all([
    prisma.player.findFirst({ where: { username: { equals: a, mode: "insensitive" } }, select: { userId: true, username: true } }),
    prisma.player.findFirst({ where: { username: { equals: b, mode: "insensitive" } }, select: { userId: true, username: true } })
  ]);
  if (!pa || !pb) return NextResponse.json({ error: "One of those names doesn't exist." }, { status: 404 });
  if (pa.userId === pb.userId) return NextResponse.json({ error: "That is the same player." }, { status: 400 });
  await allowPair(pa.userId, pb.userId, allowed);
  const blocked = await sharesConnection(pa.userId, pb.userId);
  return NextResponse.json({
    ok: true,
    message: allowed
      ? `${pa.username} and ${pb.username} can now play together.`
      : `${pa.username} and ${pb.username} are limited again if they share a connection.${blocked ? " They do share one." : ""}`
  });
}
