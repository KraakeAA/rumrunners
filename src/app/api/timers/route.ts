import { NextResponse } from "next/server";
import { factorAt, halfWindow, ocShaveMs } from "@/lib/brothel-server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { CRIMES, crimeCooldownSeconds } from "@/lib/game";
import { THEFT_COOLDOWNS, THEFT_LEVELS } from "@/lib/era";
import { ocWaitLeft } from "@/lib/oc";
import { jailRemaining } from "@/lib/jail";

type Row = { name: string; seconds: number };

// Everything you are waiting on: crimes, auto theft, an organised crime, jail and travel.
// Only timers that are still counting down are listed.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const player = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, ocResetAt: true, jailUntil: true, theftTimes: true, travelArrivesAt: true, travelDestination: true, driveArrivesAt: true }
  });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const now = Date.now();
  const window = await halfWindow(prisma, player.id);
  const left = (endMs: number) => Math.ceil((endMs - now) / 1000);

  const [last, lastOc] = await Promise.all([
    prisma.crimeLog.groupBy({
      by: ["crimeType"],
      where: { playerId: player.id },
      _max: { createdAt: true }
    }),
    prisma.ocRecord.findFirst({
      where: { playerId: player.id },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true }
    })
  ]);

  const crimes: Row[] = [];
  const byName = new Map(last.map((l) => [l.crimeType, l._max.createdAt]));
  for (const c of CRIMES) {
    const at = byName.get(c.name);
    if (!at) continue;
    const s = left(at.getTime() + crimeCooldownSeconds(c.energyCost) * 1000 * factorAt(window, at.getTime()));
    if (s > 0) crimes.push({ name: c.name, seconds: s });
  }

  const thefts: Row[] = [];
  const times =
    player.theftTimes && typeof player.theftTimes === "object" ? (player.theftTimes as Record<string, string>) : {};
  for (const [level, secs] of Object.entries(THEFT_COOLDOWNS)) {
    const raw = times[level];
    if (!raw) continue;
    const t = new Date(raw);
    if (Number.isNaN(t.getTime())) continue;
    const s = left(t.getTime() + secs * 1000 * factorAt(window, t.getTime()));
    const def = THEFT_LEVELS.find((l) => String(l.level) === level);
    if (s > 0) thefts.push({ name: def?.name ?? `Level ${level}`, seconds: s });
  }

  const others: Row[] = [];
  if (lastOc) {
    // Clearing the wait (Gold Shop or an admin) ends the timer too.
    const s = ocWaitLeft(lastOc.createdAt, player.ocResetAt, new Date(), await ocShaveMs(prisma, player.id, lastOc.createdAt));
    if (s > 0) others.push({ name: "Organised crime", seconds: s });
  }
  const jail = jailRemaining(player.jailUntil, new Date());
  if (jail > 0) others.push({ name: "Jail", seconds: jail });
  if (player.travelArrivesAt) {
    const s = left(player.travelArrivesAt.getTime());
    if (s > 0) others.push({ name: player.travelDestination ? `Travel to ${player.travelDestination}` : "Railway", seconds: s });
  }
  if (player.driveArrivesAt) {
    const s = left(player.driveArrivesAt.getTime());
    if (s > 0) others.push({ name: "Drive", seconds: s });
  }

  return NextResponse.json({ crimes, thefts, others });
}
