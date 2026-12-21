import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { getRawSessionUserId } from "@/lib/session";
import { clientIp, tooMany } from "@/lib/ratelimit";
import { turnstileOn, verifyTurnstile } from "@/lib/turnstile";
import { clearWatch } from "@/lib/botwatch";

// The "are you a person?" check. A player the game suspects of using a script is asked to pass it before they can act.
// With Turnstile keys set it uses Turnstile; without them it asks a small sum, which stops simple scripts.
const key = new TextEncoder().encode(process.env.SESSION_SECRET || "development-only-secret-change-this-now");

export async function GET() {
  const userId = await getRawSessionUserId();
  if (!userId) return NextResponse.json({ needed: false });
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { humanCheckAt: true } });
  if (!u?.humanCheckAt) return NextResponse.json({ needed: false });
  if (turnstileOn()) return NextResponse.json({ needed: true, mode: "turnstile", siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "" });
  const a = 3 + Math.floor(Math.random() * 7);
  const b = 3 + Math.floor(Math.random() * 7);
  const proof = await new SignJWT({ userId, ans: a + b }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m").sign(key);
  return NextResponse.json({ needed: true, mode: "sum", question: `What is ${a} + ${b}?`, proof });
}

export async function POST(req: Request) {
  const userId = await getRawSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany(`human:${userId}`, 10, 10 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  let ok = false;
  if (turnstileOn()) {
    ok = await verifyTurnstile(body.token, clientIp(req));
  } else {
    try {
      const { payload } = await jwtVerify(String(body.proof ?? ""), key);
      ok = payload.userId === userId && Number(body.answer) === payload.ans;
    } catch {
      ok = false;
    }
  }
  if (!ok) return NextResponse.json({ error: "That was not right. Try again." }, { status: 400 });
  await prisma.user.update({ where: { id: userId }, data: { humanCheckAt: null } });
  clearWatch(userId);
  return NextResponse.json({ ok: true });
}
