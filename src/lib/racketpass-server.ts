// The Racket Pass, database side. Server only. The tiers, rewards and contracts are in lib/racketpass.ts.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { carModel, makePlate } from "@/lib/era";
import { supplyType } from "@/lib/supplies";
import {
  GOLD_FREE,
  PASS_TIERS,
  TIERS,
  UNLOCKS,
  dayBefore,
  pickContracts,
  playStars,
  streakBonus,
  tierOf,
  ukDay,
  ukWeek,
  rewardLabel,
  type Contract,
  type Counters,
  type Reward,
  type UnlockKey
} from "@/lib/racketpass";

type Db = Prisma.TransactionClient | typeof prisma;

// ---------- The season ----------
// Season 1 is the first. Every game reset moves it on by one (see lib/wipe.ts).
export const SEASON_KEY = "racketpass:season";
let seasonCache: { n: number; at: number } | null = null;
export async function currentSeason(db: Db = prisma): Promise<number> {
  if (seasonCache && Date.now() - seasonCache.at < 60_000) return seasonCache.n;
  const row = await db.setting.findUnique({ where: { key: SEASON_KEY } });
  const n = Math.max(1, Math.floor(Number(row?.value ?? 1)) || 1);
  seasonCache = { n, at: Date.now() };
  return n;
}
export async function nextSeason(tx: Prisma.TransactionClient): Promise<number> {
  const row = await tx.setting.findUnique({ where: { key: SEASON_KEY } });
  const n = Math.max(1, Math.floor(Number(row?.value ?? 1)) || 1) + 1;
  await tx.setting.upsert({ where: { key: SEASON_KEY }, update: { value: String(n) }, create: { key: SEASON_KEY, value: String(n) } });
  seasonCache = null;
  return n;
}

// ---------- What a player has done (all-time counters) ----------
export async function countersOf(db: Db, playerId: string): Promise<Counters> {
  const [p, crimes] = await Promise.all([
    db.player.findUnique({ where: { id: playerId }, select: { theftWins: true, boozeSold: true, bustWins: true, ocsDone: true } }),
    db.crimeLog.count({ where: { playerId, success: true } })
  ]);
  return { crimes, thefts: p?.theftWins ?? 0, crates: p?.boozeSold ?? 0, busts: p?.bustWins ?? 0, ocs: p?.ocsDone ?? 0 };
}

type Base = { c: Counters; contracts: Contract[] };
const baseOf = (v: unknown): Base | null => {
  if (!v || typeof v !== "object") return null;
  const b = v as Partial<Base>;
  if (!b.c || !Array.isArray(b.contracts)) return null;
  return b as Base;
};

// ---------- Keeping the row up to date ----------
// Makes this season's row if it is missing and moves the day and week on. Cheap when nothing has changed:
// the counters are only read when a new day or week starts. Called from the presence ping and the pass page.
export async function touchPass(playerId: string, rankLevel: number, now = Date.now()) {
  const row = await touchPassRow(playerId, rankLevel, now);
  // The Gold track is free for now (GOLD_FREE in lib/racketpass.ts): hand it to anyone who hasn't got it yet.
  if (GOLD_FREE && row && !row.gold) {
    await prisma.passProgress.updateMany({ where: { id: row.id, gold: false }, data: { gold: true } });
    return { ...row, gold: true };
  }
  return row;
}

async function touchPassRow(playerId: string, rankLevel: number, now: number) {
  const season = await currentSeason();
  const today = ukDay(now);
  const week = ukWeek(now);
  let row = await prisma.passProgress.findUnique({ where: { playerId_season: { playerId, season } } });

  if (!row) {
    const c = await countersOf(prisma, playerId);
    try {
      row = await prisma.passProgress.create({
        data: {
          playerId,
          season,
          day: today,
          dayBase: { c, contracts: pickContracts(today, rankLevel, false) } as unknown as Prisma.InputJsonValue,
          week,
          weekBase: { c, contracts: pickContracts(week, rankLevel, true) } as unknown as Prisma.InputJsonValue,
          streak: 1,
          gold: GOLD_FREE
        }
      });
    } catch {
      // Made a moment ago by another request.
      row = await prisma.passProgress.findUnique({ where: { playerId_season: { playerId, season } } });
    }
    return row;
  }

  if (row.day === today && row.week === week) return row;

  const c = await countersOf(prisma, playerId);
  const data: Prisma.PassProgressUpdateManyMutationInput = {};
  let bonus = 0;
  if (row.day !== today) {
    // Yesterday's play is banked (never more than the daily cap), the streak moves on, and new contracts are dealt.
    bonus += playStars(baseOf(row.dayBase)?.c, c);
    const streak = row.day === dayBefore(today) ? row.streak + 1 : 1;
    bonus += streakBonus(streak);
    data.streak = streak;
    data.day = today;
    data.dayDone = [];
    data.dayBase = { c, contracts: pickContracts(today, rankLevel, false) } as unknown as Prisma.InputJsonValue;
  }
  if (row.week !== week) {
    data.week = week;
    data.weekDone = [];
    data.weekBase = { c, contracts: pickContracts(week, rankLevel, true) } as unknown as Prisma.InputJsonValue;
  }
  if (bonus > 0) data.bonus = { increment: bonus };
  // Only the request that still sees the old day does the roll, so two pings at midnight can't bank twice.
  await prisma.passProgress.updateMany({ where: { id: row.id, day: row.day, week: row.week }, data });
  return prisma.passProgress.findUnique({ where: { id: row.id } });
}

