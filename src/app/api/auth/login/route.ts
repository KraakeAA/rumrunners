import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/session";
import { clientIp, tooMany } from "@/lib/ratelimit";

// Players can sign in with their username or their email address.
const schema = z.object({
  login: z.string().trim().min(1).max(254).optional(),
  email: z.string().trim().min(1).max(254).optional(),
  password: z.string().min(1).max(128)
});

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = schema.safeParse(raw);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter your username and password." },
      { status: 400 }
    );
  }

  // Slow down password guessing: 8 tries per 15 minutes for one account from one address, 30 for one address in all, and 60 for
  // one account from anywhere. Someone elsewhere can't lock a player out by guessing their name: they only fill their own 8.
  const who = (parsed.data.login ?? parsed.data.email ?? "").trim();
  if (!who) {
    return NextResponse.json(
      { error: "Enter your username and password." },
      { status: 400 }
    );
  }
  const ip = clientIp(req);
  if (
    tooMany(`login:ei:${who.toLowerCase()}:${ip}`, 8, 15 * 60_000) ||
    tooMany(`login:ip:${ip}`, 30, 15 * 60_000) ||
    tooMany(`login:e:${who.toLowerCase()}`, 60, 15 * 60_000)
  ) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again." }, { status: 429 });
  }

  // The login screen has no Turnstile box, so logging in is not checked with it (sign-up is). Guessing is still limited above.

  const user = await prisma.user.findFirst({
    where: who.includes("@")
      ? { email: { equals: who, mode: "insensitive" } }
      : { player: { is: { username: { equals: who, mode: "insensitive" } } } },
    include: { player: true }
  });

  if (
    !user ||
    !(await bcrypt.compare(
      parsed.data.password,
      user.passwordHash
    ))
  ) {
    return NextResponse.json(
      { error: "Username or password is incorrect." },
      { status: 401 }
    );
  }

  // A banned player still signs in. The game then shows them their ban (and an appeal box for a permanent one).

  await createSession(user.id);

  return NextResponse.json({ ok: true });
}
