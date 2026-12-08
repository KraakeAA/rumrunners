import { isAdminUser } from "@/lib/admin-bypass";

import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { CITY_STORIES, MAX_DAMAGE, AMBER_HEAT, MAX_HEAT, RAIL_MINUTES, carModel, currentHeat, effectiveMinutes } from "@/lib/era";
import { CRASH_DAMAGE_MAX, CRASH_DAMAGE_MIN, crashChance, fuelCost } from "@/lib/cars";
import { equippedCar } from "@/lib/cars-server";
import { lockPlayer } from "@/lib/lock";
import { cargoOf, cargoTotal } from "@/lib/booze";
import { smokeCargoOf, smokeTotal } from "@/lib/smokes";

const CITIES = [
  "London",
  "Birmingham",
  "Manchester",
  "Liverpool",
  "Glasgow",
];


async function getPlayer() {
  const userId = await getSessionUserId();

  if (!userId) return null;

  return prisma.player.findUnique({
    where: { userId },
    select: {
      id: true,
      cargo: true,
      smokes: true,
      equippedCarId: true,
      jailUntil: true,
      currentCity: true,
      travelDestination: true,
      travelStartedAt: true,
      travelArrivesAt: true,
    },
  });
}

// Converts any journey started under the old system into
// an instant arrival while preserving its original cooldown end.
async function resolveOldTravel(
  player: NonNullable<Awaited<ReturnType<typeof getPlayer>>>
) {
  if (!player.travelDestination) return;

  await prisma.player.updateMany({
    where: {
      id: player.id,
      travelDestination: player.travelDestination,
    },
    data: {
      currentCity: player.travelDestination,
      travelDestination: null,
    },
  });
}

function getCooldown(travelArrivesAt: Date | null, travelStartedAt?: Date | null) {
  if (!travelArrivesAt) {
    return {
      canTravel: true,
      cooldownUntil: null,
      cooldownRemainingMs: 0,
      cooldownTotalMs: 0,
    };
  }

  const remaining = Math.max(
    0,
    travelArrivesAt.getTime() - Date.now()
  );

  return {
    canTravel: remaining === 0,
    cooldownUntil: travelArrivesAt,
    cooldownRemainingMs: remaining,
    // How long the wait was in all, so the bar fills correctly for a drive as well as a train.
    cooldownTotalMs: travelStartedAt ? Math.max(remaining, travelArrivesAt.getTime() - travelStartedAt.getTime()) : RAIL_MINUTES * 60_000,
  };
}