// ---------- The page ----------
// notify: false inside a transaction that has locked the player. The tier-up letter is a new Message row that
// points at the player, and Postgres makes that insert wait for the player lock, which the transaction is holding
// while it waits for this: the request would hang until it timed out.
export async function passView(playerId: string, rankLevel: number, opts: { notify?: boolean } = {}) {
  const row = await touchPass(playerId, rankLevel);
  if (!row) throw new Error("NO_PASS");
  const c = await countersOf(prisma, playerId);
  const day = baseOf(row.dayBase);
  const wk = baseOf(row.weekBase);
  const todayPlay = playStars(day?.c, c);
  const stars = row.bonus + todayPlay;
  const tier = tierOf(stars, row.skip);
  const progress = (list: Contract[] | undefined, base: Counters | undefined, done: string[]) =>
    (list ?? []).map((k) => ({
      ...k,
      have: Math.min(k.target, Math.max(0, c[k.kind] - Number(base?.[k.kind] ?? c[k.kind]))),
      claimed: done.includes(k.key)
    }));
  const unlocks = await prisma.passUnlock.findMany({ where: { playerId }, select: { key: true } });
  if (opts.notify !== false) await tellNewTier(playerId, row, tier).catch(() => {});
  return {
    row,
    stars,
    tier,
    todayPlay,
    daily: progress(day?.contracts, day?.c, row.dayDone),
    weekly: progress(wk?.contracts, wk?.c, row.weekDone),
    unlocks: unlocks.map((u) => u.key)
  };
}
// ---------- Tier-up mail ----------
// When a player reaches a new tier, one message goes to their inbox listing what is waiting for them.
// Only the request that moves "notified" on sends it, so two at once can't send it twice.
async function tellNewTier(playerId: string, row: { id: string; notified: number; gold: boolean }, tier: number) {
  if (tier <= row.notified) return;
  const moved = await prisma.passProgress.updateMany({ where: { id: row.id, notified: row.notified }, data: { notified: tier } });
  if (moved.count !== 1) return;
  const from = row.notified + 1;
  const lines: string[] = [];
  for (let t = from; t <= tier && lines.length < 12; t++) {
    const free = TIERS[t - 1]?.free.map(rewardLabel) ?? [];
    const gold = row.gold ? (TIERS[t - 1]?.gold.map(rewardLabel) ?? []) : [];
    lines.push(`Tier ${t}: ${[...free, ...gold].join(", ")}`);
  }
  if (tier - from + 1 > lines.length) lines.push(`…and ${tier - from + 1 - lines.length} more tiers.`);
  const top = tier >= PASS_TIERS;
  await prisma.message.create({
    data: {
      toId: playerId,
      fromName: "The Racket Pass",
      subject: top ? "🏆 You've reached the top tier!" : from === tier ? `⭐ Tier ${tier} reached!` : `⭐ Tiers ${from} to ${tier} reached!`,
      body: `${top ? "You've done the whole Racket Pass this season. Well played." : "Nice work. You've climbed the Racket Pass."}\n\nWaiting for you:\n${lines.join("\n")}\n\nOpen the Racket Pass (Resources menu) to claim your rewards.${row.gold ? "" : "\n\nGold Pass owners get a second reward on every tier."}`
    }
  });
}

// Called from the presence ping, so a tier earned anywhere in the game is told about within a couple of minutes.
// Checked at most once every 2 minutes per player to keep the database quiet.
const lastCheck = new Map<string, number>();
export async function checkPassTier(playerId: string, rankLevel: number) {
  const now = Date.now();
  if (now - (lastCheck.get(playerId) ?? 0) < 120_000) {
    await touchPass(playerId, rankLevel);
    return;
  }
  lastCheck.set(playerId, now);
  if (lastCheck.size > 20_000) lastCheck.clear();
  await passView(playerId, rankLevel);
}

