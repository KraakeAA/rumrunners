// CHAOS MODE: a round where everyone starts armed, rich and mid-ranking, and rewards are huge.
//
// Starting it (Admin tools, head administrator only) wipes the game exactly like "Reset the whole game"
// (gold kept, admin accounts left alone) and then gives every other player the chaos kit below.
// While it is on, new sign-ups and anyone who is shot dead and starts a new life get the same kit,
// with no new-player shield, so they can shoot, come back and keep shooting.
// Ending it only switches the rules back: nobody loses anything they have.
//
// Every number you might want to change is in the block just below.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { rankForLevel } from "@/lib/ranks";
import { xpForLevel, maxEnergyFor } from "@/lib/game";
import { cleanEquipped, equipmentStats, itemKey, GUNS, PROTECTION } from "@/lib/store";
import { wipeEverything, type WipeCounts } from "@/lib/wipe";

// ---- Change these ----
export const CHAOS_START_RANK = 7; // 7 = Gangster
export const CHAOS_CASH = 1_000_000_000;
export const CHAOS_BULLETS = 1_000_000;
export const CHAOS_GUN = "hit_squad"; // the best gun in the store
export const CHAOS_PROTECTION = "vest"; // the best protection in the store
export const CHAOS_XP_MULTIPLIER = 5; // experience from jobs, crimes, kills and so on
export const CHAOS_CASH_MULTIPLIER = 5; // cash from crimes, rackets, missions, jobs
export const CHAOS_WAIT_FACTOR = 0.1; // crime and auto theft waits: 0.1 means a tenth of the normal wait
export const CHAOS_DETECTIVE_FACTOR = 0.05; // how long a detective takes to report: 0.05 means a twentieth
// ----------------------

const KEY = "chaos-mode";
let cache: { on: boolean; at: number } | null = null;

export async function chaosOn(): Promise<boolean> {
  if (cache && Date.now() - cache.at < 3000) return cache.on;
  const row = await prisma.setting.findUnique({ where: { key: KEY } }).catch(() => null);
  cache = { on: row?.value === "on", at: Date.now() };
  return cache.on;
}

async function setChaos(on: boolean) {
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: on ? "on" : "off" }, update: { value: on ? "on" : "off" } });
  if (on) {
    // When this round started, so every screen can show the "Chaos mode activated" message once.
    const since = String(Date.now());
    await prisma.setting.upsert({ where: { key: KEY + "-since" }, create: { key: KEY + "-since", value: since }, update: { value: since } });
  }
  cache = { on, at: Date.now() };
}

// For the banner on every screen: is chaos on, and which round is it (the time it started).
export async function chaosStatus(): Promise<{ on: boolean; since: string }> {
  const on = await chaosOn();
  const row = await prisma.setting.findUnique({ where: { key: KEY + "-since" } }).catch(() => null);
  return { on, since: row?.value ?? "0" };
}

// Experience and cash earned by a player: multiplied while chaos is on, otherwise passed straight through.
export async function chaosXp(xp: number): Promise<number> {
  return xp > 0 && (await chaosOn()) ? Math.round(xp * CHAOS_XP_MULTIPLIER) : xp;
}
export async function chaosCash(amount: number): Promise<number> {
  return amount > 0 && (await chaosOn()) ? Math.round(amount * CHAOS_CASH_MULTIPLIER) : amount;
}

const gunItem = () => GUNS.find((g) => g.key === CHAOS_GUN)!;
const protItem = () => PROTECTION.find((p) => p.key === CHAOS_PROTECTION)!;

// Everything on the Player row for the chaos start. Does not touch gold, name, crew, profile or admin things.
export function chaosPlayerData(now = new Date()) {
  const equipped = cleanEquipped({ gun: itemKey(gunItem()), protection: itemKey(protItem()) });
  const max = maxEnergyFor(CHAOS_START_RANK);
  return {
    rank: rankForLevel(CHAOS_START_RANK),
    rankLevel: CHAOS_START_RANK,
    experience: xpForLevel(CHAOS_START_RANK),
    money: CHAOS_CASH,
    bank: 0,
    bankSince: null,
    bullets: CHAOS_BULLETS,
    health: 100,
    healthAt: null,
    diedAt: null,
    killedBy: null,
    equipped: JSON.parse(JSON.stringify(equipped)) as Prisma.InputJsonValue,
    protection: equipmentStats(equipped).protection,
    protectionHealth: 100,
    energy: max,
    maxEnergy: max,
    lastEnergyAt: now,
    shieldUntil: null
  };
}

type Tx = Prisma.TransactionClient;

// Puts the gun and the protection in his bag at full condition.
export async function giveChaosItems(tx: Tx, playerId: string) {
  for (const item of [gunItem(), protItem()]) {
    const type = itemKey(item);
    await tx.inventoryItem.upsert({
      where: { playerId_itemType: { playerId, itemType: type } },
      create: { playerId, itemType: type, quantity: 1, condition: 100 },
      update: { quantity: 1, condition: 100 }
    });
  }
}

// One player gets the whole chaos start (used by the rebirth route).
export async function giveChaosKit(tx: Tx, playerId: string) {
  await tx.player.update({ where: { id: playerId }, data: chaosPlayerData() });
  await giveChaosItems(tx, playerId);
}

// Start a chaos round: switch it on, wipe the game (gold kept, admins untouched), then give every other player the kit.
export async function startChaos(): Promise<{ wipe: WipeCounts; seeded: number }> {
  await setChaos(true);
  // Anyone alive who is already above the chaos start keeps his rank and experience (looked at before the wipe).
  const higher = await prisma.player.findMany({
    where: { health: { gt: 0 }, rankLevel: { gt: CHAOS_START_RANK }, user: { is: { isAdmin: false } } },
    select: { id: true, rankLevel: true, experience: true }
  });
  const wipe = await wipeEverything({ wipeGold: false });
  const seeded = await prisma.$transaction(
    async (tx) => {
      const people = await tx.player.findMany({ where: { user: { is: { isAdmin: false } } }, select: { id: true } });
      const ids = people.map((p) => p.id);
      if (ids.length === 0) return 0;
      await tx.player.updateMany({ where: { id: { in: ids } }, data: chaosPlayerData() });
      // Put back the higher rank of those who had one. maxEnergy follows the rank.
      for (const h of higher) {
        if (!ids.includes(h.id)) continue;
        const max = maxEnergyFor(h.rankLevel);
        await tx.player.update({
          where: { id: h.id },
          data: { rankLevel: h.rankLevel, rank: rankForLevel(h.rankLevel), experience: Math.max(h.experience, xpForLevel(h.rankLevel)), energy: max, maxEnergy: max }
        });
      }
      await tx.inventoryItem.deleteMany({ where: { playerId: { in: ids }, itemType: { in: [itemKey(gunItem()), itemKey(protItem())] } } });
      await tx.inventoryItem.createMany({
        data: ids.flatMap((playerId) => [gunItem(), protItem()].map((i) => ({ playerId, itemType: itemKey(i), quantity: 1, condition: 100 })))
      });
      return ids.length;
    },
    { maxWait: 15_000, timeout: 120_000 }
  );
  return { wipe, seeded };
}

// End the round: the rules go back to normal. Nobody loses anything.
export async function endChaos() {
  await setChaos(false);
}
