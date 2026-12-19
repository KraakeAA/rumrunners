import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { MISSIONS } from "@/lib/missions";
import { CHARACTER_ROUND } from "@/lib/character";
import { filmsEarned, missionFilmsDue, missionFilmsStamp, MISSION_FILMS_FROM, type Ending } from "@/lib/missionFilms";

export const dynamic = "force-dynamic";

// The film catch-up: the character film (once, for players who chose their character before it was filmed) and the mission films a
// player has earned but not been shown yet, once. A player who has done no mission has no mission films, and is marked as done
// straight away so they are never shown one twice later.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ items: [] });
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true, characterRound: true } });
  if (!player) return NextResponse.json({ items: [] });
  const none = () => NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  // Someone who has not picked their character yet sees the character screen first, and its film plays as they pick.
  if (player.characterRound < CHARACTER_ROUND) return none();
  let run = await prisma.missionRun.findUnique({
    where: { playerId: player.id },
    select: { mission: true, active: true, filmsSeenAt: true, charFilmSeen: true, ending: true }
  });
  if (!run) {
    run = await prisma.missionRun.upsert({
      where: { playerId: player.id },
      create: { playerId: player.id, filmsSeenAt: missionFilmsStamp() },
      update: {},
      select: { mission: true, active: true, filmsSeenAt: true, charFilmSeen: true, ending: true }
    });
  }
  const characterDue = !run.charFilmSeen;
  const missionsDue = missionFilmsDue(run.filmsSeenAt);
  if (!characterDue && !missionsDue) return none();
  const ending: Ending | null = run.ending === "custody" || run.ending === "revenge" ? run.ending : null;
  const items = filmsEarned(run.mission, run.active, MISSIONS.length, run.filmsSeenAt, ending, characterDue);
  if (items.length === 0) {
    await prisma.missionRun.updateMany({ where: { playerId: player.id }, data: { filmsSeenAt: missionFilmsStamp(), charFilmSeen: true } });
  }
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

// Called as soon as the films start (or are skipped), so closing the app half-way does not bring them back.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!player) return NextResponse.json({ ok: true });
  await prisma.missionRun.updateMany({ where: { playerId: player.id }, data: { charFilmSeen: true } });
  await prisma.missionRun.updateMany({
    where: { playerId: player.id, OR: [{ filmsSeenAt: null }, { filmsSeenAt: { lt: MISSION_FILMS_FROM } }] },
    data: { filmsSeenAt: missionFilmsStamp() }
  });
  return NextResponse.json({ ok: true });
}
