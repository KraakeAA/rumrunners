import { hasPerk } from "@/lib/crew-perks";
import { energyCostFor, levelOf } from "@/lib/training";
import { factorAt, halfWindow } from "@/lib/brothel-server";
import { FREE_ENERGY } from "@/lib/testing";
import { isAdminUser } from "@/lib/admin-bypass";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { rankFor } from "@/lib/titles";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { energyAfterRegen, levelFromXp, maxEnergyFor, theftEnergy } from "@/lib/game";
import { jailRemaining, sendToJail, sentenceFor } from "@/lib/jail";
import { notifyPromotion } from "@/lib/promotion";
import { policeSweep } from "@/lib/police";
import { boostNow } from "@/lib/speakeasy";
import {
  CARS,
  EXPOSURE_MINUTES,
  MAX_DAMAGE,
  makePlate,
  MAX_HELD_CARS,
  POLICE_CAR_CHANCE,
  STOLEN_HEAT,
  THEFT_COOLDOWNS,
  THEFT_LEVELS,
  theftChance,
} from "@/lib/era";
import { chaosXp } from "@/lib/chaos";

const STREETS: Record<string, string[]> = {
  London: ["a mews in Mayfair", "a side street off the Commercial Road", "outside a Soho club"],
  Birmingham: ["a back street in Digbeth", "outside a Bull Ring pub", "a lane in Small Heath"],
  Manchester: ["a street behind Piccadilly", "the Salford docks", "outside a Deansgate warehouse"],
  Liverpool: ["the Pier Head", "a lane off Scotland Road", "outside a Bold Street shop"],
  Glasgow: ["a close in the Gorbals", "outside a Sauchiehall Street hotel", "the Broomielaw quays"],
};

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

