import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRawSessionUserId } from "@/lib/session";
import { clientIp, tooMany } from "@/lib/ratelimit";
import { turnstileOn, verifyTurnstile } from "@/lib/turnstile";
import { clearWatch } from "@/lib/botwatch";
import { checkPuzzle, checkSum, clearState, makePuzzle, makeSum, markStage1, passedStage1 } from "@/lib/humanstore";
import { SCRIPT_JAIL_REASON } from "@/lib/scripters";

// The "are you a person?" check, in two steps. Anyone the game suspects of using a script has to pass both before they can
// act again: step 1 is Turnstile (or a small sum while Turnstile is not set up), step 2 is a card puzzle made from the
// game's own pictures. A first offence is let out of The Sewer on passing; a repeat offender passes but still serves the time.
// The answers are kept on the server, and the card pictures are sent with no names, so nothing in the page gives them away.

export async function GET() {
  const userId = await getRawSessionUserId();
  if (!userId) return NextResponse.json({ needed: false });
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { humanCheckAt: true } });
  if (!u?.humanCheckAt) {
    // Passed the checks but still serving a repeat sentence in The Sewer: nothing to do except wait.
    const pj = await prisma.player.findUnique({ where: { userId }, select: { jailUntil: true, jailReason: true } });
    if (pj && pj.jailReason === SCRIPT_JAIL_REASON && pj.jailUntil && pj.jailUntil.getTime() > Date.now()) {
      return NextResponse.json({ needed: false, serving: true, seconds: Math.ceil((pj.jailUntil.getTime() - Date.now()) / 1000) });
    }
    return NextResponse.json({ needed: false });
  }

  if (!passedStage1(userId)) {
    if (turnstileOn()) return NextResponse.json({ needed: true, step: 1, mode: "turnstile", siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "" });
    return NextResponse.json({ needed: true, step: 1, mode: "sum", question: makeSum(userId) });
  }
  const pz = makePuzzle(userId);
  return NextResponse.json({ needed: true, step: 2, mode: "cards", id: pz.id, prompt: pz.prompt, count: 6 });
}

export async function POST(req: Request) {
  const userId = await getRawSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany(`human:${userId}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  }
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { humanCheckAt: true } });
  if (!u?.humanCheckAt) return NextResponse.json({ ok: true, done: true });

  const body = await req.json().catch(() => ({}));

  if (body.step === 1) {
    const ok = turnstileOn() ? await verifyTurnstile(body.token, clientIp(req)) : checkSum(userId, body.answer);
    if (!ok) return NextResponse.json({ error: "That was not right. Try again." }, { status: 400 });
    markStage1(userId);
    return NextResponse.json({ ok: true, done: false });
  }

  if (body.step === 2) {
    if (!passedStage1(userId)) return NextResponse.json({ error: "Do the first check first." }, { status: 400 });
    if (!checkPuzzle(userId, body.id, body.picks)) return NextResponse.json({ error: "Not quite. Here is a new one." }, { status: 400 });

    // Both passed. Lift the block, and let a first offender out of The Sewer.
    await prisma.user.update({ where: { id: userId }, data: { humanCheckAt: null } });
    clearWatch(userId);
    clearState(userId);
    const flag = await prisma.securityFlag.findFirst({
      where: { userId, jailUntil: { gt: new Date() }, resolved: false },
      orderBy: { createdAt: "desc" }
    });
    let message = "Thanks. You can carry on.";
    if (flag) {
      if (flag.offence <= 1) {
        await prisma.player.updateMany({ where: { userId, jailReason: SCRIPT_JAIL_REASON }, data: { jailUntil: null, jailReason: null } });
        await prisma.securityFlag.update({ where: { id: flag.id }, data: { resolved: true, bailed: true } });
        message = "You are out on bail. Do not let it happen again.";
      } else {
        message = "Check passed. This is a repeat, so you serve your time in The Sewer.";
      }
    }
    return NextResponse.json({ ok: true, done: true, message });
  }

  return NextResponse.json({ error: "Bad request." }, { status: 400 });
}
