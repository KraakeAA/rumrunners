import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/session";
import { clientIp, tooMany } from "@/lib/ratelimit";
import { verifyTurnstile } from "@/lib/turnstile";
import { sendVerification } from "@/lib/verify";
import { emailKeyOf, isDisposable } from "@/lib/disposable";
import { ensureEmailKeys } from "@/lib/emailkey";
import { attachReferral } from "@/lib/referral";
import { isContactName } from "@/lib/missions";
import { chaosOn, giveChaosKit } from "@/lib/chaos";

const schema = z.object({
  email: z.string().email().max(254),
  username: z.string().trim().min(3).max(18)
    .regex(/^[a-zA-Z0-9_]+$/),
  password: z.string().min(10).max(128)
});

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);

  // Bot traps. A hidden box that only a bot fills in, and a form that was filled in impossibly fast.
  // The bot is told it worked, so it doesn't learn anything.
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    if (typeof r.hp === "string" && r.hp.length > 0) return NextResponse.json({ ok: true });
    if (typeof r.took === "number" && r.took < 2500) {
      return NextResponse.json({ error: "Please take a moment to check your details and try again." }, { status: 400 });
    }
  }

  const parsed = schema.safeParse(raw);
  const refName =
    raw && typeof raw === "object" && typeof (raw as Record<string, unknown>).ref === "string"
      ? String((raw as Record<string, unknown>).ref).trim().slice(0, 18)
      : "";

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email, username and password of at least 10 characters." },
      { status: 400 }
    );
  }

  const { username, password } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();

  const ip = clientIp(req);

  if (tooMany(`register:${ip}`, 5, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many sign-ups from here. Try again later." }, { status: 429 });
  }

  // The "are you a person" check (does nothing until the Turnstile keys are set).
  if (!(await verifyTurnstile((raw as Record<string, unknown> | null)?.cf, ip))) {
    return NextResponse.json({ error: "The security check failed. Reload the page and try again." }, { status: 400 });
  }

  if (isDisposable(email)) {
    return NextResponse.json({ error: "Please use a real e-mail address, not a throw-away one." }, { status: 400 });
  }

  // A few accounts per address per day. This is stored in the database, so a restart doesn't reset it.
  if (ip !== "unknown") {
    const today = await prisma.user.count({
      where: { signupIp: ip, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) } }
    });
    if (today >= 3) {
      return NextResponse.json({ error: "Too many accounts have been made from your connection today. Try again tomorrow." }, { status: 429 });
    }
  }

  await ensureEmailKeys();
  const emailKey = emailKeyOf(email);

  // Emails and names are compared ignoring capitals, so "Ben" and "ben" can't both exist.
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: { equals: email, mode: "insensitive" } }, { emailKey }] }
  });

  const nameTaken = await prisma.player.findFirst({
    where: { username: { equals: username, mode: "insensitive" } }
  });

  const ghostName = await prisma.pastLife.findFirst({
    where: { username: { equals: username, mode: "insensitive" } }
  });

  // Names of mission characters (Solly_Brandt and so on) are kept for them.
  if (existing || nameTaken || ghostName || isContactName(username)) {
    return NextResponse.json(
      { error: "That email or username is already registered." },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const chaos = await chaosOn();
  const user = await prisma.user.create({
    data: {
      email,
      emailKey,
      signupIp: ip === "unknown" ? null : ip,
      passwordHash,
      player: {
        create: {
          username,
          gender: null, // picked on the character screen after the opening scene
          shieldUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        }
      }
    },
    include: { player: { select: { id: true, username: true } } }
  });
    // Chaos mode: a new man starts with the chaos kit and no new-player shield.
  if (chaos && user.player) {
    const playerId = user.player.id;
    await prisma.$transaction(async (tx) => {
      await giveChaosKit(tx, playerId);
    });
  }

  // If they came from an invitation link, remember who invited them. Never blocks sign-up.
  if (refName && user.player) {
    await attachReferral(user.player, ip === "unknown" ? null : ip, refName).catch(() => {});
  }

  // Send the verification e-mail; a failure here never blocks sign-up (they can resend it).
  await sendVerification(user.id).catch(() => {});

  await createSession(user.id);

  return NextResponse.json({ ok: true });
}
