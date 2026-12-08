import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRawSessionUserId } from "@/lib/session";
import { tooMany } from "@/lib/ratelimit";

// A player with a permanent ban sends one appeal, which staff read in the Admin page.
export async function POST(req: Request) {
  const userId = await getRawSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany(`ban-appeal:${userId}`, 5, 3600000)) {
    return NextResponse.json({ error: "Too many tries. Please wait a while." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const text = String(body.text ?? "").trim().slice(0, 2000);
  if (text.length < 20) return NextResponse.json({ error: "Please write a little more (at least 20 characters)." }, { status: 400 });

  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { banned: true, banUntil: true, bannedAt: true, player: { select: { username: true } } }
  });
  if (!u || !u.banned || !u.bannedAt) return NextResponse.json({ error: "Your account is not banned." }, { status: 400 });
  if (u.banUntil) return NextResponse.json({ error: "A temporary ban cannot be appealed." }, { status: 400 });

  const had = await prisma.banAppeal.findFirst({ where: { userId, bannedAt: u.bannedAt }, select: { id: true } });
  if (had) return NextResponse.json({ error: "You have already appealed this ban." }, { status: 400 });

  await prisma.banAppeal.create({
    data: { userId, username: u.player?.username ?? "", bannedAt: u.bannedAt, text }
  });
  return NextResponse.json({ ok: true });
}
