import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { boostNow } from "@/lib/speakeasy";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { jailRemaining } from "@/lib/jail";
import { levelFromXp } from "@/lib/game";
import { rankForLevel } from "@/lib/ranks";
import { notifyPromotion } from "@/lib/promotion";
import { shelfAfterBuy, shelfNow } from "@/lib/booze";
import { levelOf } from "@/lib/training";
import { HAGGLE_MAX, HAGGLE_SMOKES_KEY, haggleChance, haggledPrice, haggleLevelIn, haggleOf, haggleWaitLeft, withHaggle } from "@/lib/haggle";
import {
  SMOKES,
  smokeByKey,
  smokeCargoOf,
  smokeFromOf,
  smokePrice,
  smokeSoldIn,
  smokeStockOf,
  smokeTotal,
  smokesCapacity,
  smokesCarry,
  activeSmokeSpike,
  type SmokeCargo
} from "@/lib/smokes";
import { chaosXp } from "@/lib/chaos";

// Cigarettes and cigars are carried on the person, so they only go by train.
// What you can carry comes from Gymnasium Strength. The size of each shelf grows with rank.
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
  const cargo = smokeCargoOf(me.smokes);
  const from = smokeFromOf(me.smokesFrom);
  const capacity = smokesCapacity(me.rankLevel);
  const carry = smokesCarry(levelOf(me.strengthPts));
  const stock = smokeStockOf(me.smokesStock);
  const spike = activeSmokeSpike(now);
  // This player's haggled deal on smokes in this city (0 = normal prices).
  const haggle = haggleOf(me.suppliesUsedAt, HAGGLE_SMOKES_KEY);
  const level = haggleLevelIn(haggle, me.currentCity);

  const market = SMOKES.map((b) => {
    const shelf = shelfNow(stock, me.currentCity, b.key, capacity, now);
    const held = cargo[b.key] ?? 0;

    return {
      key: b.key,
      name: b.name,
      kind: b.kind,
      price: haggledPrice(smokePrice(b, me.currentCity, now), level),
      sold: smokeSoldIn(b.key, me.currentCity),
      held,
      sellable: Math.max(0, held - (from[b.key]?.[me.currentCity] ?? 0)),
      stock: shelf.have,
      nextInSec: Math.ceil(shelf.nextInMs / 1000)
    };
  });

  return NextResponse.json({
    city: me.currentCity,
    money: me.money,
    jailed: jailRemaining(me.jailUntil, new Date()) > 0,
    capacity: carry,
    used: smokeTotal(cargo),
    market,
    haggle: {
      level, // -2 to +2: each step is 4% off or on every price here
      max: HAGGLE_MAX,
      waitLeft: haggleWaitLeft(haggle, now),
      chance: Math.round(haggleChance(me.rankLevel, haggle.tries) * 100)
    },
    spike:
      spike && spike.city === me.currentCity
        ? { city: spike.city, key: spike.key, name: smokeByKey(spike.key)?.name ?? spike.key, endsAt: spike.endsAt }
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
  const smokeKey = String(body.smoke ?? "");
  const qty = Math.floor(Number(body.qty));

  // Haggling: try to talk every smokes price in this city up or down. One try every 5 minutes.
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
        const h = haggleOf(me.suppliesUsedAt, HAGGLE_SMOKES_KEY);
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
            suppliesUsedAt: withHaggle(
              me.suppliesUsedAt,
              { city: me.currentCity, level: next, at: now, tries: h.tries + 1 },
              HAGGLE_SMOKES_KEY
            ) as unknown as Prisma.InputJsonValue
          }
        });
        const pct = Math.abs(next) * 4;
        const deal = next === 0 ? "Prices are back to normal." : `Smokes prices here are now ${pct}% ${next > 0 ? "higher" : "lower"} for you.`;
        return {
          won,
          message: won
            ? `You successfully negotiated the price ${way === "up" ? "up" : "down"}. ${deal}`
            : `You failed to negotiate the price. The fence wasn't having it. Try again in 5 minutes.`
        };
      });
      return NextResponse.json({ ok: true, won: result.won, message: result.message });
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      if (m.startsWith("HAGGLE_WAIT:")) {
        const secs = Number(m.split(":")[1]) || 0;
        return NextResponse.json(
          { error: `The fence needs a breather. Try again in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}.` },
          { status: 400 }
        );
      }
      const map: Record<string, [string, number]> = {
        PLAYER_NOT_FOUND: ["Player not found.", 404],
        JAILED: ["There is no smuggling from a prison cell.", 403],
        HAGGLE_TOP: ["You can't push the price any higher. Sell now, or buy to start again.", 400],
        HAGGLE_BOTTOM: ["You can't get the price any lower. Buy now while it lasts.", 400]
      };
      if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
      console.error("Smokes haggle failed:", error);
      return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
    }
  }

  // Sell all: every case that can be sold in this city, in one go (cases bought here stay on you).
  if (action === "sellall") {
    try {
      const result = await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId } });
        if (!me) throw new Error("PLAYER_NOT_FOUND");
        if (jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");

        const cargo: SmokeCargo = smokeCargoOf(me.smokes);
        const from = smokeFromOf(me.smokesFrom);
        const haggle = haggleOf(me.suppliesUsedAt, HAGGLE_SMOKES_KEY);
        const level = haggleLevelIn(haggle, me.currentCity);
        const boost = 1 + boostNow(me.suppliesUsedAt, "trade");

        let cases = 0;
        let earned = 0;
        for (const b of SMOKES) {
          if (!smokeSoldIn(b.key, me.currentCity)) continue;
          const held = cargo[b.key] ?? 0;
          const qtyHere = Math.max(0, held - (from[b.key]?.[me.currentCity] ?? 0));
          if (qtyHere < 1) continue;
          const price = haggledPrice(smokePrice(b, me.currentCity), level);
          earned += Math.round(price * qtyHere * boost);
          cases += qtyHere;
          if (held === qtyHere) delete cargo[b.key];
          else cargo[b.key] = held - qtyHere;
          // Cases leave from the ones bought elsewhere; the ones bought here are untouched.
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
        if (cases < 1) throw new Error("NOTHING_TO_SELL");

        const xp = await chaosXp(Math.min(25, Math.max(1, Math.ceil(cases / 10))));
        const newXp = me.experience + xp;
        const newLevel = Math.max(me.rankLevel, levelFromXp(newXp));
        const sellReset =
          haggle.level !== 0
            ? { suppliesUsedAt: withHaggle(me.suppliesUsedAt, { ...haggle, city: null, level: 0 }, HAGGLE_SMOKES_KEY) as unknown as Prisma.InputJsonValue }
            : {};
        await tx.player.update({
          where: { id: me.id },
          data: {
            ...sellReset,
            smokes: cargo,
            smokesFrom: from,
            money: { increment: earned },
            experience: newXp,
            rankLevel: newLevel,
            rank: rankForLevel(newLevel)
          }
        });
        await notifyPromotion(tx, me.id, me.rankLevel, newLevel);
        return `Sold ${cases} case${cases === 1 ? "" : "s"} for £${earned.toLocaleString("en-GB")}.`;
      });
      return NextResponse.json({ ok: true, message: result });
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      const map: Record<string, [string, number]> = {
        PLAYER_NOT_FOUND: ["Player not found.", 404],
        JAILED: ["There is no smuggling from a prison cell.", 403],
        NOTHING_TO_SELL: ["You have nothing you can sell in this city. Cases can't be sold where you bought them.", 400]
      };
      if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
      console.error("Smokes sell all failed:", error);
      return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
    }
  }

  if (action !== "buy" && action !== "sell" && action !== "drop") {
    return NextResponse.json({ error: "Choose buy, sell or drop." }, { status: 400 });
  }
  const smoke = smokeByKey(smokeKey);
  if (!smoke) {
    return NextResponse.json({ error: "Unknown smoke." }, { status: 400 });
  }
    if (!Number.isFinite(qty) || qty < 1 || qty > 1000) {
    return NextResponse.json({ error: "Enter a number of cases." }, { status: 400 });
  }

  try {
    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Error("PLAYER_NOT_FOUND");
      if (jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");

      const cargo: SmokeCargo = smokeCargoOf(me.smokes);
      const from = smokeFromOf(me.smokesFrom);
      // Any deal haggled in this city applies to buying and selling here.
      const haggle = haggleOf(me.suppliesUsedAt, HAGGLE_SMOKES_KEY);
      const price = haggledPrice(smokePrice(smoke, me.currentCity), haggleLevelIn(haggle, me.currentCity));
      const capacity = smokesCapacity(me.rankLevel);
      const carry = smokesCarry(levelOf(me.strengthPts));

      if (action === "drop") {
        // Throw cases away. They are gone for good: no money, no refund. Works in any city.
        const have = cargo[smoke.key] ?? 0;
        if (have < qty) throw new Error("NOT_ENOUGH");
        if (have === qty) delete cargo[smoke.key];
        else cargo[smoke.key] = have - qty;

        // Drop the cases bought here first (they can't be sold here anyway), then the rest.
        const origin = from[smoke.key] ?? {};
        let left = qty;
        const cities = Object.keys(origin).sort((a, b) => (a === me.currentCity ? -1 : b === me.currentCity ? 1 : 0));
        for (const city of cities) {
          const take = Math.min(origin[city], left);
          origin[city] -= take;
          left -= take;
          if (origin[city] <= 0) delete origin[city];
          if (left === 0) break;
        }
        if (Object.keys(origin).length === 0) delete from[smoke.key];

        await tx.player.update({ where: { id: me.id }, data: { smokes: cargo, smokesFrom: from } });
        return `You dumped ${qty} case${qty === 1 ? "" : "s"} of ${smoke.name}. They are gone for good.`;
      }

      if (!smokeSoldIn(smoke.key, me.currentCity)) throw new Error("NOT_SOLD");

      if (action === "buy") {
        if (smokeTotal(cargo) + qty > carry) throw new Error("TOO_MUCH");

        // Your own shelf: you can only buy what is on it.
        const stock = smokeStockOf(me.smokesStock);
        const onShelf = shelfNow(stock, me.currentCity, smoke.key, capacity).have;
        if (qty > onShelf) throw new Error(`SOLD_OUT:${onShelf}`);

        const cost = price * qty;
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: cost } },
          data: { money: { decrement: cost } }
        });
        if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

        cargo[smoke.key] = (cargo[smoke.key] ?? 0) + qty;
        const origin = (from[smoke.key] ??= {});
        origin[me.currentCity] = (origin[me.currentCity] ?? 0) + qty;
        (stock[me.currentCity] ??= {})[smoke.key] = shelfAfterBuy(stock, me.currentCity, smoke.key, capacity, qty);
        // Buying ends any haggled deal: prices go back to normal (the 5 minute wait and the practice are kept). So does selling.
        const haggleReset =
          haggle.level !== 0
            ? { suppliesUsedAt: withHaggle(me.suppliesUsedAt, { ...haggle, city: null, level: 0 }, HAGGLE_SMOKES_KEY) as unknown as Prisma.InputJsonValue }
            : {};
        await tx.player.update({ where: { id: me.id }, data: { smokes: cargo, smokesFrom: from, smokesStock: stock, ...haggleReset } });

        return `Bought ${qty} case${qty === 1 ? "" : "s"} of ${smoke.name} for £${cost.toLocaleString("en-GB")}.`;
      }

      const held = cargo[smoke.key] ?? 0;
      if (held < qty) throw new Error("NOT_ENOUGH");
      const sellable = Math.max(0, held - (from[smoke.key]?.[me.currentCity] ?? 0));
      if (sellable < qty) throw new Error("BOUGHT_HERE");

      // Merchant's Port from the Speakeasy: sales pay 10% more while it lasts.
      const earned = Math.round(price * qty * (1 + boostNow(me.suppliesUsedAt, "trade")));
      if (held === qty) delete cargo[smoke.key];
      else cargo[smoke.key] = held - qty;

      // Cases leave from the ones bought elsewhere; the ones bought here are untouched.
      const origin = from[smoke.key] ?? {};
      let left = qty;
      for (const city of Object.keys(origin)) {
        if (city === me.currentCity) continue;
        const take = Math.min(origin[city], left);
        origin[city] -= take;
        left -= take;
        if (origin[city] <= 0) delete origin[city];
        if (left === 0) break;
      }
      if (Object.keys(origin).length === 0) delete from[smoke.key];

      // A little experience for every sale: about 1 XP per 10 cases, at most 25.
      const xp = await chaosXp(Math.min(25, Math.max(1, Math.ceil(qty / 10))));
      const newXp = me.experience + xp;
      const newLevel = Math.max(me.rankLevel, levelFromXp(newXp));

      // Selling ends any haggled deal too: prices go back to normal.
      const sellReset =
        haggle.level !== 0
          ? { suppliesUsedAt: withHaggle(me.suppliesUsedAt, { ...haggle, city: null, level: 0 }, HAGGLE_SMOKES_KEY) as unknown as Prisma.InputJsonValue }
          : {};
      await tx.player.update({
        where: { id: me.id },
        data: {
          ...sellReset,
          smokes: cargo,
          smokesFrom: from,
          money: { increment: earned },
          experience: newXp,
          rankLevel: newLevel,
          rank: rankForLevel(newLevel)
        }
      });
      await notifyPromotion(tx, me.id, me.rankLevel, newLevel);

      return `Sold ${qty} case${qty === 1 ? "" : "s"} of ${smoke.name} for £${earned.toLocaleString("en-GB")}.`;
    });

    return NextResponse.json({ ok: true, message });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    const map: Record<string, [string, number]> = {
      PLAYER_NOT_FOUND: ["Player not found.", 404],
      JAILED: ["There is no smuggling from a prison cell.", 403],
      TOO_MUCH: ["You can't carry that many cases. Train Strength in the Gymnasium to carry more.", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash.", 400],
      NOT_SOLD: ["That is not sold in this city.", 400],
      NOT_ENOUGH: ["You don't have that many cases of that.", 400],
      BOUGHT_HERE: ["You can't sell cases in the city where you bought them. Take them to another city.", 400]
    };
    if (m.startsWith("SOLD_OUT:")) {
      const left = Number(m.split(":")[1]) || 0;
      return NextResponse.json(
        { error: left > 0 ? `There are only ${left} cases on your shelf here. It refills slowly.` : "Your shelf is empty here. It refills slowly." },
        { status: 400 }
      );
    }
    if (map[m]) {
      return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    }
    console.error("Smuggling trade failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
