import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { TESTER_KIT } from "@/lib/testing";
import { RANKS } from "@/lib/ranks";
import { xpForLevel as xpForRank } from "@/lib/game";
import { XP_FACTOR, levelOf } from "@/lib/training";
import { DETECTIVES } from "@/lib/whack";
import { cancelShootout, setPref } from "@/lib/shootout";
import { cleanEquipped, equipmentStats, itemKey, GUNS, PROTECTION, type StoreItem } from "@/lib/store";

// Testing only. Does nothing unless NEXT_PUBLIC_TESTER_KIT=true. See lib/testing.ts.
// The test targets are ordinary solo players (no crew, no new-player shield) that nobody can sign in to. They are
// named Test_01_Scum ... Test_13_Legendary, one per rank, and are put in the same city as whoever presses the button.

const MAX_BULLETS = 5_000_000;
const KIT_BULLETS = 1_000_000; // per claim
const KIT_COOLDOWN_SECONDS = 600; // the kit can be claimed again every 10 minutes

class Refuse extends Error {
  wait: number;
  constructor(message: string, wait = 0) {
    super(message);
    this.wait = wait;
  }
}
const NAMES = RANKS.map((r, i) => `Test_${String(i + 1).padStart(2, "0")}_${r.split(" ")[0]}`);
const emailOf = (name: string) => `${name.toLowerCase()}@dummy.invalid`;

const gun = (key: string) => GUNS.find((g) => g.key === key) as StoreItem;
const prot = (key: string) => PROTECTION.find((p) => p.key === key) as StoreItem;
// What each rank of target carries, rising with rank: [gun, protection].
const KIT_BY_RANK: [string, string | null][] = [
  ["webley", null], ["webley", "guard_dog"], ["colt", "leather_coat"], ["colt", "iron_door"], ["greener", "bodyguard"],
  ["greener", "bodyguard"], ["lee_enfield", "plated_jacket"], ["lee_enfield", "plated_jacket"], ["thompson", "limousine"],
  ["thompson", "limousine"], ["browning", "vest"], ["browning", "vest"], ["hit_squad", "vest"]
];

// The test targets fight back: they carry bullets, and their saved choice is to return fire.
const DUMMY_BULLETS = 1_000_000;
const DUMMY_FIRE_PCT = 75;

const levelPts = (level: number) => XP_FACTOR * level * level;
const clampInt = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
};

function equippedOf(gunKey: string | null, protKey: string | null) {
  const raw: Record<string, string> = {};
  if (gunKey) raw.gun = itemKey(gun(gunKey));
  if (protKey) raw.protection = itemKey(prot(protKey));
  return cleanEquipped(raw);
}

async function view(playerId: string) {
  const [me, targets, row] = await Promise.all([
    prisma.player.findUnique({ where: { id: playerId }, select: { rankLevel: true, strengthPts: true, agilityPts: true, staminaPts: true, bullets: true, currentCity: true } }),
    prisma.player.findMany({ where: { username: { in: NAMES } }, select: { username: true, health: true, currentCity: true }, orderBy: { rankLevel: "asc" } }),
    prisma.brothelVisit.findUnique({ where: { playerId_key: { playerId, key: "tester-kit" } } })
  ]);
  return {
    on: true,
    wait: row ? Math.max(0, Math.ceil((row.readyAt.getTime() - Date.now()) / 1000)) : 0,
    me: me && { rank: me.rankLevel, strength: levelOf(me.strengthPts), agility: levelOf(me.agilityPts), stamina: levelOf(me.staminaPts), bullets: me.bullets, city: me.currentCity },
    targets: targets.map((t) => ({ name: t.username, alive: t.health > 0, city: t.currentCity }))
  };
}

export async function GET() {
  if (!TESTER_KIT) return NextResponse.json({ on: false });
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ on: false }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ on: false });
    return NextResponse.json(await view(me.id), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ on: false });
  }
}

