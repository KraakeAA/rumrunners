import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { MISSIONS } from "@/lib/missions";
import { filmsEarned, missionFilmsDue, missionFilmsStamp, MISSION_FILMS_FROM } from "@/lib/missionFilms";

export const dynamic = "force-dynamic";

// The mission films catch-up: the films a player has earned but not been shown yet, once. A player who has not done any
// mission has nothing to see, and is marked as done straight away so they are never shown a film twice later.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ items: [] });
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!player) return NextResponse.json({ items: [] });
  const run = await prisma.missionRun.findUnique({ where: { playerId: player.id }, select: { mission: true, active: true, filmsSeenAt: true } });
  if (!run || !missionFilmsDue(run.filmsSeenAt)) return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  const items = filmsEarned(run.mission, run.active, MISSIONS.length, run.filmsSeenAt);
  if (items.length === 0) {
    await prisma.missionRun.updateMany({ where: { playerId: player.id }, data: { filmsSeenAt: missionFilmsStamp() } });
  }
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

// Called as soon as the films start (or are skipped), so closing the app half-way does not bring them back.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!player) return NextResponse.json({ ok: true });
  await prisma.missionRun.updateMany({
    where: { playerId: player.id, OR: [{ filmsSeenAt: null }, { filmsSeenAt: { lt: MISSION_FILMS_FROM } }] },
    data: { filmsSeenAt: missionFilmsStamp() }
  });
  return NextResponse.json({ ok: true });
}
