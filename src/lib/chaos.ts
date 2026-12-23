// CHAOS MODE: a round where rewards are huge and waits are short.
//
// Starting it (Admin tools, head administrator only) wipes nothing. Everyone alive keeps everything and is
// boosted: rank up to Gangster if lower, cash and bullets topped up (never lowered), the best gun and
// protection added if missing. While it is on, new sign-ups and anyone who is shot dead and starts a new
// life get the full kit, with no new-player shield, so they can shoot, come back and keep shooting.
// Ending it only switches the rules back: nobody loses anything they have.
//
// Every number you might want to change is in the block just below.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { rankForLevel } from "@/lib/ranks";
import { xpForLevel, maxEnergyFor } from "@/lib/game";
import { cleanEquipped, equipmentStats, itemKey, GUNS, PROTECTION } from "@/lib/store";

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

// Start a chaos round: switch the rules on, and give everyone alive a boost. Nothing is taken away from anyone.
// Alive players below the chaos rank go up to it, get cash and bullets up to the chaos amount, and get the best gun and
// protection if they do not already have them. Bank, cars, crew, gold and everything else stay as they are.
export async function startChaos(): Promise<{ boosted: number; ranked: number }> {
  await setChaos(true);
  const gun = itemKey(gunItem());
  const prot = itemKey(protItem());
  return prisma.$transaction(
    async (tx) => {
      const people = await tx.player.findMany({
        where: { health: { gt: 0 }, user: { is: { isAdmin: false } } },
        select: { id: true, rankLevel: true, equipped: true }
      });
      if (people.length === 0) return { boosted: 0, ranked: 0 };
      const ids = people.map((p) => p.id);
      // Rank 7 or higher is kept; anyone lower goes up to 7.
      const low = people.filter((p) => p.rankLevel < CHAOS_START_RANK).map((p) => p.id);
      if (low.length > 0) {
        const max = maxEnergyFor(CHAOS_START_RANK);
        await tx.player.updateMany({
          where: { id: { in: low } },
          data: { rank: rankForLevel(CHAOS_START_RANK), rankLevel: CHAOS_START_RANK, experience: xpForLevel(CHAOS_START_RANK), energy: max, maxEnergy: max, lastEnergyAt: new Date() }
        });
      }
      // Cash on hand: topped up to the chaos amount, never lowered.
      await tx.player.updateMany({ where: { id: { in: ids }, money: { lt: CHAOS_CASH } }, data: { money: CHAOS_CASH } });
      // Bullets: topped up to the chaos amount, never lowered.
      await tx.player.updateMany({ where: { id: { in: ids }, bullets: { lt: CHAOS_BULLETS } }, data: { bullets: CHAOS_BULLETS } });
      // The best gun and protection go in the bag if they are not there already.
      const have = await tx.inventoryItem.findMany({ where: { playerId: { in: ids }, itemType: { in: [gun, prot] } }, select: { playerId: true, itemType: true } });
      const owned = new Set(have.map((h) => `${h.playerId}:${h.itemType}`));
      const missing = ids.flatMap((playerId) => [gun, prot].filter((t) => !owned.has(`${playerId}:${t}`)).map((itemType) => ({ playerId, itemType, quantity: 1, condition: 100 })));
      if (missing.length > 0) await tx.inventoryItem.createMany({ data: missing });
      // Anyone with nothing worn in a slot gets the chaos item put on. Whatever they already wear stays.
      for (const p of people) {
        const eq = (p.equipped && typeof p.equipped === "object" ? (p.equipped as Record<string, unknown>) : {}) as Record<string, unknown>;
        const worn = cleanEquipped(eq);
        const wantGun = !worn.primary;
        const wantProt = !worn.protection;
        if (!wantGun && !wantProt) continue;
        const next = cleanEquipped({ ...worn, ...(wantGun ? { primary: gun } : {}), ...(wantProt ? { protection: prot } : {}) });
        await tx.player.update({
          where: { id: p.id },
          data: { equipped: JSON.parse(JSON.stringify(next)) as Prisma.InputJsonValue, protection: equipmentStats(next).protection }
        });
      }
      return { boosted: ids.length, ranked: low.length };
    },
    { maxWait: 15_000, timeout: 120_000 }
  );
}

// End the round: the rules go back to normal. Nobody loses anything.
export async function endChaos() {
  await setChaos(false);
}
