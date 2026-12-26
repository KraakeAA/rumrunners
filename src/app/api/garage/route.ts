import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { expireEscrowsFor } from "@/lib/escrow";
import { policeSweep } from "@/lib/police";
import {
  EXPOSURE_MINUTES,
  HEAT_RULES_FROM,
  heatZone,
  makeFalsePlate,
  plateCity,
  PLATE_COST,
  AMBER_HEAT,
  MAX_HEAT,
  carModel,
  workBlock,
  SHIP_MINUTES,
  currentHeat,
  makePlate,
  needsShipping,
  MAX_HELD_CARS,
  repairCost,
  scrapFor,
  SHIP_CITIES,
  shipCost,
} from "@/lib/era";
import { driverOdds, driverVaultBonus, driverVaultMultiplier, fuelCost, sellValue } from "@/lib/cars";
import { carInJob } from "@/lib/cars-server";
import { cargoFromOf, cargoOf, cargoTotal } from "@/lib/booze";

// Each car carries its own booze. The equipped car's load is on the player (so the rest of the game
// reads it as before); a car that is put away keeps its load in its own cargo field.
function stashOf(raw: unknown): { cargo: Record<string, number>; from: Record<string, Record<string, number>> } {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { cargo: cargoOf(o.cargo), from: cargoFromOf(o.from) };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  try {
    const player = await prisma.player.findUnique({
      where: { userId },
      select: { id: true, money: true, currentCity: true, garageSlots: true, equippedCarId: true, cargo: true },
    });
    if (!player) {
      return NextResponse.json({ error: "Player not found." }, { status: 404 });
    }

    await expireEscrowsFor(prisma, player.id);

    const { rows, notices } = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const found = await policeSweep(tx, userId);
      const list = await tx.car.findMany({
        // Cars on the market or in the auction stay on the list (they still take up room), but can't be worked on.
        where: {
          ownerId: player.id,
          OR: [{ escrowId: null }, { escrowId: { startsWith: "market:" } }, { escrowId: { startsWith: "auction:" } }],
        },
        orderBy: { createdAt: "asc" },
      });
      // Give any car that has no plate yet one from the city it was stolen in.
      for (const c of list) {
        if (!c.plate) {
          c.plate = makePlate(c.originCity);
          await tx.car.update({ where: { id: c.id }, data: { plate: c.plate } });
        }
      }
      return { rows: list, notices: found };
    });

    const fresh = await prisma.player.findUnique({
      where: { userId },
      select: { money: true },
    });
    player.money = fresh?.money ?? player.money;

    // What each listed car is up for, to show on the list.
    const listedIds = rows.filter((c) => c.escrowId?.startsWith("market:")).map((c) => c.id);
    const listingRows = listedIds.length
      ? await prisma.carListing.findMany({ where: { carId: { in: listedIds }, status: "active" }, select: { carId: true, price: true, currency: true } })
      : [];
    const listingOf = new Map(listingRows.map((l) => [l.carId, { price: l.price, currency: l.currency }]));

    const now = Date.now();
    const loadedCrates = cargoTotal(cargoOf(player.cargo)); // the booze rides in the equipped car
    const cars = rows.flatMap((c) => {
      const m = carModel(c.model);
      if (!m) return [];
      const listed = c.escrowId?.startsWith("market:") ? "market" : c.escrowId?.startsWith("auction:") ? "auction" : null;
      const heat = c.garaged || listed ? 0 : currentHeat(c.heat, c.heatAt, now); // a car in the garage or on sale is green
      const shipped = c.city !== c.originCity;
      const exposed =
        !c.garaged && !listed && !c.plateChanged && !shipped && c.createdAt.getTime() >= HEAT_RULES_FROM;
      return [
        {
          id: c.id,
          ...m,
          scrap: scrapFor(m, c.damage),
          originCity: c.originCity,
          city: c.city,
          plate: c.plate,
          plateOrigin: plateCity(c.plate) ?? c.originCity,
          plateChanged: c.plateChanged,
          shipArrivesAt:
            c.shipArrivesAt && c.shipArrivesAt.getTime() > now ? c.shipArrivesAt.toISOString() : null,
          canWork: workBlock(c, player.currentCity, now) === null,
          exposedUntil: exposed
            ? new Date(c.createdAt.getTime() + EXPOSURE_MINUTES * 60_000).toISOString()
            : null,
          damage: c.damage,
          repairCost: repairCost(c.damage, m.tier),
          shipCost: shipCost(m.price),
          heat,
          zone: heatZone(heat),
          equipped: c.id === player.equippedCarId,
          garaged: c.garaged,
          favourite: c.favourite,
          listed,
          listing: listingOf.get(c.id) ?? null,
          hasShipped: c.hasShipped,
          loaded: c.id === player.equippedCarId ? loadedCrates : cargoTotal(stashOf(c.cargo).cargo),
          sell: sellValue(m, c.damage, heat),
          fuel: fuelCost(m),
          odds: driverOdds(m, c.damage, heat),
          vaultMultiplier: Math.round(driverVaultMultiplier(m) * driverVaultBonus(m) * 100) / 100,
        },
      ];
    });

    return NextResponse.json({
      money: player.money,
      currentCity: player.currentCity,
      cars,
      equippedCarId: player.equippedCarId,
      maxCars: MAX_HELD_CARS,
      garageSlots: player.garageSlots,
      plateCost: PLATE_COST,
      notices,
    });
  } catch (error) {
    console.error("Garage load failed:", error);
    return NextResponse.json(
      { error: "The garage is unavailable right now." },
            { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? "");
  const carId = String(body?.carId ?? "");

  const destination = String(body?.destination ?? "");

  const known = ["plate", "repair", "ship", "drop", "equip", "unequip", "sell", "store", "retrieve", "favourite"];
  if (!known.includes(action) || (action !== "unequip" && !carId)) {
    return NextResponse.json({ error: "Choose a car and a job." }, { status: 400 });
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

      if (action === "unequip") {
        // The booze stays in that car's boot; you are carrying nothing once it is put away.
        if (player.equippedCarId) {
          await tx.car.updateMany({
            where: { id: player.equippedCarId, ownerId: player.id },
            data: { cargo: { cargo: cargoOf(player.cargo), from: cargoFromOf(player.cargoFrom) } },
          });
        }
        await tx.player.update({ where: { id: player.id }, data: { equippedCarId: null, cargo: {}, cargoFrom: {} } });
        return { message: "You have put your car away. Nothing is equipped." };
      }

      const car = await tx.car.findFirst({ where: { id: carId, ownerId: player.id, escrowId: null } });
      const model = car ? carModel(car.model) : undefined;
      if (!car || !model) {
        // The police may just have taken it.
        if (notices.length > 0) return { message: notices.join(" "), caught: true };
        throw new Error("NO_CAR");
      }
      const now = new Date();

      const inTransit = !!car.shipArrivesAt && car.shipArrivesAt.getTime() > now.getTime();
      const block = workBlock(car, player.currentCity, now.getTime());

      // The star can be put on or taken off any car, wherever it is.
      if (action === "favourite") {
        // The birthday car is always starred, so it can never be sold, dropped or melted.
        if (model.bound) return { favourite: true, message: `The ${model.name} stays starred. It belongs to your account: it can't be sold, dropped, melted or traded.` };
        if (model.birthday) return { favourite: true, message: `The ${model.name} stays starred. It's a present: it can't be sold, dropped or melted.` };
        const next = !car.favourite;
        await tx.car.update({ where: { id: car.id }, data: { favourite: next } });
        return {
          favourite: next,
          message: next
            ? `Your ${model.name} [${car.plate}] is starred. It can't be sold, dropped or melted.`
            : `Your ${model.name} [${car.plate}] is no longer starred.`,
        };
      }

      // A starred car can't be sold or dropped until the star is taken off.
      if ((action === "sell" || action === "drop") && car.favourite) throw new Error("FAVOURITE");
      // A stolen car can't be sold until it has been shipped out of the city it was stolen in.
      if (action === "sell" && needsShipping(car)) throw new Error("NOT_SHIPPED_SELL");

      // A car in the garage can only be taken out, sold or dropped.
      if (car.garaged && ["equip", "plate", "repair", "ship", "store"].includes(action)) {
        throw new Error(action === "store" ? "ALREADY_GARAGED" : "GARAGED");
      }
      if (!car.garaged && action === "retrieve") throw new Error("NOT_GARAGED");

      if (action === "store") {
        if (inTransit) throw new Error("IN_TRANSIT");
        // A stolen car has to be shipped out of the city it was stolen in before it can be garaged.
        if (!car.hasShipped || needsShipping(car)) throw new Error("NOT_SHIPPED");
        if (player.equippedCarId === car.id) throw new Error("EQUIPPED");
        if (cargoTotal(stashOf(car.cargo).cargo) > 0) throw new Error("LOADED");
        if (await carInJob(tx, car.id)) throw new Error("IN_JOB");
        const stored = await tx.car.count({ where: { ownerId: player.id, garaged: true } });
        if (player.garageSlots <= 0) throw new Error("NO_GARAGE");
        if (stored >= player.garageSlots) throw new Error("GARAGE_FULL");
        // In the garage a car is green for good, and it gets a free plate change.
        const plate = makeFalsePlate(car.originCity, car.plate);
        await tx.car.update({
          where: { id: car.id },
          data: { garaged: true, plate, heat: 0, heatAt: now, plateChanged: true, sweptAt: now },
        });
        return { message: `Your ${model.name} is in the garage with a fresh plate, ${plate}. Nobody can find it there.` };
      }

      if (action === "retrieve") {
        const held = await tx.car.count({ where: { ownerId: player.id, garaged: false } });
        if (held >= MAX_HELD_CARS) throw new Error("HOLD_FULL");
        await tx.car.update({ where: { id: car.id }, data: { garaged: false, heat: 0, heatAt: now, sweptAt: now } });
        return { message: `Your ${model.name} [${car.plate}] is out of the garage. Keep it out of sight.` };
      }

      // A car with booze in its boot can't be sold or dropped: sell the crates first.
      if (action === "sell" || action === "drop") {
        const held = player.equippedCarId === car.id ? cargoOf(player.cargo) : stashOf(car.cargo).cargo;
        if (cargoTotal(held) > 0) throw new Error("LOADED");
      }

      // A car lined up for an organised crime job can't be sold, dropped or shipped away from it.
      if ((action === "sell" || action === "drop" || action === "ship") && (await carInJob(tx, car.id))) {
        throw new Error("IN_JOB");
      }

      if (action === "equip") {
        if (inTransit) throw new Error("IN_TRANSIT");
        if (player.equippedCarId !== car.id) {
          // Put the old car's booze back in its own boot, then take this car's load.
          let nextCargo = stashOf(car.cargo).cargo;
          let nextFrom = stashOf(car.cargo).from;
          if (player.equippedCarId) {
            await tx.car.updateMany({
              where: { id: player.equippedCarId, ownerId: player.id },
              data: { cargo: { cargo: cargoOf(player.cargo), from: cargoFromOf(player.cargoFrom) } },
            });
          } else if (cargoTotal(cargoOf(player.cargo)) > 0 && cargoTotal(nextCargo) === 0) {
            // Booze left over from before each car had its own boot goes into this car.
            nextCargo = cargoOf(player.cargo);
            nextFrom = cargoFromOf(player.cargoFrom);
          }
                    await tx.car.update({ where: { id: car.id }, data: { cargo: {} } });
          await tx.player.update({
            where: { id: player.id },
            data: { equippedCarId: car.id, cargo: nextCargo, cargoFrom: nextFrom },
          });
        }
        return { message: `Your ${model.name} [${car.plate}] is equipped. It is the car you drive, smuggle in and take on jobs.` };
      }

      if (action === "sell") {
        if (inTransit) throw new Error("IN_TRANSIT");
        const price = sellValue(model, car.damage, currentHeat(car.heat, car.heatAt, now.getTime()));
        const gone = await tx.car.deleteMany({ where: { id: car.id, ownerId: player.id, escrowId: null } });
        if (gone.count !== 1) throw new Error("NO_CAR");
        await tx.player.update({
          where: { id: player.id },
          data: {
            money: { increment: price },
            ...(player.equippedCarId === car.id ? { equippedCarId: null } : {}),
          },
        });
        return { sold: price, message: `You sold the ${model.name} [${car.plate}] for £${price.toLocaleString("en-GB")}.` };
      }
            if (action === "drop") {
        // Abandon the car for good. It can't be dropped while it is being used in a trade.
        await tx.car.delete({ where: { id: car.id } });
        if (player.equippedCarId === car.id) await tx.player.update({ where: { id: player.id }, data: { equippedCarId: null } });
        return { message: `You dumped the ${model.name} [${car.plate}] and walked away.` };
      }

      if (action === "plate") {
        if (block) throw new Error(block);
                const paid = await tx.player.updateMany({
          where: { id: player.id, money: { gte: PLATE_COST } },
          data: { money: { decrement: PLATE_COST } },
        });
        if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

        // A false plate never shows the city the car was stolen in, and the car goes green.
        const plate = makeFalsePlate(car.originCity, car.plate);
        await tx.car.update({
          where: { id: car.id },
          data: { plate, heat: 0, heatAt: now, plateChanged: true },
        });
        return { plate, message: `Your ${model.name} now carries the plate ${plate}. It is off the radar.` };
      }

      if (action === "ship") {
        if (inTransit) throw new Error("IN_TRANSIT");
        if (!SHIP_CITIES.includes(destination)) throw new Error("BAD_CITY");
        if (destination === car.city) throw new Error("ALREADY_THERE");
        // A car with booze in its boot can't go by rail freight: sell the crates first (or drive it there yourself).
        const aboard = player.equippedCarId === car.id ? cargoOf(player.cargo) : stashOf(car.cargo).cargo;
        if (cargoTotal(aboard) > 0) throw new Error("LOADED_SHIP");
        const fee = shipCost(model.price);
        const paid = await tx.player.updateMany({
          where: { id: player.id, money: { gte: fee } },
          data: { money: { decrement: fee } },
        });
        if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");
        await tx.car.update({
          where: { id: car.id },
          data: {
            city: destination,
            // Back to where it was stolen: red at once. First trip away on stolen plates: amber.
            // A plated car otherwise keeps the heat it has.
            ...(car.plateChanged
              ? {}
              : destination === car.originCity
                ? { heat: MAX_HEAT, heatAt: now }
                : { heat: AMBER_HEAT, heatAt: now }),
            hasShipped: true,
            shipArrivesAt: new Date(now.getTime() + SHIP_MINUTES * 60_000),
          },
        });
        return {
          message: `Your ${model.name} [${car.plate}] is on its way to ${destination} for £${fee.toLocaleString("en-GB")}. It arrives in ${SHIP_MINUTES} minutes.`,
        };
      }

      if (car.damage <= 0) throw new Error("NOT_DAMAGED");
      if (block) throw new Error(block);
      const cost = repairCost(car.damage, model.tier);
      const paid = await tx.player.updateMany({
        where: { id: player.id, money: { gte: cost } },
        data: { money: { decrement: cost } },
      });
      if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

      await tx.car.update({ where: { id: car.id }, data: { damage: 0 } });
      return { message: `Your ${model.name} is as good as new. Repairs cost £${cost.toLocaleString("en-GB")}.` };
    });

    const player = await prisma.player.findUnique({
      where: { userId },
      select: { money: true },
    });

    return NextResponse.json({ ok: true, money: player?.money ?? 0, ...result, notices });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    const map: Record<string, [string, number]> = {
      NO_CAR: ["You do not own that car.", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash.", 400],
      NOT_DAMAGED: ["That car is not damaged.", 400],
      BAD_CITY: ["Choose a city to ship it to.", 400],
      IN_TRANSIT: ["That car is still on its way. Wait for it to arrive.", 400],
      NOT_SHIPPED: ["Ship the car out of the city it was stolen in first. Only then can it go in the garage.", 400],
      ALREADY_GARAGED: ["That car is already in the garage.", 400],
      NOT_GARAGED: ["That car is not in the garage.", 400],
      GARAGED: ["That car is in the garage. Take it out first.", 400],
      EQUIPPED: ["Put that car away first. You can't garage the car you are driving.", 400],
      NO_GARAGE: ["You don't have a garage yet. Buy garage space in the Store.", 400],
      GARAGE_FULL: ["You have no more space in your garage. Buy more garage space in the Store, or take a car out first.", 400],
      HOLD_FULL: [`You have no more space on your car list (${MAX_HELD_CARS} cars). Sell, drop or garage a car to make room before you take one out of the garage.`, 400],
      NOT_SHIPPED_SELL: ["This car needs shipping first. You can only sell a car once it has been shipped out of the city it was stolen in.", 400],
      FAVOURITE: ["That car is starred. Take the star off first.", 400],
      LOADED: ["That car has booze in its boot. Sell the crates first.", 400],
      LOADED_SHIP: ["That car has booze in its boot, and the railway won't carry it. Sell the crates first, or drive it there yourself.", 400],
      IN_JOB: ["That car is lined up for an organised crime job. Leave the job first.", 400],
      AT_ORIGIN: ["You can't do that in the city the car was stolen in. Ship it to another city first.", 400],
      NOT_HERE: ["You need to be in the same city as the car. Travel there first.", 400],
      ALREADY_THERE: ["That car is already in that city.", 400],
      PLAYER_NOT_FOUND: ["Player not found.", 404],
    };
    if (map[m]) {
      return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    }
    console.error("Garage job failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
