import { levelOf } from "@/lib/training";
import { isAdminUser, strengthFor } from "@/lib/admin-bypass";
import { TESTER_GEAR } from "@/lib/testing";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { jailRemaining } from "@/lib/jail";
import {
  CATALOGUE,
  GARAGE_CAP,
  PROTECTION_CAP,
  cleanEquipped,
  equipmentStats,
  canWield,
  findItem,
  itemKey,
  repairCost,
  sellValue,
  slotOf
} from "@/lib/store";

async function view(playerId: string) {
  const player = await prisma.player.findUnique({ where: { id: playerId } });
  const owned = await prisma.inventoryItem.findMany({ where: { playerId } });
  const have = new Set(owned.filter((o) => o.quantity > 0).map((o) => o.itemType));
  const adminView = player ? await isAdminUser(player.userId) : false;

  const wornKey = cleanEquipped(player?.equipped).protection ?? "";
  const wornHealth = owned.find((o) => o.itemType === wornKey)?.condition ?? 100;

  return {
    money: player?.money ?? 0,
    gold: player?.gold ?? 0,
    garageSlots: player?.garageSlots ?? 0,
    protection: equipmentStats(cleanEquipped(player?.equipped)).protection,
    protectionHealth: wornHealth,
    repairCost: wornKey ? repairCost(wornKey, wornHealth).cash : 0,
    repairGold: wornKey ? repairCost(wornKey, wornHealth).gold : 0,
    strengthLevel: adminView || TESTER_GEAR ? 30 : levelOf(player?.strengthPts ?? 0),
    protectionCap: PROTECTION_CAP,
    garageCap: GARAGE_CAP,
    items: CATALOGUE.map((i) => {
      const row = owned.find((o) => o.itemType === itemKey(i) && o.quantity > 0);
      const worn = Object.values(cleanEquipped(player?.equipped)).includes(itemKey(i));
      const back = row ? sellValue(i, row.condition) : { cash: 0, gold: 0 };
      return { ...i, owned: have.has(itemKey(i)), worn, sellCash: back.cash, sellGold: back.gold };
    })
  };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  return NextResponse.json(await view(me.id));
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));

  // Repair the protection you are wearing.
  if (body.action === "repair") {
    try {
      const out = await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId } });
        if (!me) throw new Error("PLAYER_NOT_FOUND");
        const admin = await isAdminUser(userId, tx);
        if (!admin && jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");
        const worn = cleanEquipped(me.equipped).protection;
        if (!worn) throw new Error("NOTHING_WORN");
        const row = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: worn } } });
        if (!row) throw new Error("NOTHING_WORN");
        if (row.condition >= 100) throw new Error("NOT_DAMAGED");
        const cost = repairCost(worn, row.condition);
        if (cost.gold > 0 && !admin) {
          const paidGold = await tx.player.updateMany({
            where: { id: me.id, gold: { gte: cost.gold } },
            data: { gold: { decrement: cost.gold } }
          });
          if (paidGold.count !== 1) throw new Error("INSUFFICIENT_GOLD");
        }
        if (cost.cash > 0 && !admin) {
          const paid = await tx.player.updateMany({
            where: { id: me.id, money: { gte: cost.cash } },
            data: { money: { decrement: cost.cash } }
          });
          if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");
        }
        await tx.inventoryItem.update({ where: { id: row.id }, data: { condition: 100 } });
        return { id: me.id, cash: admin ? 0 : cost.cash, gold: admin ? 0 : cost.gold };
      });
      return NextResponse.json({
        ok: true,
        message:
          out.gold > 0
            ? `Your protection is as good as new. That cost ${out.gold.toLocaleString("en-GB")} gold.`
            : out.cash > 0
              ? `Your protection is as good as new. That cost £${out.cash.toLocaleString("en-GB")}.`
              : "Your protection is as good as new.",
        ...(await view(out.id))
      });
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      const map: Record<string, [string, number]> = {
        PLAYER_NOT_FOUND: ["Player not found.", 404],
        JAILED: ["The shops are closed to men in prison.", 403],
        NOTHING_WORN: ["You are not wearing any protection.", 400],
        NOT_DAMAGED: ["Your protection is not damaged.", 400],
        INSUFFICIENT_FUNDS: ["You do not have enough cash.", 400],
        INSUFFICIENT_GOLD: ["You do not have enough gold.", 400]
      };
      if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
      console.error("Store repair failed:", error);
      return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
    }
  }

  const item = findItem(String(body.kind ?? ""), String(body.key ?? ""));
  if (!item) return NextResponse.json({ error: "That isn't for sale." }, { status: 400 });

  // Sell a gun or protection back to the Store for a fraction of what it cost.
  if (body.action === "sell") {
    try {
      const out = await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId } });
        if (!me) throw new Error("PLAYER_NOT_FOUND");
        const admin = await isAdminUser(userId, tx);
        if (!admin && jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");
        if (item.kind === "garage") throw new Error("NO_GARAGE");
        const type = itemKey(item);
        const row = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: me.id, itemType: type } } });
        if (!row || row.quantity < 1) throw new Error("NOT_OWNED");
        if (Object.values(cleanEquipped(me.equipped)).includes(type)) throw new Error("WORN");
        const back = sellValue(item, row.condition);
        const taken = await tx.inventoryItem.updateMany({ where: { id: row.id, quantity: { gte: 1 } }, data: { quantity: 0 } });
        if (taken.count !== 1) throw new Error("NOT_OWNED");
        await tx.player.update({ where: { id: me.id }, data: { money: { increment: back.cash }, gold: { increment: back.gold } } });
        return { id: me.id, cash: back.cash, gold: back.gold };
      });
      const got = out.gold > 0 ? `${out.gold.toLocaleString("en-GB")} gold` : `£${out.cash.toLocaleString("en-GB")}`;
      return NextResponse.json({ ok: true, message: `You sold the ${item.name} back to the Store for ${got}.`, ...(await view(out.id)) });
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      const map: Record<string, [string, number]> = {
        PLAYER_NOT_FOUND: ["Player not found.", 404],
        JAILED: ["The shops are closed to men in prison.", 403],
        NO_GARAGE: ["The Store won't buy a garage back.", 400],
        NOT_OWNED: ["You don't have that.", 400],
        WORN: ["You are using that. Put it away in the Character panel first.", 400]
      };
      if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
      console.error("Store sale failed:", error);
      return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
    }
  }

  try {
    const playerId = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Error("PLAYER_NOT_FOUND");
      const admin = await isAdminUser(userId, tx);
      if (!admin && jailRemaining(me.jailUntil, new Date()) > 0) throw new Error("JAILED");

      const type = itemKey(item);
      const already = await tx.inventoryItem.findUnique({
        where: { playerId_itemType: { playerId: me.id, itemType: type } }
      });
      if (already && already.quantity > 0) throw new Error("OWNED");

      if (item.kind === "garage" && me.garageSlots >= GARAGE_CAP) throw new Error("GARAGE_MAX");
      if (!admin && !TESTER_GEAR && item.kind === "gun" && levelOf(me.strengthPts) < (item.strength ?? 0)) throw new Error("TOO_WEAK");

      if (item.gold) {
        const paidGold = await tx.player.updateMany({
          where: { id: me.id, gold: { gte: item.gold } },
          data: { gold: { decrement: item.gold } }
        });
        if (paidGold.count !== 1) throw new Error("INSUFFICIENT_GOLD");
      } else {
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: item.price } },
          data: { money: { decrement: item.price } }
        });
        if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");
      }

      await tx.inventoryItem.upsert({
        where: { playerId_itemType: { playerId: me.id, itemType: type } },
        create: { playerId: me.id, itemType: type, quantity: 1, condition: 100 },
        update: { quantity: 1, condition: 100 }
      });

      if (item.kind === "garage") {
        await tx.player.update({
          where: { id: me.id },
          data: { garageSlots: Math.min(GARAGE_CAP, me.garageSlots + item.value) }
        });
      } else {
        // Guns and protection: put it straight on if that slot is empty.
        const slot = slotOf(type);
        const equipped = cleanEquipped(me.equipped);
        const strong = strengthFor(admin, me.strengthPts);
        if (me.equipped !== null && slot && !equipped[slot] && canWield(item, strong)) {
          equipped[slot] = type;
          await tx.player.update({
            where: { id: me.id },
            data: { equipped: JSON.parse(JSON.stringify(equipped)), protection: equipmentStats(equipped, strong).protection }
          });
        }
      }

      return me.id;
    });

    return NextResponse.json({ ok: true, message: `You bought the ${item.name}.`, ...(await view(playerId)) });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    const map: Record<string, [string, number]> = {
      PLAYER_NOT_FOUND: ["Player not found.", 404],
      JAILED: ["The shops are closed to men in prison.", 403],
      OWNED: ["You already have that.", 400],
      TOO_WEAK: [`You need Strength ${item.strength ?? 0} to buy that. Train at the Gymnasium.`, 400],
      GARAGE_MAX: ["Your garage can't get any bigger.", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash.", 400],
      INSUFFICIENT_GOLD: ["You do not have enough gold.", 400]
    };
    if (map[m]) return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    console.error("Store purchase failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
