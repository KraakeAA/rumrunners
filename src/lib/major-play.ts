import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isAdminUser, strengthFor } from "@/lib/admin-bypass";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { FREE_ENERGY } from "@/lib/testing";
import { levelOf } from "@/lib/training";
import { crimeCut, rankFor } from "@/lib/titles";
import { crewTax } from "@/lib/crew-tax";
import { ENERGY_UNIT, energyAfterRegen, levelFromXp, maxEnergyFor } from "@/lib/game";
import { jailRemaining, sendToJail, sentenceFor } from "@/lib/jail";
import { notifyPromotion } from "@/lib/promotion";
import {
  MAJOR_CHANCE,
  MAJOR_XP,
  majorCooldownSeconds,
  MAJOR_CRIMES,
  majorMinEnergy,
  majorPay,
  gunBonusOf,
  tierBase,
  tierMastered
} from "@/lib/major-crimes";
import { chaosXp, chaosCash } from "@/lib/chaos";

// Plays one major job. The Crimes page sends it through the normal crime route with the id major_1 to major_4.
export async function playMajor(tierNumber: number): Promise<NextResponse> {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const major = MAJOR_CRIMES.find((m) => m.tier === tierNumber);
  const base = major ? tierBase(major.tier) : null;
  if (!major || !base) return NextResponse.json({ error: "Unknown job." }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");

      const now = new Date();
      const admin = await isAdminUser(userId, tx);
      if (!admin && jailRemaining(player.jailUntil, now) > 0) throw new Error("JAILED");

      const groups = await tx.crimeLog.groupBy({
        by: ["crimeType"],
        where: { playerId: player.id },
        _count: { _all: true }
      });
      const practice = new Map(groups.map((g) => [g.crimeType, g._count._all]));
      // The gun in hand counts towards 100%, the same as on the Crimes page.
      const gun = gunBonusOf(player.equipped, strengthFor(admin, player.strengthPts));
      if (!admin && !tierMastered(major.tier, practice, gun)) throw new Error("NOT_MASTERED");

      const lastTry = await tx.crimeLog.findFirst({
        where: { playerId: player.id, crimeType: major.name },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true }
      });
      if (!admin && lastTry) {
        const left = Math.ceil(majorCooldownSeconds(major.tier) - (now.getTime() - lastTry.createdAt.getTime()) / 1000);
        if (left > 0) throw new Error(`COOLDOWN:${left}`);
      }

      const maxEnergy = maxEnergyFor(player.rankLevel);
      const staminaLevel = levelOf(player.staminaPts);
      const regen = energyAfterRegen(player.energy, maxEnergy, player.lastEnergyAt, now, staminaLevel);
      const cost = majorMinEnergy(major.tier);
      const free = FREE_ENERGY || admin;
      if (!free && regen.energy < cost) throw new Error("NO_ENERGY");

      // The job costs a set amount of energy (free for admins and in testing, but it pays the same).
      const spent = cost;
      const won = admin ? true : Math.random() < MAJOR_CHANCE;
      const wobble = 0.9 + Math.random() * 0.2;
      const gross = won ? await chaosCash(Math.max(1, Math.round(majorPay(major.tier, player.rankLevel, staminaLevel, spent) * wobble))) : 0;
      const cut = gross > 0 ? await crimeCut(tx, player.id, player.currentCity, gross) : 0;
      // The crew takes its tax off what is left, into the crew bank.
      const crewTook = gross > 0 ? await crewTax(tx, player.id, gross - cut) : 0;
      const net = gross - cut - crewTook;

      const xp = await chaosXp(won
        ? MAJOR_XP[major.tier] ?? 1000
        : Math.max(1, base.xpFail));
      const newXp = player.experience + xp;
      const newLevel = Math.max(player.rankLevel, levelFromXp(newXp));
      const newRank = await rankFor(tx, player.id, newLevel);

      const updated = await tx.player.update({
        where: { id: player.id },
        data: {
          energy: free ? regen.energy : regen.energy - cost,
          maxEnergy: maxEnergyFor(newLevel),
          lastEnergyAt: now,
          money: { increment: net },
          experience: newXp,
          rankLevel: newLevel,
          rank: newRank,
          lastCrimeAt: now
        }
      });
      await notifyPromotion(tx, player.id, player.rankLevel, newLevel);

      let jailSeconds = 0;
      if (!won && !admin) {
        const sentence = sentenceFor(base.energyCost / ENERGY_UNIT, player.rankLevel);
        jailSeconds = sentence.seconds;
        await sendToJail(tx, player.id, sentence.seconds, sentence.security, `Caught during ${major.name}`, now);
      }

      await tx.crimeLog.create({
        data: { playerId: player.id, crimeType: major.name, success: won, cashChange: net }
      });

      return {
        success: won,
        cashChange: net,
        energy: updated.energy,
        maxEnergy: updated.maxEnergy,
        money: updated.money,
        experience: updated.experience,
        rank: updated.rank,
        rankLevel: updated.rankLevel,
        crimeName: major.name,
        displayName: major.name,
        xpGained: xp,
        leveledUp: newLevel > player.rankLevel,
        tier: won ? "clean" : "caught",
        label: won ? "Major job done" : "Major job failed",
        sceneTitle: major.name,
        setup: `${major.text} It cost you ${spent} energy.`,
        result: won
          ? `It went off without a hitch. You walk away with £${net.toLocaleString("en-GB")}.`
          : "It all went wrong. The police were waiting and you have nothing to show for it.",
        streak: 0,
        streakBonus: 0,
        jailSeconds
      };
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("COOLDOWN:")) {
      return NextResponse.json({ error: "COOLDOWN", remaining: Number(message.split(":")[1]) }, { status: 429 });
    }
    if (message === "JAILED") return NextResponse.json({ error: "JAILED" }, { status: 403 });
    if (message === "NO_ENERGY") return NextResponse.json({ error: "NO_ENERGY" }, { status: 400 });
    if (message === "NOT_MASTERED") {
      return NextResponse.json({ error: "Master every crime in this tier to open its major job." }, { status: 403 });
    }
    if (message === "PLAYER_NOT_FOUND") return NextResponse.json({ error: "Player not found." }, { status: 404 });
    console.error("Major crime failed:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
