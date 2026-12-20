import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isAdminUser } from "@/lib/admin-bypass";
import { FIRE_CHOICES, demoDone, demoPending, getPref, resolveShootout, setPref, settleShootouts, shootoutOf } from "@/lib/shootout";

// The shootout watcher and the Whack page read this. GET returns the shootout he is in (if any) and his saved choice.
// Each call also plays out a shootout whose time is up.
async function state(playerId: string) {
  await settleShootouts(playerId);
  const [s, pref] = await Promise.all([shootoutOf(prisma, playerId), getPref(prisma, playerId)]);
  const me = await prisma.player.findUnique({ where: { id: playerId }, select: { health: true, bullets: true, currentCity: true } });
  const dead = !me || me.health <= 0;
  // The one-off test run, only when there is no real shootout and he is alive.
  const demo = !s && !dead ? await demoPending(prisma, playerId) : false;
  return {
    pref,
    dead,
    demo: demo ? { city: me?.currentCity ?? "" } : null,
    shootout: s
      ? {
          role: s.role,
          shooterName: s.so.shooterName,
          defenderName: s.so.defenderName,
          city: s.so.city,
          endsAt: s.so.endsAt,
          totalMs: Math.max(1000, s.so.endsAt - s.so.startedAt),
          msLeft: Math.max(0, s.so.endsAt - Date.now())
        }
      : null
  };
}

export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    // Admin only: open /api/shootout?replay=1 once and the test shootout plays again on the next page load.
    if (new URL(req.url).searchParams.get("replay") === "1" && (await isAdminUser(userId, prisma))) {
      await prisma.setting.deleteMany({ where: { key: `shootout-demo2-${me.id}` } });
    }
    return NextResponse.json(await state(me.id));
  } catch (error) {
    console.error("Shootout load failed:", error);
    return NextResponse.json({ error: "Could not load the shootout." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    if (action === "set") {
      const mode = body.mode === "fire" ? "fire" : "run";
      const pct = Math.floor(Number(body.pct));
      await setPref(prisma, me.id, { mode, pct: (FIRE_CHOICES as readonly number[]).includes(pct) ? pct : 50 });
      return NextResponse.json(await state(me.id));
    }
    if (action === "demo-done") {
      await demoDone(prisma, me.id);
      return NextResponse.json(await state(me.id));
    }
    if (action === "resolve") {
      // Only the man being shot at can settle it early.
      const s = await shootoutOf(prisma, me.id);
      if (s && s.role === "defender") await resolveShootout(me.id, "now");
      return NextResponse.json(await state(me.id));
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    console.error("Shootout action failed:", error);
    return NextResponse.json({ error: "The shootout could not be settled." }, { status: 500 });
  }
}
