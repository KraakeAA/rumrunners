import { hasPerk } from "@/lib/crew-perks";
import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { rankFor } from "@/lib/titles";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { boostNow } from "@/lib/speakeasy";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { jailRemaining } from "@/lib/jail";
import { levelFromXp } from "@/lib/game";
import { notifyPromotion } from "@/lib/promotion";
import {
  BOOZES,
  boozeByKey,
  boozeCapacity,
  boozePrice,
  cargoFromOf,
  cargoOf,
  cargoTotal,
  sellableHere,
  soldIn,
  shelfAfterBuy,
  shelfNow,
  stockOf,
  activeSpike,
  type Cargo
} from "@/lib/booze";
import { carModel } from "@/lib/era";
import { equippedCar } from "@/lib/cars-server";
import { HAGGLE_MAX, haggleChance, haggledPrice, haggleLevelIn, haggleOf, haggleWaitLeft, withHaggle } from "@/lib/haggle";
import { chaosXp } from "@/lib/chaos";

// Booze rides in the boot of the car you have equipped, so how much you can carry is its boot size.
// No car, no smuggling. The shelves in each city still grow with rank.
export async function GET() {
  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const me = await prisma.player.findUnique({ where: { userId } });

  if (!me) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  const now = Date.now();
  const cargo = cargoOf(me.cargo);
  const from = cargoFromOf(me.cargoFrom);
  const capacity = boozeCapacity(me.rankLevel);
  const ride = await equippedCar(prisma, me.id, me.equippedCarId, me.currentCity);
  const rideModel = ride ? carModel(ride.model) : undefined;
  const stock = stockOf(me.boozeStock);
  const spike = activeSpike(now);
  // The booze is in the car's boot. With no usable car here you are carrying nothing.
  const carried = ride ? cargo : {};
  // This player's haggled deal in this city (0 = normal prices).
  const haggle = haggleOf(me.suppliesUsedAt);
  const level = haggleLevelIn(haggle, me.currentCity);

  const market = BOOZES.map((b) => {
    const price = haggledPrice(boozePrice(b, me.currentCity, me.rankLevel, now), level);
    const shelf = shelfNow(stock, me.currentCity, b.key, capacity, now);

    return {
      key: b.key,
      name: b.name,
      price,
      sold: soldIn(b.key, me.currentCity),
      held: carried[b.key] ?? 0,
      sellable: sellableHere(carried[b.key] ?? 0, from, b.key, me.currentCity),
      stock: shelf.have,
      nextInSec: Math.ceil(shelf.nextInMs / 1000)
    };
  });

  return NextResponse.json({
    city: me.currentCity,
    money: me.money,
    jailed: jailRemaining(me.jailUntil, new Date()) > 0,
    capacity: rideModel ? rideModel.boot : 0,
    carName: rideModel ? rideModel.name : null,
    used: cargoTotal(carried),
    market,
    haggle: {
      level, // -2 to +2: each step is 4% off or on every price here
      max: HAGGLE_MAX,
      waitLeft: haggleWaitLeft(haggle, now),
      chance: Math.round(haggleChance(me.rankLevel, haggle.tries) * 100)
    },
    // Only a spike in the city you are standing in is shown. The rotation itself stays secret.
    spike:
      spike && spike.city === me.currentCity
        ? { city: spike.city, key: spike.key, name: BOOZES.find((x) => x.key === spike.key)?.name ?? spike.key, endsAt: spike.endsAt }
        : null
  });
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const boozeKey = String(body.booze ?? "");
  const qty = Math.floor(Number(body.qty));

  // Haggling: try to talk every price in this city up or down. One try every 5 minutes.
  if (action === "haggle") {
    const way = String(body.way ?? "");
    if (way !== "up" && way !== "down") return NextResponse.json({ error: "Choose higher or lower." }, { status: 400 });
    try {
      const result = await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId } });
        if (!me) throw new Error("PLAYER_NOT_FOUND");
        if (jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");
        const now = Date.now();
        const h = haggleOf(me.suppliesUsedAt);
        const wait = haggleWaitLeft(h, now);
        if (wait > 0) throw new Error(`HAGGLE_WAIT:${wait}`);
        const level = haggleLevelIn(h, me.currentCity);
        if (way === "up" && level >= HAGGLE_MAX) throw new Error("HAGGLE_TOP");
        if (way === "down" && level <= -HAGGLE_MAX) throw new Error("HAGGLE_BOTTOM");

        const won = Math.random() < haggleChance(me.rankLevel, h.tries);
        const next = won ? level + (way === "up" ? 1 : -1) : level;
        await tx.player.update({
          where: { id: me.id },
          data: {
            suppliesUsedAt: withHaggle(me.suppliesUsedAt, { city: me.currentCity, level: next, at: now, tries: h.tries + 1 }) as unknown as Prisma.InputJsonValue
          }
        });
        const pct = Math.abs(next) * 4;
        const deal = next === 0 ? "Prices are back to normal." : `Booze prices here are now ${pct}% ${next > 0 ? "higher" : "lower"} for you.`;
        return {
          won,
          message: won
            ? `You successfully negotiated the booze price ${way === "up" ? "up" : "down"}. ${deal}`
            : `You failed to negotiate the booze price. The dealer wasn't having it. Try again in 5 minutes.`
        };
      });
      return NextResponse.json({ ok: true, won: result.won, message: result.message });
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      if (m.startsWith("HAGGLE_WAIT:")) {
        const secs = Number(m.split(":")[1]) || 0;
        return NextResponse.json(
          { error: `The dealer needs a breather. Try again in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}.` },
          { status: 400 }
        );
      }
      const map: Record<string, [string, number]> = {
        PLAYER_NOT_FOUND: ["Player not found.", 404],
        JAILED: ["There is no bootlegging from a prison cell.", 403],
        HAGGLE_TOP: ["You can't push the price any higher. Sell now, or buy to start again.", 400],
        HAGGLE_BOTTOM: ["You can't get the price any lower. Buy now while it lasts.", 400]
      };
      if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
      console.error("Haggle failed:", error);
      return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
    }
  }

  // Sell all: every crate that can be sold in this city, in one go (crates bought here stay in the boot).
  if (action === "sellall") {
    try {
      const result = await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId } });
        if (!me) throw new Error("PLAYER_NOT_FOUND");
        if (jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");
        const sellRide = await equippedCar(tx, me.id, me.equippedCarId, me.currentCity);
        if (!sellRide) throw new Error("NO_CAR");

        const cargo: Cargo = cargoOf(me.cargo);
        const from = cargoFromOf(me.cargoFrom);
        const haggle = haggleOf(me.suppliesUsedAt);
        const level = haggleLevelIn(haggle, me.currentCity);
        const boost = 1 + boostNow(me.suppliesUsedAt, "trade") + ((await hasPerk(tx, me.crewId, "crates", Date.now())) ? 0.05 : 0); // Smugglers' rates crew perk

        let crates = 0;
        let earned = 0;
        for (const b of BOOZES) {
          if (!soldIn(b.key, me.currentCity)) continue;
          const held = cargo[b.key] ?? 0;
          const qtyHere = sellableHere(held, from, b.key, me.currentCity);
          if (qtyHere < 1) continue;
          const price = haggledPrice(boozePrice(b, me.currentCity, me.rankLevel), level);
          earned += Math.round(price * qtyHere * boost);
          crates += qtyHere;
          if (held === qtyHere) delete cargo[b.key];
          else cargo[b.key] = held - qtyHere;
          // Crates leave from the ones bought elsewhere; the ones bought here are untouched.
          const origin = from[b.key] ?? {};
          let left = qtyHere;
          for (const city of Object.keys(origin)) {
            if (city === me.currentCity) continue;
            const take = Math.min(origin[city], left);
            origin[city] -= take;
            left -= take;
            if (origin[city] <= 0) delete origin[city];
            if (left === 0) break;
          }
          if (Object.keys(origin).length === 0) delete from[b.key];
        }
        if (crates < 1) throw new Error("NOTHING_TO_SELL");

        const xp = await chaosXp(Math.min(25, Math.max(1, Math.ceil(crates / 10))));
        const newXp = me.experience + xp;
        const newLevel = Math.max(me.rankLevel, levelFromXp(newXp));
        const sellReset = haggle.level !== 0 ? { suppliesUsedAt: withHaggle(me.suppliesUsedAt, { ...haggle, city: null, level: 0 }) as unknown as Prisma.InputJsonValue } : {};
        await tx.player.update({
          where: { id: me.id },
          data: {
            ...sellReset,
            cargo,
            cargoFrom: from,
            money: { increment: earned },
            boozeSold: { increment: crates },
            boozeEarned: { increment: earned },
            experience: newXp,
            rankLevel: newLevel,
            rank: await rankFor(tx, me.id, newLevel)
          }
        });
        await notifyPromotion(tx, me.id, me.rankLevel, newLevel);
        return `Sold ${crates} crate${crates === 1 ? "" : "s"} for £${earned.toLocaleString("en-GB")}.`;
              });
      return NextResponse.json({ ok: true, message: result });
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      const map: Record<string, [string, number]> = {
        PLAYER_NOT_FOUND: ["Player not found.", 404],
        JAILED: ["There is no bootlegging from a prison cell.", 403],
        NO_CAR: ["You need your car here to sell booze from the boot.", 400],
        NOTHING_TO_SELL: ["You have nothing you can sell in this city. Crates can't be sold where you bought them.", 400]
      };
      if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
      console.error("Sell all failed:", error);
      return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
    }
  }

  if (action !== "buy" && action !== "sell" && action !== "drop") {
    return NextResponse.json({ error: "Choose buy, sell or drop." }, { status: 400 });
  }
  const booze = boozeByKey(boozeKey);
  if (!booze) {
    return NextResponse.json({ error: "Unknown booze." }, { status: 400 });
  }
  if (!Number.isFinite(qty) || qty < 1 || qty > 1000) {
    return NextResponse.json({ error: "Enter a number of crates." }, { status: 400 });
  }

  try {
    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Error("PLAYER_NOT_FOUND");
      if (jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");

      const cargo: Cargo = cargoOf(me.cargo);
      const from = cargoFromOf(me.cargoFrom);
      // Any deal haggled in this city applies to buying and selling here.
      const haggle = haggleOf(me.suppliesUsedAt);
      const price = haggledPrice(boozePrice(booze, me.currentCity, me.rankLevel), haggleLevelIn(haggle, me.currentCity));
      const capacity = boozeCapacity(me.rankLevel);

      // Dropping works anywhere, even for booze this city doesn't deal in.
      if (action !== "drop" && !soldIn(booze.key, me.currentCity)) throw new Error("NOT_SOLD");

      if (action === "drop") {
        // Tip crates out of the boot. They are gone for good: no money, no refund.
        const dropRide = await equippedCar(tx, me.id, me.equippedCarId, me.currentCity);
        if (!dropRide) throw new Error("NO_CAR");
        const have = cargo[booze.key] ?? 0;
        if (have < qty) throw new Error("NOT_ENOUGH");
        if (have === qty) delete cargo[booze.key];
        else cargo[booze.key] = have - qty;

        // Drop the crates bought here first (they can't be sold here anyway), then the rest.
        const origin = from[booze.key] ?? {};
        let left = qty;
        const cities = Object.keys(origin).sort((a, b) => (a === me.currentCity ? -1 : b === me.currentCity ? 1 : 0));
        for (const city of cities) {
          const take = Math.min(origin[city], left);
          origin[city] -= take;
          left -= take;
          if (origin[city] <= 0) delete origin[city];
          if (left === 0) break;
        }
        if (Object.keys(origin).length === 0) delete from[booze.key];

        await tx.player.update({ where: { id: me.id }, data: { cargo, cargoFrom: from } });
        return `You dumped ${qty} crate${qty === 1 ? "" : "s"} of ${booze.name}. They are gone for good.`;
      }

      if (action === "buy") {
        const ride = await equippedCar(tx, me.id, me.equippedCarId, me.currentCity);
        const boot = ride ? carModel(ride.model)?.boot ?? 0 : 0;
        if (!ride) throw new Error("NO_CAR");
        if (cargoTotal(cargo) + qty > boot) throw new Error(`TOO_MUCH:${boot}`);

        // Your own shelf: you can only buy what is on it.
        const stock = stockOf(me.boozeStock);
        const onShelf = shelfNow(stock, me.currentCity, booze.key, capacity).have;
        if (qty > onShelf) throw new Error(`SOLD_OUT:${onShelf}`);

        const cost = price * qty;
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: cost } },
          data: { money: { decrement: cost }, boozeBought: { increment: qty }, boozeSpent: { increment: cost } }
        });
        if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

        cargo[booze.key] = (cargo[booze.key] ?? 0) + qty;
        const origin = (from[booze.key] ??= {});
        origin[me.currentCity] = (origin[me.currentCity] ?? 0) + qty;
        (stock[me.currentCity] ??= {})[booze.key] = shelfAfterBuy(stock, me.currentCity, booze.key, capacity, qty);
        // Buying ends any haggled deal: prices go back to normal (the 5 minute wait and the practice are kept). So does selling.
        const haggleReset = haggle.level !== 0 ? { suppliesUsedAt: withHaggle(me.suppliesUsedAt, { ...haggle, city: null, level: 0 }) as unknown as Prisma.InputJsonValue } : {};
        await tx.player.update({ where: { id: me.id }, data: { cargo, cargoFrom: from, boozeStock: stock, ...haggleReset } });

        return `Bought ${qty} crate${qty === 1 ? "" : "s"} of ${booze.name} for £${cost.toLocaleString("en-GB")}.`;
      }

      // The booze is in the boot, so you need your car here to sell it.
      const sellRide = await equippedCar(tx, me.id, me.equippedCarId, me.currentCity);
      if (!sellRide) throw new Error("NO_CAR");
      const held = cargo[booze.key] ?? 0;
      if (held < qty) throw new Error("NOT_ENOUGH");
      if (sellableHere(held, from, booze.key, me.currentCity) < qty) throw new Error("BOUGHT_HERE");

      // Merchant's Port from the Speakeasy: sales pay 10% more while it lasts.
      const earned = Math.round(price * qty * (1 + boostNow(me.suppliesUsedAt, "trade") + ((await hasPerk(tx, me.crewId, "crates", Date.now())) ? 0.05 : 0)));
      if (held === qty) delete cargo[booze.key];
      else cargo[booze.key] = held - qty;

      // Crates leave from the ones bought elsewhere; the ones bought here are untouched.
      const origin = from[booze.key] ?? {};
      let left = qty;
      for (const city of Object.keys(origin)) {
        if (city === me.currentCity) continue;
        const take = Math.min(origin[city], left);
        origin[city] -= take;
        left -= take;
        if (origin[city] <= 0) delete origin[city];
        if (left === 0) break;
      }
      if (Object.keys(origin).length === 0) delete from[booze.key];

      // A little experience for every sale: about 1 XP per 10 crates, at most 25.
      const xp = await chaosXp(Math.min(25, Math.max(1, Math.ceil(qty / 10))));
      const newXp = me.experience + xp;
      const newLevel = Math.max(me.rankLevel, levelFromXp(newXp));

      // Selling ends any haggled deal too: prices go back to normal.
      const sellReset = haggle.level !== 0 ? { suppliesUsedAt: withHaggle(me.suppliesUsedAt, { ...haggle, city: null, level: 0 }) as unknown as Prisma.InputJsonValue } : {};
      await tx.player.update({
        where: { id: me.id },
        data: {
          ...sellReset,
          cargo,
          cargoFrom: from,
          money: { increment: earned },
          boozeSold: { increment: qty },
          boozeEarned: { increment: earned },
          experience: newXp,
          rankLevel: newLevel,
          rank: await rankFor(tx, me.id, newLevel)
        }
      });
      await notifyPromotion(tx, me.id, me.rankLevel, newLevel);

      return `Sold ${qty} crate${qty === 1 ? "" : "s"} of ${booze.name} for £${earned.toLocaleString("en-GB")}.`;
    });

    return NextResponse.json({ ok: true, message });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    const map: Record<string, [string, number]> = {
      PLAYER_NOT_FOUND: ["Player not found.", 404],
      JAILED: ["There is no bootlegging from a prison cell.", 403],
      NO_CAR: ["You need a car to smuggle booze. Equip one on the Cars page (it has to be in this city).", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash.", 400],
      NOT_SOLD: ["That booze is not sold in this city.", 400],
      NOT_ENOUGH: ["You don't have that many crates of that.", 400],
      BOUGHT_HERE: ["You can't sell crates in the city where you bought them. Take them to another city.", 400]
    };
    if (m.startsWith("TOO_MUCH:")) {
      const boot = Number(m.split(":")[1]) || 0;
      return NextResponse.json({ error: `Your car's boot only holds ${boot} crates.` }, { status: 400 });
    }
    if (m.startsWith("SOLD_OUT:")) {
      const left = Number(m.split(":")[1]) || 0;
      return NextResponse.json(
        { error: left > 0 ? `There are only ${left} crates on your shelf here. It refills slowly.` : "Your shelf is empty here. It refills slowly." },
        { status: 400 }
      );
    }
    if (map[m]) {
      return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    }
    console.error("Bootlegging failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
