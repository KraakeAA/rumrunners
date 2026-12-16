import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isAdminUser, strengthFor } from "@/lib/admin-bypass";
import { levelOf } from "@/lib/training";
import { energyAfterRegen, maxEnergyFor } from "@/lib/game";
import { playMajor } from "@/lib/major-play";
import { crimeDone, gunBonusOf, majorCooldownSeconds, MAJOR_CRIMES, majorMinEnergy, majorPay, tierCrimes, tierMastered } from "@/lib/major-crimes";

// Which major jobs are open to this player, how long each has to wait, and what each would pay with the energy on hand.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await prisma.player.findUnique({ where: { userId } });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const now = new Date();
  const admin = await isAdminUser(userId);
  const groups = await prisma.crimeLog.groupBy({
    by: ["crimeType"],
    where: { playerId: player.id },
    _count: { _all: true }
  });
  const practice = new Map(groups.map((g) => [g.crimeType, g._count._all]));
  // The gun in hand counts towards 100%, the same as on the Crimes page.
  const gun = gunBonusOf(player.equipped, strengthFor(admin, player.strengthPts));
  const staminaLevel = levelOf(player.staminaPts);
  const regen = energyAfterRegen(player.energy, maxEnergyFor(player.rankLevel), player.lastEnergyAt, now, staminaLevel);

  const jobs = [];
  for (const m of MAJOR_CRIMES) {
    const last = await prisma.crimeLog.findFirst({
      where: { playerId: player.id, crimeType: m.name },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true }
    });
    const wait = last
      ? Math.max(0, Math.ceil(majorCooldownSeconds(m.tier) - (now.getTime() - last.createdAt.getTime()) / 1000))
      : 0;
    const crimes = tierCrimes(m.tier);
    jobs.push({
      id: m.id,
      tier: m.tier,
      open: admin || tierMastered(m.tier, practice, gun),
      wait: admin ? 0 : wait,
      minEnergy: majorMinEnergy(m.tier),
      pay: majorPay(m.tier, player.rankLevel, staminaLevel, majorMinEnergy(m.tier)),
      mastered: crimes.filter((c) => crimeDone(c, practice, gun)).length,
      total: crimes.length
    });
  }
  return NextResponse.json({ energy: regen.energy, jobs });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return playMajor(Number(body.tier));
}