export async function GET() {
  try {
    let player = await getPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "You must be logged in to use the Railway." },
        { status: 401 }
      );
    }

    await resolveOldTravel(player);

    player = await getPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Player not found." },
        { status: 404 }
      );
    }

    // The car this player has equipped, for the Drive tab.
    let drive: Record<string, unknown> = { car: null };
    const car = player.equippedCarId
      ? await prisma.car.findFirst({ where: { id: player.equippedCarId, ownerId: player.id, escrowId: null } })
      : null;
    const model = car ? carModel(car.model) : undefined;
    if (car && model) {
      const now = Date.now();
      const inTransit = !!car.shipArrivesAt && car.shipArrivesAt.getTime() > now;
      drive = {
        car: {
          id: car.id,
          name: model.name,
          plate: car.plate,
          city: car.city,
          speed: model.speed,
          boot: model.boot,
          damage: car.damage,
          heat: currentHeat(car.heat, car.heatAt, now),
          minutes: effectiveMinutes(model, car.damage),
          fuel: fuelCost(model),
          here: !inTransit && car.city === player.currentCity,
          inTransit,
        },
      };
    }

    return NextResponse.json({
      cities: CITIES,
      currentCity: player.currentCity,
      stories: CITY_STORIES,
      crates: cargoTotal(cargoOf(player.cargo)),
      ...drive,
      ...getCooldown(player.travelArrivesAt, player.travelStartedAt),
    });
  } catch (error) {
    console.error("Railway GET error:", error);

    return NextResponse.json(
      { error: "Unable to load Railway information." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  try {
    let player = await getPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "You must be logged in to travel." },
        { status: 401 }
      );
    }

    await resolveOldTravel(player);

    player = await getPlayer();

    if (!player) {
      return NextResponse.json(
        { error: "Player not found." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const destination = body.destination;

    const driving = body.action === "drive";
    if (body.action !== "travel" && !driving) {
      return NextResponse.json(
        { error: "Invalid Railway action." },
        { status: 400 }
      );
    }

    if (
      typeof destination !== "string" ||
      !CITIES.includes(destination)
    ) {
      return NextResponse.json(
        { error: "Please select a valid destination." },
        { status: 400 }
      );
    }

    if (destination === player.currentCity) {
      return NextResponse.json(
        { error: "You are already in that city." },
        { status: 400 }
      );
    }

    const now = new Date();
    const sessionUser = await getSessionUserId();
    const admin = sessionUser ? await isAdminUser(sessionUser) : false;

    if (!admin && player.jailUntil && player.jailUntil.getTime() > now.getTime()) {
      return NextResponse.json(
        { error: "You can't take a train from a prison cell." },
        { status: 403 }
      );
    }

    if (
      !admin &&
      player.travelArrivesAt &&
      player.travelArrivesAt.getTime() > now.getTime()
    ) {
      const remaining = player.travelArrivesAt.getTime() - now.getTime();

      return NextResponse.json(
        {
          error: "You must wait before travelling again.",
          cooldownRemainingMs: remaining,
          cooldownUntil: player.travelArrivesAt,
        },
        { status: 400 }
      );
    }

    // A leader with a job planned has to stay in that city until it is done or called off.
    if (!admin) {
      const leading = await prisma.organisedCrime.findUnique({ where: { leaderId: player.id }, select: { id: true } });
      if (leading) {
        return NextResponse.json(
          { error: "You can't leave the city while you are leading an organised crime. Commit it or call it off first." },
          { status: 400 }
        );
      }
    }

    // ---- Driving: the equipped car takes you there. ----
    if (driving) {
      const userId = sessionUser;
      if (!userId) return NextResponse.json({ error: "You must be logged in to travel." }, { status: 401 });

      const outcome = await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({
          where: { id: player!.id },
          select: { id: true, currentCity: true, equippedCarId: true, travelArrivesAt: true, smokes: true, cargo: true },
        });
        if (!me) throw new Error("NO_PLAYER");
        if (me.currentCity !== player!.currentCity) throw new Error("CHANGED");
        if (!admin && me.travelArrivesAt && me.travelArrivesAt.getTime() > now.getTime()) throw new Error("WAIT");

        // Cigarettes and cigars are carried on you and only go by train.
        if (!admin && smokeTotal(smokeCargoOf(me.smokes)) > 0) throw new Error(cargoTotal(cargoOf(me.cargo)) > 0 ? "BOTH" : "SMOKES");

        const car = await equippedCar(tx, me.id, me.equippedCarId, me.currentCity);
        const model = car ? carModel(car.model) : undefined;
        if (!car || !model) throw new Error("NO_CAR");

        const fuel = fuelCost(model);
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: fuel } },
          data: { money: { decrement: fuel } },
        });
        if (paid.count !== 1) throw new Error("FUEL:" + fuel);

        // A rough road can knock the car about; slow, battered cars suffer most.
        const crashed = Math.random() * 100 < crashChance(model, car.damage);
        const hurt = crashed
          ? Math.min(MAX_DAMAGE - car.damage, CRASH_DAMAGE_MIN + Math.floor(Math.random() * (CRASH_DAMAGE_MAX - CRASH_DAMAGE_MIN + 1)))
          : 0;
        const damage = car.damage + Math.max(0, hurt);

        // The car travels with you. Leaving the city it was stolen in on stolen plates makes it warm; going back makes it red hot.
        await tx.car.update({
          where: { id: car.id },
          data: {
            city: destination,
            damage,
            hasShipped: true,
            ...(destination === car.originCity
              ? { heat: MAX_HEAT, heatAt: now }
              : !car.plateChanged
                ? { heat: AMBER_HEAT, heatAt: now }
                : {}),
          },
        });

        const wait = effectiveMinutes(model, damage);
        const until = new Date(now.getTime() + wait * 60 * 1000);
        const moved = await tx.player.updateMany({
          where: { id: me.id, currentCity: me.currentCity },
          data: {
            currentCity: destination,
            travelDestination: null,
            travelStartedAt: now,
            travelArrivesAt: admin ? null : until,
          },
        });
        if (moved.count !== 1) throw new Error("CHANGED");
        return { model, car, fuel, crashed, hurt, wait, until };
      }).catch((e: unknown) => {
        const m = e instanceof Error ? e.message : "";
        if (m === "SMOKES") return { error: "You can't travel in a car with cigarettes or cigars on you. Get rid of them first, or take the train.", status: 400 };
        if (m === "BOTH") return { error: "You can't drive with cigarettes or cigars on you, and booze can't go on the train. Sell one of them first.", status: 400 };
        if (m === "NO_CAR") return { error: "You have no car equipped in this city. Equip one in Character, Cars (it has to be here with you).", status: 400 };
        if (m === "WAIT") return { error: "You must wait before travelling again.", status: 400 };
        if (m === "CHANGED") return { error: "Your travel status has changed. Please try again.", status: 409 };
        if (m.startsWith("FUEL:")) return { error: `You can't afford the fuel. It costs £${m.slice(5)}.`, status: 400 };
        throw e;
      });

      if ("error" in outcome) return NextResponse.json({ error: outcome.error }, { status: outcome.status });

      const story = CITY_STORIES[destination];
      const note = outcome.crashed
        ? ` The ${outcome.model.name} took a knock on the road (+${outcome.hurt}% damage).`
        : "";
      return NextResponse.json({
        success: true,
        message: (admin ? "Admin: no travel cooldown." : `You can travel again in ${outcome.wait} minutes.`) + note,
        welcome: story?.welcome ?? `Welcome to ${destination}`,
        history: story?.history ?? "",
        vehicle: `your ${outcome.model.name}`,
        minutes: outcome.wait,
        fuel: outcome.fuel,
        crashed: outcome.crashed,
        currentCity: destination,
        ...getCooldown(admin ? null : outcome.until, now),
      });
    }

    // Your car can't come on the train, so it has to be unequipped first.
    if (!admin && player.equippedCarId) {
      return NextResponse.json(
        { error: "You need to unequip your car first (Character, Cars) before you can take the train." },
        { status: 400 }
      );
    }

    // Booze goes in the boot of a car, so it can't go on a train.
    if (!admin && cargoTotal(cargoOf(player.cargo)) > 0) {
      const alsoSmokes = smokeTotal(smokeCargoOf(player.smokes)) > 0;
      return NextResponse.json(
        { error: alsoSmokes
            ? "You can't take booze on the train, and you can't drive with cigarettes or cigars on you. Sell one of them first."
            : "You can't take booze on the train. Get rid of it first, or drive." },
        { status: 400 }
      );
    }

    // Every railway journey takes the same time.
    const minutes = RAIL_MINUTES;
    const cooldownUntil = new Date(now.getTime() + minutes * 60 * 1000);

    const result = await prisma.player.updateMany({
      where: {
        id: player.id,
        currentCity: player.currentCity,
        ...(admin
          ? {}
          : { OR: [{ travelArrivesAt: null }, { travelArrivesAt: { lte: now } }] }),
      },
      data: {
        currentCity: destination,
        travelDestination: null,
        travelStartedAt: now,
        travelArrivesAt: admin ? null : cooldownUntil,
      },
    });

    if (result.count !== 1) {
      return NextResponse.json(
        {
          error: "Your travel status has changed. Please try again.",
        },
        { status: 409 }
      );
    }

    const story = CITY_STORIES[destination];

    return NextResponse.json({
      success: true,
      message: admin ? "Admin: no travel cooldown." : `You can travel again in ${minutes} minutes.`,
      welcome: story?.welcome ?? `Welcome to ${destination}`,
      history: story?.history ?? "",
      vehicle: "the railway",
      minutes,
      currentCity: destination,
      ...getCooldown(admin ? null : cooldownUntil, now),
    });
  } catch (error) {
    console.error("Railway POST error:", error);

    return NextResponse.json(
      { error: "Something went wrong with your travel." },
      { status: 500 }
    );
  }
}
