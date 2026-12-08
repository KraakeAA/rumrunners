import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { sendVerification } from "@/lib/verify";
import { clientIp, tooMany } from "@/lib/ratelimit";
import { emailKeyOf, isDisposable } from "@/lib/disposable";
import { ensureEmailKeys } from "@/lib/emailkey";

// Lets a player fix their e-mail address, but only while it is still unverified.
// The new address gets a fresh verification e-mail straight away.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  if (tooMany(`emailchange:${userId}`, 3, 60 * 60_000) || tooMany(`emailchange-ip:${clientIp(req)}`, 10, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many changes. Try again in an hour." }, { status: 429 });
  }

  const parsed = z.object({ email: z.string().trim().email().max(254) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid e-mail address." }, { status: 400 });
  const email = parsed.data.email.toLowerCase();

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } });
  if (!user) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (user.emailVerifiedAt) {
    return NextResponse.json({ error: "Your e-mail is verified, so it can't be changed here. Contact support." }, { status: 403 });
  }
  if (user.email.toLowerCase() === email) {
    return NextResponse.json({ error: "That is already your e-mail address. Use Resend instead." }, { status: 400 });
  }

  if (isDisposable(email)) {
    return NextResponse.json({ error: "Please use a real e-mail address, not a throw-away one." }, { status: 400 });
  }

  await ensureEmailKeys();
  const emailKey = emailKeyOf(email);
  const taken = await prisma.user.findFirst({
    where: { OR: [{ email: { equals: email, mode: "insensitive" } }, { emailKey }], NOT: { id: userId } }
  });
  if (taken) return NextResponse.json({ error: "That e-mail is already registered." }, { status: 409 });

  try {
    // The old link stops working and the five-minute wait starts again for the new address.
    await prisma.user.update({
      where: { id: userId },
      data: { email, emailKey, emailVerifyToken: null, emailVerifySentAt: null }
    });
  } catch {
    return NextResponse.json({ error: "That e-mail is already registered." }, { status: 409 });
  }

  const error = await sendVerification(userId);
  if (error) return NextResponse.json({ error }, { status: 400 });
  return NextResponse.json({ ok: true, message: `E-mail changed. We sent a link to ${email}.` });
}
