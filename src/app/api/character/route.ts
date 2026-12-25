import { levelOf } from "@/lib/training";
import { isAdminUser, strengthFor } from "@/lib/admin-bypass";
import { TESTER_GEAR } from "@/lib/testing";
import { chaosOn } from "@/lib/chaos";
import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { wealthStatus } from "@/lib/wealth";
import { carModel, makePlate } from "@/lib/era";
import { equippedCar } from "@/lib/cars-server";
import { cargoOf, cargoTotal } from "@/lib/booze";
import { lockPlayer } from "@/lib/lock";
import { CRIMES, crimeCooldownSeconds, energyAfterRegen, maxEnergyFor } from "@/lib/game";
import { factorAt, halfWindow } from "@/lib/brothel-server";
import { SUPPLIES, effectText, isSupplyType, rollLoot, supplyImage, supplyOf, supplyType, supplyWaitLeft } from "@/lib/supplies";
import { isShielded, regenHealth } from "@/lib/whack";
import { jailRemaining } from "@/lib/jail";
import { STATION_JAIL_REASON } from "@/lib/borderheat";
import {
  SLOTS,
  cleanEquipped,
  equipmentStats,
  canWield,
  findByType,
  slotOf,
  type Equipped
} from "@/lib/store";

async function view(playerId: string) {
  const player = await prisma.player.findUnique({ where: { id: playerId } });
  const owned = await prisma.inventoryItem.findMany({ where: { playerId } });
  if (!player) return null;

  const rideCar = await equippedCar(prisma, player.id, player.equippedCarId);
  const rideModel = rideCar ? carModel(rideCar.model) : undefined;
  const ownedKeys = new Set(owned.filter((o) => o.quantity > 0).map((o) => o.itemType));
  const adminView = (await isAdminUser(player.userId)) || (await chaosOn());
  const strength = strengthFor(adminView, player.strengthPts);
  let equipped: Equipped = cleanEquipped(player.equipped);

  // Players who bought kit before slots existed: put their best item in each empty slot, once.
  if (player.equipped === null) {
    const best: Equipped = {};
    for (const typeKey of ownedKeys) {
      const slot = slotOf(typeKey);
      const item = findByType(typeKey);
      if (!slot || !item || !canWield(item, strength)) continue;
      const current = best[slot] ? findByType(best[slot]!) : undefined;
      if (!current || item.value > current.value) best[slot] = typeKey;
    }
    equipped = best;
    await prisma.player.update({
      where: { id: playerId },
      data: { equipped: JSON.parse(JSON.stringify(equipped)), protection: equipmentStats(best, strength).protection }
    });
  }

  const stats = equipmentStats(equipped, strength);
  const crimes = await prisma.crimeLog.count({ where: { playerId } });
  const account = await prisma.user.findUnique({ where: { id: player.userId }, select: { createdAt: true } });
  const retireLeft = account ? 86_400_000 - (Date.now() - account.createdAt.getTime()) : 0;

  const kit = [...ownedKeys]
    .map((typeKey) => {
      const item = findByType(typeKey);
      const slot = slotOf(typeKey);
      if (!item || !slot) return null;
      return {
        type: typeKey,
        slot,
        name: item.name,
        note: item.note,
        kind: item.kind,
        value: item.value,
        detail: item.detail ?? null,
        strength: item.strength ?? 0,
        canWield: canWield(item, strength),
        condition: item.kind === "protection" ? owned.find((o) => o.itemType === typeKey)?.condition ?? 100 : null,
        equipped: equipped[slot] === typeKey
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // Items found on crimes, with how many uses are left and the wait before the next use.
  const supplies = SUPPLIES.map((s) => ({
    type: supplyType(s.key),
    key: s.key,
    name: s.name,
    note: s.note,
    effect: effectText(s),
    button: s.button,
    image: supplyImage(s),
    uses: s.uses,
    quantity: owned.find((o) => o.itemType === supplyType(s.key))?.quantity ?? 0,
    waitLeft: supplyWaitLeft(player.suppliesUsedAt, s),
    waitTotal: Math.round(s.waitMs / 1000), // the full wait after a use, so the panel can draw how far through it is
    wait: s.wait // items that share a wait share this name, so the panel can show one chip for both cigarettes
  })).filter((s) => s.quantity > 0);

  return {
    name: player.username,
    gender: player.gender,
    rank: player.rank,
    health: player.health,
    money: player.money,
    gold: player.gold,
    bullets: player.bullets,
    retireInHours: retireLeft > 0 ? Math.ceil(retireLeft / 3_600_000) : 0,
    wealth: wealthStatus(player.money, player.bank),
    // New-player protection: seconds left on the seven-day shield, or null once it has ended or been lost.
    shield: isShielded(player)
      ? { left: Math.max(0, Math.round((player.shieldUntil!.getTime() - Date.now()) / 1000)), total: 7 * 24 * 60 * 60 }
      : null,
    ride: rideCar && rideModel ? { name: rideModel.name, plate: rideCar.plate, city: rideCar.city, boot: rideModel.boot, loaded: cargoTotal(cargoOf(player.cargo)) } : null,
    life: {
      crimes,
      thefts: player.theftWins,
      theftFails: player.theftFails,
      kills: player.kills,
      busts: player.bustWins,
      ocsDone: player.ocsDone,
      cratesSold: player.boozeSold,
      days: Math.max(1, Math.floor((Date.now() - player.bornAt.getTime()) / 86_400_000) + 1)
    },
    strengthLevel: levelOf(player.strengthPts),
    staminaLevel: levelOf(player.staminaPts),
    agilityLevel: levelOf(player.agilityPts),
    firepower: stats.firepower,
    protection: stats.protection,
    protectionHealth: equipped.protection ? owned.find((o) => o.itemType === equipped.protection)?.condition ?? 100 : 100,
    slots: SLOTS.map((s) => {
      const typeKey = equipped[s.key];
      const item = typeKey ? findByType(typeKey) : undefined;
      return {
        key: s.key,
        label: s.label,
        side: s.side,
        item: item && typeKey ? { type: typeKey, name: item.name, kind: item.kind, value: item.value } : null
      };
    }),
    kit,
    supplies
  };
}

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    return NextResponse.json(await view(me.id));
  } catch (error) {
    console.error("Character load failed:", error);
    return NextResponse.json({ error: "Your character could not be loaded." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const typeKey = String(body.type ?? "");

    const me = await prisma.player.findUnique({ where: { userId } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    // Using an item found on a crime. Each kind does its own thing; see src/lib/supplies.ts.
    if (action === "use") {
      const supply = isSupplyType(typeKey) ? supplyOf(typeKey) : undefined;
      if (!supply) return NextResponse.json({ error: "That can't be used." }, { status: 400 });
      const result = await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const p = await tx.player.findUnique({ where: { id: me.id } });
        if (!p) throw new Error("NOT_FOUND");
        const now = new Date();
        const wait = supplyWaitLeft(p.suppliesUsedAt, supply, now.getTime());
        if (wait > 0) throw new Error(`WAIT:${wait}`);

        const data: Prisma.PlayerUpdateInput = {};
        let text = "";
        let energyNow: number | null = null;
        let loot: { kind: string; label: string; image: string | null }[] | null = null;
        const e = supply.effect;
        if (e.kind === "energy") {
          const max = maxEnergyFor(p.rankLevel);
          const regen = energyAfterRegen(p.energy, max, p.lastEnergyAt, now, levelOf(p.staminaPts));
          if (regen.energy >= max) throw new Error("ENERGY_FULL");
          const energy = Math.min(max, regen.energy + e.amount);
          data.energy = energy;
                    data.maxEnergy = max;
          // A full tank has no running clock; otherwise the clock keeps running from where it was.
          data.lastEnergyAt = energy >= max ? now : regen.lastEnergyAt;
          energyNow = energy;
          text = `+${(energy - regen.energy).toLocaleString("en-GB")} energy.`;
        } else if (e.kind === "health") {
          const h = regenHealth(p.health, p.healthAt, now.getTime());
          if (h.health >= 100) throw new Error("HEALTH_FULL");
          const health = Math.min(100, h.health + e.amount);
          data.health = health;
          data.healthAt = health >= 100 ? null : h.healthAt ?? now;
          text = `+${health - h.health} health.`;
        } else if (e.kind === "jail") {
          // For the next 10 minutes any sentence is halved (see sendToJail in src/lib/jail.ts).
          // If they're already inside an ordinary cell, the time left is halved straight away too.
          text = `For the next ${e.minutes} minutes any jail time you get is cut in half.`;
          const left = jailRemaining(p.jailUntil, now);
                    if (left > 0 && p.jailReason !== STATION_JAIL_REASON) {
            const keep = Math.max(1, Math.ceil(left * (1 - e.share)));
            data.jailUntil = new Date(now.getTime() + keep * 1000);
            text += ` Your time inside drops to ${keep >= 60 ? `${Math.ceil(keep / 60)} minutes` : `${keep} seconds`}.`;
          }
        } else if (e.kind === "travel") {
          const waiting =
            (!!p.travelArrivesAt && p.travelArrivesAt.getTime() > now.getTime()) ||
            (!!p.driveArrivesAt && p.driveArrivesAt.getTime() > now.getTime());
          if (!waiting) throw new Error("NO_TRAVEL_WAIT");
          data.travelArrivesAt = null;
          data.driveArrivesAt = null;
          text = "Your travel wait is cleared. You can travel straight away.";
        } else if (e.kind === "crimes") {
          // A pint of beer: every crime wait that is running finishes now. Major crimes are not touched.
          // Drinking it stamps the "beer" time below, and any crime done before that time has no wait left.
          const last = await tx.crimeLog.groupBy({
            by: ["crimeType"],
            where: { playerId: p.id, crimeType: { in: CRIMES.map((c) => c.name) } },
            _max: { createdAt: true }
          });
          const win = await halfWindow(tx, p.id);
          const running = last.some((l) => {
            const c = CRIMES.find((x) => x.name === l.crimeType);
            const at = l._max.createdAt;
            if (!c || !at) return false;
            return now.getTime() - at.getTime() < crimeCooldownSeconds(c.energyCost) * 1000 * factorAt(win, at.getTime());
          });
          if (!running) throw new Error("NO_CRIME_WAIT");
          text = "Down in one. Every crime wait is cleared, so you can go again straight away.";
        } else if (e.kind === "gift") {
          // The birthday present: a set amount of cash, bullets and gold (and maybe a car), shown with its own unwrapping.
          if (e.cash > 0) data.money = { increment: e.cash };
          if (e.bullets > 0) data.bullets = { increment: e.bullets };
          if (e.gold > 0) data.gold = { increment: e.gold };
          loot = [
            { kind: "cash", label: `£${e.cash.toLocaleString("en-GB")}`, image: null },
            { kind: "bullets", label: `${e.bullets.toLocaleString("en-GB")} bullets`, image: null },
            { kind: "gold", label: `${e.gold} gold`, image: null }
          ];
          // The present's car: clean, green, with a false plate, parked where they are. Starred so it can't be sold or melted.
          const giftCar = e.car ? carModel(e.car) : undefined;
          if (giftCar) {
            await tx.car.create({
              data: {
                ownerId: p.id,
                model: giftCar.key,
                originCity: p.currentCity,
                city: p.currentCity,
                heat: 0,
                plate: makePlate(p.currentCity),
                damage: 0,
                heatAt: now,
                sweptAt: now,
                plateChanged: true,
                hasShipped: true,
                favourite: true
              }
            });
            loot.push({ kind: "car", label: giftCar.name, image: `/images/cars/${giftCar.key}.webp` });
          }
          text = `Happy birthday from Lawyer! Inside: ${loot.map((x) => x.label).join(", ")}.${giftCar ? ` The ${giftCar.name} is in your Cars: drive it on one organised crime that can't fail.` : ""}`;
        } else {
          // A loot box: 2 or 3 prizes, each cash, bullets, gold or an item. Items go straight into Items.
          const prizes = rollLoot(p.rankLevel);
          let cash = 0;
          let bullets = 0;
          let goldWon = 0;
          for (const prize of prizes) {
            if (prize.kind === "cash") cash += prize.amount;
            else if (prize.kind === "bullets") bullets += prize.amount;
            else if (prize.kind === "gold") goldWon += prize.amount;
            else {
              const it = supplyOf(prize.key);
              if (!it) continue;
              await tx.inventoryItem.upsert({
                where: { playerId_itemType: { playerId: p.id, itemType: supplyType(it.key) } },
                create: { playerId: p.id, itemType: supplyType(it.key), quantity: it.uses },
                update: { quantity: { increment: it.uses } }
              });
            }
          }
          if (cash > 0) data.money = { increment: cash };
          if (bullets > 0) data.bullets = { increment: bullets };
          if (goldWon > 0) data.gold = { increment: goldWon };
          loot = prizes.map((prize) => {
            if (prize.kind === "cash") return { kind: "cash", label: `£${prize.amount.toLocaleString("en-GB")}`, image: null };
            if (prize.kind === "bullets") return { kind: "bullets", label: `${prize.amount.toLocaleString("en-GB")} bullets`, image: null };
            if (prize.kind === "gold") return { kind: "gold", label: `${prize.amount} gold`, image: null };
            const it = supplyOf(prize.key)!;
            return { kind: "item", label: it.uses > 1 ? `${it.name} (${it.uses})` : it.name, image: supplyImage(it) };
          });
          text = `Inside: ${loot.map((x) => x.label).join(", ")}.`;
        }

        const taken = await tx.inventoryItem.updateMany({
          where: { playerId: p.id, itemType: supplyType(supply.key), quantity: { gte: 1 } },
          data: { quantity: { decrement: 1 } }
        });
        if (taken.count !== 1) throw new Error("NONE");
        await tx.inventoryItem.deleteMany({ where: { playerId: p.id, itemType: supplyType(supply.key), quantity: { lte: 0 } } });
        if (supply.waitMs > 0) {
          const prev = (p.suppliesUsedAt && typeof p.suppliesUsedAt === "object" ? p.suppliesUsedAt : {}) as Record<string, string>;
          data.suppliesUsedAt = { ...prev, [supply.wait]: now.toISOString() };
        }
        await tx.player.update({ where: { id: p.id }, data });
        return { text, energy: energyNow, loot };
      }).catch((err: unknown) => {
                const m = err instanceof Error ? err.message : "";
        if (m.startsWith("WAIT:")) {
          const secs = Number(m.slice(5));
          const h = Math.floor(secs / 3600);
          const mins = Math.ceil((secs % 3600) / 60);
          return { error: `You can use that again in ${h > 0 ? `${h}h ` : ""}${mins}m.` };
        }
        const errors: Record<string, string> = {
          ENERGY_FULL: "Your energy is already full. Save it for later.",
          HEALTH_FULL: "You're already in full health. Save it for later.",
          NO_TRAVEL_WAIT: "You have no travel wait to clear. Save it for later.",
          NO_CRIME_WAIT: "You have no crime waits to clear. Save it for later.",
          NONE: "You haven't got one of those."
        };
        if (errors[m]) return { error: errors[m] };
        throw err;
      });
      if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
      return NextResponse.json({
        ok: true,
        message: `${supply.name}: ${result.text}`,
        energy: result.energy,
        loot: result.loot,
        ...(await view(me.id))
      });
    }

    const equipped = cleanEquipped(me.equipped);
    const slot = slotOf(typeKey);
    const item = findByType(typeKey);
    if (!slot || !item) return NextResponse.json({ error: "That can't be equipped." }, { status: 400 });

    if (action === "equip") {
      const have = await prisma.inventoryItem.findUnique({
        where: { playerId_itemType: { playerId: me.id, itemType: typeKey } }
      });
      if (!have || have.quantity < 1) {
        return NextResponse.json({ error: "You don't own that." }, { status: 400 });
      }
      const adminUser = await isAdminUser(userId);
      if (!adminUser && !TESTER_GEAR && !(await chaosOn()) && !canWield(item, levelOf(me.strengthPts))) {
        return NextResponse.json(
          { error: `You need Strength ${item.strength} to hold that. Train at the Gymnasium.` },
          { status: 400 }
        );
      }
      equipped[slot] = typeKey;
    } else if (action === "unequip") {
      if (equipped[slot] === typeKey) delete equipped[slot];
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }

    await prisma.player.update({
      where: { id: me.id },
      data: { equipped: JSON.parse(JSON.stringify(equipped)), protection: equipmentStats(equipped, strengthFor((await isAdminUser(userId)) || (await chaosOn()), me.strengthPts)).protection }
    });

    return NextResponse.json({
      ok: true,
      message: action === "equip" ? `${item.name} equipped.` : `${item.name} put away.`,
      ...(await view(me.id))
    });
  } catch (error) {
    console.error("Character update failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