export async function POST(req: Request) {
  if (!TESTER_KIT) return NextResponse.json({ error: "Not available." }, { status: 404 });
  const dead = await denyIfDead();
  if (dead) return dead;
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    let message = "";
    let gunName = "";

    if (action === "kit") {
      // Bullets, the gun and protection he picked (any of them, whatever his Strength), full health, and no new-player
      // shield. It can be claimed again every 10 minutes, so he can swap guns and compare.
      const chosenGun = GUNS.find((g) => g.key === String(body.gun)) ?? gun("thompson");
      const chosenProt = String(body.protection) === "none" ? null : PROTECTION.find((p) => p.key === String(body.protection)) ?? prot("vest");
      await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId } });
        if (!me) throw new Error("none");
        const now = new Date();
        const row = await tx.brothelVisit.findUnique({ where: { playerId_key: { playerId: me.id, key: "tester-kit" } } });
        if (row && row.readyAt.getTime() > now.getTime()) {
          const wait = Math.ceil((row.readyAt.getTime() - now.getTime()) / 1000);
          throw new Refuse(`Wait ${wait}s before claiming again.`, wait);
        }
        const readyAt = new Date(now.getTime() + KIT_COOLDOWN_SECONDS * 1000);
        await tx.brothelVisit.upsert({
          where: { playerId_key: { playerId: me.id, key: "tester-kit" } },
          create: { playerId: me.id, key: "tester-kit", readyAt },
          update: { readyAt }
        });
        for (const item of [chosenGun, chosenProt]) {
          if (!item) continue;
          const type = itemKey(item);
          await tx.inventoryItem.upsert({
            where: { playerId_itemType: { playerId: me.id, itemType: type } },
            create: { playerId: me.id, itemType: type, quantity: 1, condition: 100 },
            update: { quantity: 1, condition: 100 }
          });
        }
        const equipped = equippedOf(chosenGun.key, chosenProt ? chosenProt.key : null);
        await tx.player.update({
          where: { id: me.id },
          data: {
            bullets: Math.min(MAX_BULLETS, me.bullets + KIT_BULLETS),
            equipped: JSON.parse(JSON.stringify(equipped)),
            protection: equipmentStats(equipped).protection,
            health: 100,
            healthAt: null,
            shieldUntil: null
          }
        });
      });
      gunName = chosenGun.name;
      message = `1,000,000 bullets added. ${gunName}${chosenProt ? ` and the ${chosenProt.name}` : ""} equipped. Health full, shield off. You can claim again in 10 minutes.`;
    } else if (action === "build") {
      // Set your own rank and Gymnasium levels, to try the same fight from different sides.
      const rank = clampInt(body.rank, 1, RANKS.length, 1);
      const st = clampInt(body.strength, 0, 30, 0);
      const ag = clampInt(body.agility, 0, 30, 0);
      const sta = clampInt(body.stamina, 0, 30, 0);
      await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId }, select: { id: true } });
        if (!me) throw new Error("none");
        await tx.player.update({
          where: { id: me.id },
          data: { rankLevel: rank, rank: RANKS[rank - 1], experience: xpForRank(rank), strengthPts: levelPts(st), agilityPts: levelPts(ag), staminaPts: levelPts(sta) }
        });
      });
      message = `You are now ${RANKS[rank - 1]} (rank ${rank}) with Strength ${st}, Agility ${ag}, Stamina ${sta}.`;
    } else if (action === "targets") {
      // One solo target per rank, in your city, alive and full health, each with a gun and protection to match.
      const mine = await prisma.player.findUnique({ where: { userId }, select: { id: true, currentCity: true } });
      if (!mine) throw new Error("none");
      const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 4);
      for (let i = 0; i < NAMES.length; i++) {
        const name = NAMES[i];
        const rank = i + 1;
        const level = Math.round((rank / RANKS.length) * 30); // the gym levels rise with rank
        const [gunKey, protKey] = KIT_BY_RANK[i];
        const equipped = equippedOf(gunKey, protKey);
        const state = {
          rankLevel: rank,
          rank: RANKS[rank - 1],
          experience: xpForRank(rank),
          strengthPts: levelPts(level),
          agilityPts: levelPts(level),
          staminaPts: levelPts(level),
          equipped: JSON.parse(JSON.stringify(equipped)),
          protection: equipmentStats(equipped).protection,
          health: 100,
          healthAt: null,
          diedAt: null,
          killedBy: null,
          shieldUntil: null,
          crewId: null,
          jailUntil: null,
          currentCity: mine.currentCity,
          money: 1000,
          bullets: DUMMY_BULLETS // so he can fire back
        };
        const items = [gunKey && itemKey(gun(gunKey)), protKey && itemKey(prot(protKey))].filter(Boolean) as string[];
        const existing = await prisma.player.findUnique({ where: { username: name }, select: { id: true } });
        if (existing) {
          await prisma.$transaction(async (tx) => {
            await tx.player.update({ where: { id: existing.id }, data: state });
            for (const type of items) {
              await tx.inventoryItem.upsert({
                where: { playerId_itemType: { playerId: existing.id, itemType: type } },
                                create: { playerId: existing.id, itemType: type, quantity: 1, condition: 100 },
                update: { quantity: 1, condition: 100 }
              });
            }
          });
        } else {
          await prisma.user.create({
            data: {
              email: emailOf(name),
              passwordHash,
              player: { create: { username: name, ...state, inventory: { create: items.map((itemType) => ({ itemType, quantity: 1, condition: 100 })) } } }
            }
          });
        }
      }
      const made = await prisma.player.findMany({ where: { username: { in: NAMES } }, select: { id: true } });
      for (const m of made) await setPref(prisma, m.id, { mode: "fire", pct: DUMMY_FIRE_PCT });
      message = `13 test targets are standing in ${mine.currentCity}, one for each rank. Tap one to aim at him.`;
    } else if (action === "aim") {
      // Skip the detective: put the chosen test target in your city and open a ready "found" job on him, so the
      // normal Shoot button is waiting on the Whack page. (Only the test targets can be picked here.)
      const name = String(body.target ?? "");
      if (!NAMES.includes(name)) throw new Refuse("Pick one of the test targets.");
      await prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        const me = await tx.player.findUnique({ where: { userId }, select: { id: true, currentCity: true } });
        const target = await tx.player.findUnique({ where: { username: name }, select: { id: true, username: true, health: true } });
        if (!me || !target) throw new Refuse("Call up the targets first.");
        const now = new Date();
        // A dead target is stood back up at full health, so the same one can be shot again and again.
        await tx.player.update({
          where: { id: target.id },
          data: { currentCity: me.currentCity, bullets: DUMMY_BULLETS, ...(target.health <= 0 ? { health: 100, healthAt: null, diedAt: null, killedBy: null } : {}) }
        });
        await setPref(tx, target.id, { mode: "fire", pct: DUMMY_FIRE_PCT });
        await tx.hunt.updateMany({ where: { hunterId: me.id, targetId: target.id, status: { in: ["searching", "found"] } }, data: { status: "cancelled" } });
        await tx.hunt.create({
          data: {
            hunterId: me.id,
            targetId: target.id,
            targetName: target.username,
            tier: DETECTIVES[0].key,
            cost: 0,
            foundAt: now,
            status: "found",
            foundCity: me.currentCity,
            windowEndsAt: new Date(now.getTime() + 60 * 60_000)
          }
        });
      });
      message = `${name} is in your city and in your sights. Press Shoot below.`;
    } else if (action === "cancel-shootout") {
      const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
      if (!me) throw new Error("none");
      message = (await cancelShootout(prisma, me.id)) ? "Your shootout is cancelled. Nobody was hurt." : "You are not in a shootout.";
    } else if (action === "remove-targets") {
      const rows = await prisma.player.findMany({ where: { username: { in: NAMES } }, select: { id: true, userId: true } });
      for (const r of rows) {
        await prisma.$transaction(async (tx) => {
          await tx.hunt.updateMany({ where: { targetId: r.id, status: { in: ["searching", "found"] } }, data: { status: "lost" } });
          await tx.bounty.updateMany({ where: { targetId: r.id, status: "active" }, data: { status: "cancelled", resolvedAt: new Date() } });
          await tx.user.delete({ where: { id: r.userId } });
        });
      }
      message = `${rows.length} test targets removed.`;
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    return NextResponse.json({ ok: true, message, ...(me ? await view(me.id) : {}) });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message, wait: error.wait }, { status: 429 });
    console.error("Test kit failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
