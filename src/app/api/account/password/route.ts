import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession, getSessionUserId, revokeSessions } from "@/lib/session";
import { clientIp, tooMany } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  if (tooMany(`pw:${userId}`, 5, 15 * 60_000) || tooMany(`pw:ip:${clientIp(req)}`, 20, 15 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const current = String(body.current ?? "");
  const next = String(body.next ?? "");
  const confirm = String(body.confirm ?? "");

  if (!current || !next) return NextResponse.json({ error: "Fill in all the boxes." }, { status: 400 });
  if (next !== confirm) return NextResponse.json({ error: "The new passwords don't match." }, { status: 400 });
  if (next.length < 10 || next.length > 128) {
    return NextResponse.json({ error: "Your new password must be 10 to 128 characters." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (!(await bcrypt.compare(current, user.passwordHash))) {
    return NextResponse.json({ error: "Your current password is not correct." }, { status: 401 });
  }

  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(next, 12) } });
  // Every other phone and browser is signed out. This one gets a fresh sign-in so the player stays in.
  await revokeSessions(userId);
  await createSession(userId);
  return NextResponse.json({ ok: true, message: "Your password has been changed." });
}
