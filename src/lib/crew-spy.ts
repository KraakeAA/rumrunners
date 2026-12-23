import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { WALL_SELECT, counts, layerState, settleLayers } from "@/lib/crew-layers";

// The Crew Investigator: a detective who finds out how a crew's layers are set up right now, so a shooter knows which
// order to take them down in (anyone shot while a wall outside him still stands kills the shooter instead).
// He is hired by crew name on the Search page, reports after a wait, and the report then stays open for a while.
// While it is open the report is worked out fresh every time it is looked at, so it follows men dying and walls falling.

export const CREW_SPY = {
  name: "Crew Investigator",
  note: "Finds out who stands in each wall of a crew, and what order to shoot them in.",
  price: 25_000_000,
  minMinutes: 20,
  maxMinutes: 40,
  windowMinutes: 30
};

type Db = Prisma.TransactionClient | typeof prisma;

export type SpyMan = { name: string; status: "standing" | "down" | "dead" };
export type SpyWall = { key: string; label: string; open: boolean; men: SpyMan[] };
export type CrewReport = {
  crewName: string;
  state: "off" | "warming" | "up";
  walls: SpyWall[];
  // Plain words: who can be shot right now.
  next: string;
};

const ukTime = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

// The layers of a crew as they stand at this moment. Null if the crew no longer exists.
export async function crewReport(db: Db, crewId: string, now = new Date()): Promise<CrewReport | null> {
  await settleLayers(db as Prisma.TransactionClient, crewId, now);
  const crew = await db.crew.findUnique({
    where: { id: crewId },
    select: {
      name: true,
      leaderId: true,
      layersOn: true,
      layersStartAt: true,
      layersPaidUntil: true,
      members: { select: WALL_SELECT, orderBy: { username: "asc" } }
    }
  });
  if (!crew) return null;
  const state = layerState(crew, now);
  const wallOf = (m: { id: string; crewRole: string }) =>
    m.id === crew.leaderId ? "boss" : m.crewRole === "council" ? "council" : m.crewRole === "enforcer" ? "enforcer" : "member";
  const defs = [
    ["member", "Members"],
    ["enforcer", "Enforcers"],
    ["council", "Council"],
    ["boss", "Boss"]
  ] as const;
  let blocked = false; // a wall further out is still standing
  const walls: SpyWall[] = defs.map(([key, label]) => {
    const here = crew.members.filter((m) => wallOf(m) === key);
    const men: SpyMan[] = here.map((m) => ({
      name: m.username,
      status: m.health <= 0 ? "dead" : counts(m, now) ? "standing" : "down"
    }));
    const open = state !== "up" || !blocked;
    if (state === "up" && men.some((x) => x.status === "standing")) blocked = true;
    return { key, label, open, men };
  });
  let next: string;
  if (state === "off") next = "The layers are off. Everyone in this crew can be shot.";
  else if (state === "warming") next = "The layers are switched on but the walls are not up yet. Until they are, everyone in this crew can be shot.";
  else {
    const firstStanding = walls.find((w) => w.men.some((x) => x.status === "standing"));
    next = firstStanding
      ? `Shoot the ${firstStanding.label.toLowerCase()} first. Nobody behind them can be shot until every one of them is down.`
      : "No wall is standing. Everyone in this crew can be shot.";
  }
  return { crewName: crew.name, state, walls, next };
}

// Reports that have come due: tell the hirer, and start the window the report stays open for.
export async function settleCrewSpies(hunterId: string) {
  const now = new Date();
  const due = await prisma.crewSpy.findMany({ where: { hunterId, status: "searching", reportAt: { lte: now } } });
  for (const s of due) {
    const crew = await prisma.crew.findUnique({ where: { id: s.crewId }, select: { id: true } });
    if (!crew) {
      const moved = await prisma.crewSpy.updateMany({ where: { id: s.id, status: "searching" }, data: { status: "lost" } });
      if (moved.count === 1) {
        await prisma.message.create({
          data: { toId: hunterId, fromName: "The Detective Agency", subject: "The crew is gone", body: `${s.crewName} has broken up, so there is nothing to report. Your fee is not refunded.` }
        });
      }
      continue;
    }
    const endsAt = new Date(s.reportAt.getTime() + CREW_SPY.windowMinutes * 60_000);
    const moved = await prisma.crewSpy.updateMany({ where: { id: s.id, status: "searching" }, data: { status: "reported", windowEndsAt: endsAt } });
    if (moved.count === 1) {
      await prisma.message.create({
        data: {
          toId: hunterId,
          fromName: "The Detective Agency",
          subject: `Report on ${s.crewName}`,
          body: `Our man has finished watching ${s.crewName}. Open the Search page to see how their layers stand. The report is kept up to date until ${ukTime(endsAt)} (${CREW_SPY.windowMinutes} minutes).`
        }
      });
    }
  }
  await prisma.crewSpy.updateMany({ where: { hunterId, status: "reported", windowEndsAt: { lte: now } }, data: { status: "expired" } });
}
