import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { carModel, scrapFor } from "@/lib/era";
import { carInJob } from "@/lib/cars-server";
import { FACTORY } from "@/lib/venues";
import { cargoOf, cargoTotal } from "@/lib/booze";

// How many crates are in a car's boot: the equipped car's load is kept on the player, a parked car keeps its own.
function parkedLoad(raw: unknown): number {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return cargoTotal(cargoOf(o.cargo));
}

// Melt a car down at the bullet factory for bullets.
export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const carId = String(body?.carId ?? "");
  if (!carId) {
    return NextResponse.json({ error: "Choose a car to melt down." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");

      // The factory in the city you are standing in must have an owner, and it can't be you.
      const factory = await tx.bulletFactory.findUnique({ where: { city: player.currentCity } });
      if (!factory || !factory.ownerId) throw new Error("NO_OWNER");
      if (factory.ownerId === player.id) throw new Error("OWN_FACTORY");
      if (factory.escrowId) throw new Error("ON_AUCTION");

      const car = await tx.car.findFirst({ where: { id: carId, ownerId: player.id, escrowId: null } });
      const model = car ? carModel(car.model) : undefined;
      if (!car || !model) throw new Error("NO_CAR");
      if (car.favourite) throw new Error("FAVOURITE");
      if (car.garaged) throw new Error("GARAGED");
      if (car.shipArrivesAt && car.shipArrivesAt.getTime() > Date.now()) throw new Error("IN_TRANSIT");
      if (await carInJob(tx, car.id)) throw new Error("IN_JOB");
      // A car with booze in its boot can't be melted: sell the crates first.
      const load = player.equippedCarId === car.id ? cargoTotal(cargoOf(player.cargo)) : parkedLoad(car.cargo);
      if (load > 0) throw new Error("LOADED");

      // Melting costs cash: so much for every bullet it gives. The owner keeps a small share and the
      // rest leaves the game.
      const gained = scrapFor(model, car.damage);
      const fee = gained * FACTORY.meltFeePerBullet;
      const ownerCut = Math.floor((fee * FACTORY.meltOwnerPercent) / 100);
      const paid = await tx.player.updateMany({
        where: { id: player.id, money: { gte: fee } },
        data: { money: { decrement: fee } },
      });
      if (paid.count !== 1) throw new Error("NO_MONEY:" + fee);
      if (ownerCut > 0) {
        await tx.player.update({ where: { id: factory.ownerId }, data: { money: { increment: ownerCut } } });
        await tx.bulletFactory.update({ where: { id: factory.id }, data: { meltEarned: { increment: ownerCut } } });
      }

      // Deleting first means two quick taps cannot melt the same car twice.
      const gone = await tx.car.deleteMany({ where: { id: car.id, ownerId: player.id } });
      if (gone.count !== 1) throw new Error("NO_CAR");
      await tx.player.updateMany({
        where: { id: player.id, equippedCarId: car.id },
        data: { equippedCarId: null, cargo: {}, cargoFrom: {} },
      });

      const updated = await tx.player.update({
        where: { id: player.id },
        data: { bullets: { increment: gained } },
      });
      return { bullets: updated.bullets, money: player.money - fee, gained, fee, name: model.name };
    });

    return NextResponse.json({
      ok: true,
      bullets: result.bullets,
      money: result.money,
      message: `The ${result.name} was melted down into ${result.gained.toLocaleString("en-GB")} bullets. It cost you £${result.fee.toLocaleString("en-GB")}.`,
    });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    if (m === "NO_OWNER") {
      return NextResponse.json({ error: "Nobody owns this factory, so it can't take your car." }, { status: 400 });
    }
    if (m === "ON_AUCTION") {
      return NextResponse.json({ error: "This factory is up for auction, so it is shut until the sale is over." }, { status: 400 });
    }
    if (m === "OWN_FACTORY") {
      return NextResponse.json({ error: "You can't melt cars at your own factory." }, { status: 400 });
    }
    if (m.startsWith("NO_MONEY")) {
      return NextResponse.json({ error: `Melting that car costs £${Number(m.slice(9)).toLocaleString("en-GB")}. You don't have enough cash on hand.` }, { status: 400 });
    }
    if (m === "FAVOURITE") {
      return NextResponse.json({ error: "That car is starred. Take the star off first." }, { status: 400 });
    }
    if (m === "GARAGED") {
      return NextResponse.json({ error: "That car is in the garage. Take it out first." }, { status: 400 });
    }
    if (m === "IN_TRANSIT") {
      return NextResponse.json({ error: "That car is still on a train. Wait for it to arrive." }, { status: 400 });
    }
    if (m === "IN_JOB") {
      return NextResponse.json({ error: "That car is lined up for an organised crime job. Leave the job first." }, { status: 400 });
    }
    if (m === "LOADED") {
      return NextResponse.json({ error: "That car has booze in its boot. Sell the crates first." }, { status: 400 });
    }
    if (m === "NO_CAR") {
      return NextResponse.json({ error: "You do not own that car." }, { status: 400 });
    }
    console.error("Scrap failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
