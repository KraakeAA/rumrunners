import { hasPerk } from "@/lib/crew-perks";
import { memberLevel, perksOf } from "@/lib/bank-member";
import { isAdminUser } from "@/lib/admin-bypass";

import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { CITY_STORIES, MAX_DAMAGE, AMBER_HEAT, MAX_HEAT, RAIL_MINUTES, carModel, currentHeat, driveMinutes, milesBetween } from "@/lib/era";
import { CRASH_DAMAGE_MAX, CRASH_DAMAGE_MIN, crashChance, fuelCost } from "@/lib/cars";
import { equippedCar } from "@/lib/cars-server";
import { lockPlayer } from "@/lib/lock";
import { cargoOf, cargoTotal } from "@/lib/booze";
import { smokeCargoOf, smokeTotal } from "@/lib/smokes";
import { BORDER_HEAT_START, STATION_JAIL_REASON, STATION_JAIL_SECONDS, STATION_JAIL_SECURITY, borderHeatMinutesLeft, borderHeatNow, seizedAtStation } from "@/lib/borderheat";
import { boostNow } from "@/lib/speakeasy";
import { sendToJail } from "@/lib/jail";
import { inShootoutNow, settleShootouts } from "@/lib/shootout";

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
      crewId: true,
      cargo: true,
      smokes: true,
      equippedCarId: true,
      jailUntil: true,
      currentCity: true,
      travelDestination: true,
      travelStartedAt: true,
      travelArrivesAt: true,
      driveStartedAt: true,
      driveArrivesAt: true,
      borderHeat: true,
      borderHeatAt: true,
      suppliesUsedAt: true,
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
          key: car.model,
          name: model.name,
          plate: car.plate,
          city: car.city,
          speed: model.speed,
          boot: model.boot,
          damage: car.damage,
          heat: currentHeat(car.heat, car.heatAt, now),
          // Miles and journey time to every other city, for this car as it is now.
          trips: Object.fromEntries(
            CITIES.filter((c) => c !== player!.currentCity).map((c) => {
              const miles = milesBetween(player!.currentCity, c);
              return [c, { miles, minutes: driveMinutes(model, miles, car.damage) }];
            })
          ),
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
      driveCooldown: getCooldown(player.driveArrivesAt, player.driveStartedAt),
      borderHeat: borderHeatNow(player.borderHeat, player.borderHeatAt),
      borderHeatMinutes: borderHeatMinutesLeft(player.borderHeat, player.borderHeatAt),
      borderHeatRaw: player.borderHeat,
      borderHeatAt: player.borderHeatAt,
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
    // Smuggler's Tipple from the Speakeasy halves the border heat a crossing puts on you.
    const startHeat = Math.round(BORDER_HEAT_START * (1 - boostNow(player.suppliesUsedAt, "heat")));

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

    // No leaving town in the middle of a shootout.
    if (!admin) {
      await settleShootouts(player.id);
      if (await inShootoutNow(prisma, player.id)) {
        return NextResponse.json({ error: "You are in a shootout. You can't leave until it is over." }, { status: 400 });
      }
    }

    // The car and the train each have their own wait.
    const modeArrives = driving ? player.driveArrivesAt : player.travelArrivesAt;
    if (!admin && modeArrives && modeArrives.getTime() > now.getTime()) {
      const remaining = modeArrives.getTime() - now.getTime();

      return NextResponse.json(
        {
          error: driving ? "Your car needs a rest. You must wait before driving again." : "You must wait before taking the train again.",
          mode: driving ? "drive" : "rail",
          cooldownRemainingMs: remaining,
          cooldownUntil: modeArrives,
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
          select: { id: true, crewId: true, currentCity: true, equippedCarId: true, driveArrivesAt: true, smokes: true, cargo: true },
        });
        if (!me) throw new Error("NO_PLAYER");
        if (me.currentCity !== player!.currentCity) throw new Error("CHANGED");
        if (!admin && me.driveArrivesAt && me.driveArrivesAt.getTime() > now.getTime()) throw new Error("WAIT");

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
            // A car that has been shipped and given a false plate is unknown to the police, so coming home is fine.
            ...(car.plateChanged
              ? {}
              : destination === car.originCity
                ? { heat: MAX_HEAT, heatAt: now }
                : { heat: AMBER_HEAT, heatAt: now }),
          },
        });

        // Admins get border heat too, so it can be tested on an admin account.
        const heated = cargoTotal(cargoOf(me.cargo)) > 0;
        // The Rail pass crew perk: a quarter off the wait, for a drive too.
        const wait = Math.max(1, Math.round(driveMinutes(model, milesBetween(me.currentCity, destination), damage) * ((await hasPerk(tx, me.crewId, "rail", now.getTime())) ? 0.75 : 1) * (1 - (perksOf(await memberLevel(tx, me.id, now.getTime()))?.travel ?? 0))));
        const until = new Date(now.getTime() + wait * 60 * 1000);
        const moved = await tx.player.updateMany({
          where: { id: me.id, currentCity: me.currentCity },
          data: {
            currentCity: destination,
            travelDestination: null,
            driveStartedAt: now,
            driveArrivesAt: admin ? null : until,
            // Crossing a border with booze in the boot puts you on the police's books.
            ...(heated ? { borderHeat: startHeat, borderHeatAt: now } : {}),
          },
        });
        if (moved.count !== 1) throw new Error("CHANGED");
        return { model, car, fuel, crashed, hurt, wait, until, heated };
      }).catch((e: unknown) => {
        const m = e instanceof Error ? e.message : "";
        if (m === "SMOKES") return { error: "You can't travel in a car with cigarettes or cigars on you. Get rid of them first, or take the train.", status: 400 };
        if (m === "BOTH") return { error: "You can't drive with cigarettes or cigars on you, and booze can't go on the train. Sell one of them first.", status: 400 };
        if (m === "NO_CAR") return { error: "You have no car equipped in this city. Equip one on the Cars page (it has to be here with you).", status: 400 };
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
        message: (admin ? "Admin: no travel cooldown." : `You can drive again in ${outcome.wait} minutes.`) + note + (outcome.heated ? " Word has got out about your load: the police are watching the stations." : ""),
        welcome: story?.welcome ?? `Welcome to ${destination}`,
        history: story?.history ?? "",
        mode: "drive",
        vehicle: `your ${outcome.model.name}`,
        minutes: outcome.wait,
        fuel: outcome.fuel,
        crashed: outcome.crashed,
        currentCity: destination,
        ...getCooldown(admin ? null : outcome.until, now),
        borderHeat: outcome.heated ? startHeat : borderHeatNow(player.borderHeat, player.borderHeatAt),
      });
    }

    // An equipped car that no longer exists (impounded, scrapped) is cleared, so it can't lock you in a city.
    if (player.equippedCarId) {
      const still = await prisma.car.findFirst({ where: { id: player.equippedCarId, ownerId: player.id }, select: { id: true } });
      if (!still) {
        await prisma.player.update({ where: { id: player.id }, data: { equippedCarId: null, cargo: {}, cargoFrom: {} } });
        player.equippedCarId = null;
        player.cargo = {};
      }
    }

    // Your car can't come on the train, so it has to be unequipped first. This applies to admins too, so they can test it properly.
    if (player.equippedCarId) {
      return NextResponse.json(
        { error: "You need to unequip your car first (Cars page) before you can take the train." },
        { status: 400 }
      );
    }

    // Booze goes in the boot of a car, so it can't go on a train (admins too).
    if (cargoTotal(cargoOf(player.cargo)) > 0) {
      const alsoSmokes = smokeTotal(smokeCargoOf(player.smokes)) > 0;
      return NextResponse.json(
        { error: alsoSmokes
            ? "You can't take booze on the train, and you can't drive with cigarettes or cigars on you. Sell one of them first."
            : "You can't take booze on the train. Get rid of it first, or drive." },
        { status: 400 }
      );
    }

    // Every railway journey takes the same time.
    const minutes = Math.max(1, Math.round(RAIL_MINUTES * ((await hasPerk(prisma, player.crewId, "rail", now.getTime())) ? 0.75 : 1) * (1 - (perksOf(await memberLevel(prisma, player.id, now.getTime()))?.travel ?? 0))));
    const cooldownUntil = new Date(now.getTime() + minutes * 60 * 1000);
    const userId = sessionUser;
    if (!userId) return NextResponse.json({ error: "You must be logged in to travel." }, { status: 401 });

    // Done in one locked step so a purchase can't slip in between the police search and the journey.
    const train = await prisma
      .$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({
          where: { id: player!.id },
          select: { currentCity: true, travelArrivesAt: true, smokes: true, borderHeat: true, borderHeatAt: true },
        });
        if (!me || me.currentCity !== player!.currentCity) throw new Error("CHANGED");
        if (!admin && me.travelArrivesAt && me.travelArrivesAt.getTime() > now.getTime()) throw new Error("CHANGED");

        // Cigarettes and cigars are what the police look for, and the hotter you are the likelier they find them.
        const held = smokeTotal(smokeCargoOf(me.smokes));
        const heat = borderHeatNow(me.borderHeat, me.borderHeatAt, now.getTime());
        const seized = held > 0 && seizedAtStation(heat);
        const crossingHot = held > 0 && !seized;

        await tx.player.update({
          where: { id: player!.id },
          data: {
            currentCity: destination,
            travelDestination: null,
            travelStartedAt: now,
            travelArrivesAt: admin ? null : cooldownUntil,
            ...(seized ? { smokes: {}, smokesFrom: {} } : {}),
            ...(crossingHot ? { borderHeat: startHeat, borderHeatAt: now } : {}),
          },
        });
        if (seized) await sendToJail(tx, player!.id, STATION_JAIL_SECONDS, STATION_JAIL_SECURITY, STATION_JAIL_REASON, now);
        return { seized, held, heat, crossingHot };
      })
      .catch((e: unknown) => {
        if (e instanceof Error && e.message === "CHANGED") return null;
        throw e;
      });

    if (!train) {
      return NextResponse.json({ error: "Your travel status has changed. Please try again." }, { status: 409 });
    }

    const story = CITY_STORIES[destination];

    return NextResponse.json({
      success: true,
      message: train.seized
          ? `The police were waiting at the station and searched you. They seized your ${train.held} case${train.held === 1 ? "" : "s"} of cigarettes and cigars and locked you up for ${STATION_JAIL_SECONDS / 60} minutes. Nobody can get you out of this one.`
          : (admin ? "Admin: no travel cooldown." : `You can take the train again in ${minutes} minutes.`) +
            (train.crossingHot ? " You got through, but you're on the police's books now." : ""),
      welcome: story?.welcome ?? `Welcome to ${destination}`,
      history: story?.history ?? "",
      mode: "rail",
      seized: train.seized,
      borderHeat: train.crossingHot ? startHeat : borderHeatNow(player.borderHeat, player.borderHeatAt),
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