// How many times the player has tried each job, keyed by job number.
function practiceOf(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) out[k] = Math.floor(n);
    }
  }
  return out;
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const player = await prisma.player.findUnique({ where: { userId }, select: { theftPractice: true } });
  if (!player) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }
  return NextResponse.json({ practice: practiceOf(player.theftPractice) });
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const level = THEFT_LEVELS.find((l) => l.level === Number(body?.level));
  if (!level) {
    return NextResponse.json({ error: "Choose a type of job." }, { status: 400 });
  }

  try {
    // Police checks are settled first, in their own step, so a failed job can't undo them.
    const notices = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      return policeSweep(tx, userId);
    });

    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");

      const admin = await isAdminUser(userId, tx);
      if (!admin && player.rankLevel < level.minRank) throw new Error("RANK_TOO_LOW");

      const now = new Date();

      if (!admin && jailRemaining(player.jailUntil, now) > 0) throw new Error("JAILED");

      const times =
        player.theftTimes && typeof player.theftTimes === "object"
          ? (player.theftTimes as Record<string, string>)
          : {};
      // Each level has its own wait, counted from your last attempt at that level.
      let lastTry: Date | null = null;
      const lastRaw = times[String(level.level)];
      if (lastRaw) {
        const t = new Date(lastRaw);
        if (!Number.isNaN(t.getTime())) lastTry = t;
      }
      // The wait was fixed when that attempt was made: half length if Dolly's favour was running then, and it stays
      // half length even after the favour ends.
      const win = await halfWindow(tx, player.id);
      const cooldownMs = (THEFT_COOLDOWNS[level.level] ?? 180) * 1000 * factorAt(win, lastTry ? lastTry.getTime() : now.getTime());

      if (!admin && lastTry && now.getTime() - lastTry.getTime() < cooldownMs) {
        const remaining = Math.ceil(
          (cooldownMs - (now.getTime() - lastTry.getTime())) / 1000
        );
        throw new Error(`COOLDOWN:${remaining}`);
      }

      const maxEnergy = maxEnergyFor(player.rankLevel);
      const regen = energyAfterRegen(player.energy, maxEnergy, player.lastEnergyAt, now, levelOf(player.staminaPts));
      // Testing switch: with FREE_ENERGY on, jobs cost nothing.
      const energyCost = FREE_ENERGY ? 0 : energyCostFor(theftEnergy(level.minRank, level.level), levelOf(player.staminaPts));
      if (!admin && regen.energy < energyCost) throw new Error("NO_ENERGY");

      // Cars in the garage don't count: this is the room you have for cars out on the street.
      const owned = await tx.car.count({ where: { ownerId: player.id, garaged: false } });
      if (owned >= MAX_HELD_CARS) throw new Error(`GARAGE_FULL:${MAX_HELD_CARS}`);

      // Which car turns up: every model is possible, weighted by level.
      // The police car and the event cars are never in the normal pool; the police car is a tiny chance on any job.
      // A tier's chance is shared equally between the cars in it, so adding a car never changes the odds.
      const pool = CARS.filter((c) => !c.police && !c.event);
      const weighted = pool.map((c) => ({ c, w: level.weights[c.tier - 1] / Math.max(1, pool.filter((p) => p.tier === c.tier).length) }));
      const total = weighted.reduce((n, x) => n + x.w, 0);
      let roll = Math.random() * total;
      let model = weighted[0].c;
      for (const x of weighted) {
        roll -= x.w;
        if (roll <= 0) {
          model = x.c;
          break;
        }
      }
      const policeCar = CARS.find((c) => c.police);
      if (policeCar && Math.random() < POLICE_CAR_CHANCE) model = policeCar;

      const practice = practiceOf(player.theftPractice);
      const tries = practice[String(level.level)] ?? 0;
      // Mother's Ruin (gin) from the Speakeasy adds 10% on top, so it can lift you past the 50% cap to 60%.
      const baseChance = theftChance(level, tries);
      const ginBoost = boostNow(player.suppliesUsedAt, "theft", now.getTime());
      const crewBoost = (await hasPerk(tx, player.crewId, "cars", now.getTime())) ? 0.1 : 0; // the Car thieves crew perk
      const chance = Math.min(0.6, baseChance + ginBoost + crewBoost);
      const newPractice = { ...practice, [String(level.level)]: tries + 1 };
      const success = Math.random() < chance;
      const place = pick(STREETS[player.currentCity] ?? STREETS.London);

      // Finer cars give 8% more XP for each class above the cheapest.
      const xp = await chaosXp(success ? Math.round(level.xp * (1 + 0.08 * (model.tier - 1))) : 3);
      const fine = 0; // no fines for failing
      const newXp = player.experience + xp;
      const newLevel = Math.max(player.rankLevel, levelFromXp(newXp));

      const updated = await tx.player.update({
        where: { id: player.id },
        data: {
          energy: Math.max(0, regen.energy - energyCost),
          maxEnergy: maxEnergyFor(newLevel),
          // A full tank has no running clock, so start one when energy is spent.
          lastEnergyAt:
            regen.energy >= maxEnergy ? now : regen.lastEnergyAt,
          experience: newXp,
          rankLevel: newLevel,
          rank: await rankFor(tx, player.id, newLevel),
          lastTheftAt: now,
          ...(success ? { theftWins: { increment: 1 } } : { theftFails: { increment: 1 } }),
          theftTimes: { ...times, [String(level.level)]: now.toISOString() },
          theftPractice: newPractice,
        },
      });

      await notifyPromotion(tx, player.id, player.rankLevel, newLevel);

      let jailSeconds = 0;
      if (!admin && !success && Math.random() < 0.4) {
        const sentence = sentenceFor(level.level + 1, player.rankLevel);
        jailSeconds = await sendToJail(
          tx,
          player.id,
          sentence.seconds,
          sentence.security,
          `Caught stealing a car (${level.name})`,
          now,
          true
        );
        // The wait for this job starts when you come out, not when you were caught.
        if (jailSeconds > 0) {
          await tx.player.update({
            where: { id: player.id },
            data: { theftTimes: { ...times, [String(level.level)]: new Date(now.getTime() + jailSeconds * 1000).toISOString() } }
          });
        }
      }

      let carId: string | null = null;
      let heat = 0;
      let plate = "";
      let damage = 0;
      if (success) {
        heat = STOLEN_HEAT; // fresh from the street: red hot
        plate = makePlate(player.currentCity);
        damage = Math.floor(Math.random() * (MAX_DAMAGE + 1));
        const car = await tx.car.create({
          data: {
            ownerId: player.id,
            model: model.key,
            originCity: player.currentCity,
            city: player.currentCity,
            heat,
            plate,
            damage,
            heatAt: now,
            sweptAt: now,
          },
        });
        carId = car.id;
      }

      return {
        success,
        carId,
        car: model,
        place,
        city: player.currentCity,
        chance: Math.round(chance * 100),
        practice: newPractice,
        heat,
        plate,
        damage,
        fine,
        xpGained: xp,
        energy: updated.energy,
        maxEnergy: updated.maxEnergy,
        money: updated.money,
        experience: updated.experience,
        rank: updated.rank,
        rankLevel: updated.rankLevel,
        leveledUp: newLevel > player.rankLevel,
        jailSeconds,
        notices,
        exposureMinutes: EXPOSURE_MINUTES,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
        const m = error instanceof Error ? error.message : "";
    if (m.startsWith("COOLDOWN:")) {
      return NextResponse.json({ error: "COOLDOWN", remaining: Number(m.split(":")[1]) }, { status: 429 });
    }
    if (m.startsWith("GARAGE_FULL:")) {
      return NextResponse.json(
        { error: `You can only hold ${m.split(":")[1]} cars outside the garage. Sell or melt one, or send one to the garage.` },
        { status: 400 }
      );
    }
    const map: Record<string, [string, number]> = {
      JAILED: ["You're locked up. Wait out your sentence or try to break out.", 403],
      NO_ENERGY: ["You're exhausted. Wait for your energy to recover.", 400],
      RANK_TOO_LOW: ["You need a higher rank for that job.", 403],
      PLAYER_NOT_FOUND: ["Player not found.", 404],
    };
    if (map[m]) {
      return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    }
    console.error("Auto theft failed:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
