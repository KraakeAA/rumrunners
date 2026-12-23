import { hasPerk } from "@/lib/crew-perks";
import { memberLevel, perksOf } from "@/lib/bank-member";
import { NextResponse } from "next/server";
import { gymFactor } from "@/lib/brothel-server";
import { boostNow } from "@/lib/speakeasy";
import { lockPlayer } from "@/lib/lock";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { jailRemaining } from "@/lib/jail";
import { energyAfterRegen, gymEnergyScale, maxEnergyFor } from "@/lib/game";
import {
  MAX_LEVEL,
  SESSIONS,
  SESSION_NAMES,
  STATS,
  agilityBonus,
  pointsKey,
  progress,
  staminaDiscount,
  type StatKey
} from "@/lib/training";

class Refuse extends Error {}

type PointsRow = { strengthPts: number; staminaPts: number; agilityPts: number };

function statsView(p: PointsRow, factor = 1) {
  return STATS.map((s) => {
    const pr = progress(p[pointsKey(s.key)]);
    return {
      key: s.key,
      label: s.label,
      blurb: s.blurb,
      level: pr.level,
      into: pr.into,
      needed: pr.needed,
      maxed: pr.maxed,
      sessions: SESSIONS.map((x) => ({ key: x.key, name: SESSION_NAMES[s.key][x.key], energy: Math.max(1, Math.round(x.energy * factor)), xp: x.xp }))
    };
  });
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const stamina = progress(me.staminaPts).level;
  const agility = progress(me.agilityPts).level;

  // The extra share of XP each session gives right now, so the app can show what a session really pays.
  const nowMs = Date.now();
  const bonuses: { label: string; pct: number }[] = [];
  const brandy = boostNow(me.suppliesUsedAt, "gym", nowMs);
  if (brandy > 0) bonuses.push({ label: "BRANDY", pct: Math.round(brandy * 100) });
  if (await hasPerk(prisma, me.crewId, "gym", nowMs)) bonuses.push({ label: "CREW DEAL", pct: 10 });
  const tier = perksOf(await memberLevel(prisma, me.id, nowMs));
  if (tier && tier.gym > 0) bonuses.push({ label: `${tier.name.toUpperCase()} MEMBER`, pct: Math.round(tier.gym * 100) });

  return NextResponse.json({
    jailed: jailRemaining(me.jailUntil) > 0,
    maxEnergy: maxEnergyFor(me.rankLevel),
    bonuses,
    maxLevel: MAX_LEVEL,
    // A session costs the same at every rank, adjusted only for how fast that rank's energy comes back (see gymEnergyScale).
    stats: statsView(me, (await gymFactor(prisma, me.id)) * gymEnergyScale(me.rankLevel)),
    perks: {
      energySaved: Math.round(staminaDiscount(stamina) * 100),
      jailBonus: Math.round(agilityBonus(agility) * 100)
    }
  });
}

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const stat = String(body.stat ?? "") as StatKey;
    const session = SESSIONS.find((x) => x.key === String(body.session ?? ""));
    if (!STATS.some((s) => s.key === stat)) return NextResponse.json({ error: "Choose what to train." }, { status: 400 });
    if (!session) return NextResponse.json({ error: "Choose a training session." }, { status: 400 });

    const key = pointsKey(stat);

    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");
      if (jailRemaining(me.jailUntil) > 0) throw new Refuse("There is no gymnasium in a prison cell.");

      const now = new Date();
      const maxEnergy = maxEnergyFor(me.rankLevel);
      const regen = energyAfterRegen(me.energy, maxEnergy, me.lastEnergyAt, now, progress(me.staminaPts).level);
      const energyCost = Math.max(1, Math.round(session.energy * gymEnergyScale(me.rankLevel) * (await gymFactor(tx, me.id, now.getTime()))));

      if (progress(me[key]).maxed) throw new Refuse("You've reached the top level in that. There's nothing more to learn.");
      if (regen.energy < energyCost) throw new Refuse("You don't have enough energy for that session.");

      // Fighter's Brandy from the Speakeasy: 20% more XP while it lasts.
      const xp = Math.round(session.xp * (1 + boostNow(me.suppliesUsedAt, "gym", now.getTime()) + ((await hasPerk(tx, me.crewId, "gym", now.getTime())) ? 0.1 : 0) + (perksOf(await memberLevel(tx, me.id, now.getTime()))?.gym ?? 0))); // the Gym deal crew perk, and bank membership
      const updated = await tx.player.update({
        where: { id: me.id },
        data: {
          energy: regen.energy - energyCost,
          // A full tank has no running clock, so start one when energy is spent.
          lastEnergyAt: regen.energy >= maxEnergy ? now : regen.lastEnergyAt,
          ...(stat === "strength" ? { strengthPts: { increment: xp } } : {}),
          ...(stat === "stamina" ? { staminaPts: { increment: xp } } : {}),
          ...(stat === "agility" ? { agilityPts: { increment: xp } } : {})
        }
      });

      const before = progress(me[key]).level;
      const after = progress(updated[key]).level;
      return { updated, before, after, xp };
    });

    const label = STATS.find((s) => s.key === stat)!.label;
    const gained = result.after > result.before;

    return NextResponse.json({
      ok: true,
      message: gained
        ? `${label} is now level ${result.after}.`
        : `+${result.xp} ${label.toLowerCase()} xp.`,
      energy: result.updated.energy,
      levels: {
        strength: progress(result.updated.strengthPts).level,
        stamina: progress(result.updated.staminaPts).level,
        agility: progress(result.updated.agilityPts).level
      }
    });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Gym failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