// ---------- Rewards ----------
// Gives one reward inside a transaction (the player row should already be locked). Returns a line for the result.
export async function giveReward(tx: Prisma.TransactionClient, playerId: string, r: Reward, season: number, city: string): Promise<string> {
  if (r.kind === "cash") {
    await tx.player.update({ where: { id: playerId }, data: { money: { increment: r.amount } } });
    return `£${r.amount.toLocaleString("en-GB")}`;
  }
  if (r.kind === "bullets") {
    await tx.player.update({ where: { id: playerId }, data: { bullets: { increment: r.amount } } });
    return `${r.amount.toLocaleString("en-GB")} bullets`;
  }
  if (r.kind === "gold") {
    await tx.player.update({ where: { id: playerId }, data: { gold: { increment: r.amount } } });
    return `${r.amount} gold`;
  }
  if (r.kind === "item") {
    await tx.inventoryItem.upsert({
      where: { playerId_itemType: { playerId, itemType: supplyType(r.key) } },
      create: { playerId, itemType: supplyType(r.key), quantity: r.amount },
      update: { quantity: { increment: r.amount } }
    });
    return `${r.amount} × ${r.key}`;
  }
  // A permanent unlock: noted for good, and its car or protection handed over now.
  const had = await tx.passUnlock.findUnique({ where: { playerId_key: { playerId, key: r.key } } });
  if (!had) await tx.passUnlock.create({ data: { playerId, key: r.key, season } });
  await handOver(tx, playerId, r.key, city);
  return UNLOCKS[r.key].name;
}

// The car or protection that comes with an unlock. Never doubled: a car is only made if they don't have one.
async function handOver(tx: Prisma.TransactionClient, playerId: string, key: UnlockKey, city: string) {
  const u = UNLOCKS[key];
  if (u.car) {
    const model = carModel(u.car);
    const owned = await tx.car.findFirst({ where: { ownerId: playerId, model: u.car }, select: { id: true } });
    if (model && !owned) {
      const now = new Date();
      await tx.car.create({
        data: {
          ownerId: playerId,
          model: model.key,
          originCity: city,
          city,
          heat: 0,
          plate: makePlate(city),
          damage: 0,
          heatAt: now,
          sweptAt: now,
          plateChanged: true,
          hasShipped: true,
          favourite: true
        }
      });
    }
  }
  if (u.protection) {
    const have = await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId, itemType: u.protection } } });
    if (!have || have.quantity < 1) {
      await tx.inventoryItem.upsert({
        where: { playerId_itemType: { playerId, itemType: u.protection } },
        create: { playerId, itemType: u.protection, quantity: 1, condition: 100 },
        update: { quantity: 1, condition: 100 }
      });
    }
  }
}

// After a game reset: every permanent car is handed back. The Armoured Limousine is one life only, so it is not. Players being kept (admins) are skipped.
export async function regrantAfterWipe(tx: Prisma.TransactionClient, keep: string[]) {
  const rows = await tx.passUnlock.findMany({
    where: { key: { in: (Object.keys(UNLOCKS) as UnlockKey[]).filter((k) => UNLOCKS[k].car) }, playerId: { notIn: keep } },
    select: { playerId: true, key: true }
  });
  for (const r of rows) await handOver(tx, r.playerId, r.key as UnlockKey, "London");
}

// A new life after dying: this one player's permanent cars are handed back. The Armoured Limousine is a one-off and is not.
export async function regrantFor(tx: Prisma.TransactionClient, playerId: string, city = "London") {
  const rows = await tx.passUnlock.findMany({
    where: { playerId, key: { in: (Object.keys(UNLOCKS) as UnlockKey[]).filter((k) => UNLOCKS[k].car) } },
    select: { key: true }
  });
  for (const r of rows) await handOver(tx, playerId, r.key as UnlockKey, city);
}

export async function hasUnlock(db: Db, playerId: string, key: UnlockKey): Promise<boolean> {
  return Boolean(await db.passUnlock.findUnique({ where: { playerId_key: { playerId, key } }, select: { id: true } }));
}

export const tierRewards = (tier: number) => TIERS[Math.max(1, Math.min(PASS_TIERS, tier)) - 1];

// The Gold track for a season, handed over once (gold paid, or Stripe said the money went through).
export async function grantGold(tx: Prisma.TransactionClient, playerId: string, season: number, skip: number, rankLevel: number) {
  const row = await tx.passProgress.findUnique({ where: { playerId_season: { playerId, season } } });
  if (!row) {
    const today = ukDay();
    const week = ukWeek();
    const c = await countersOf(tx, playerId);
    await tx.passProgress.create({
      data: {
        playerId,
        season,
        gold: true,
        skip,
        day: today,
        dayBase: { c, contracts: pickContracts(today, rankLevel, false) } as unknown as Prisma.InputJsonValue,
        week,
        weekBase: { c, contracts: pickContracts(week, rankLevel, true) } as unknown as Prisma.InputJsonValue,
        streak: 1
      }
    });
    return;
  }
  await tx.passProgress.update({ where: { id: row.id }, data: { gold: true, skip: { increment: skip } } });
}
