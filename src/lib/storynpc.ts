import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { Prisma, type Player } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { STORY_NAMES, STORY_NPCS, STORY_PRISON_REASON, storyUsername } from "@/lib/storynames";
import { BOSS_FLOOR_HEALTH, BOSS_MIN_HEALTH, missionByNumber, type Mission, type Objective } from "@/lib/missions";
import { bustChance } from "@/lib/jail";
import { levelOf } from "@/lib/training";
import { regenHealth } from "@/lib/whack";
import { cleanEquipped, equipmentStats } from "@/lib/store";

// The story characters' accounts (see src/lib/storynames.ts). They are made once per server start if missing,
// kept hidden from Users Online, and the prisoners stay locked up for good.

type Db = Prisma.TransactionClient;
const LOCKED_UNTIL = new Date("2099-01-01T00:00:00Z");

let ready: Promise<void> | null = null;
export function ensureStoryNpcs(): Promise<void> {
  if (!ready) {
    ready = makeStoryNpcs().catch((e) => {
      ready = null;
      console.error("Story NPCs could not be set up:", e);
    });
  }
  return ready;
}

async function makeStoryNpcs() {
  const have = await prisma.player.findMany({ where: { username: { in: STORY_NAMES } }, select: { id: true, username: true, isNpc: true } });
  const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 4);
  for (const s of STORY_NPCS) {
    const look = {
      isNpc: true,
      incognito: true,
      country: "gb-eng",
      currentCity: s.city,
      profileQuote: s.quote,
      profilePictureUrl: s.picture,
      health: 100,
      healthAt: null,
      ...(s.role === "prisoner"
        ? { jailUntil: LOCKED_UNTIL, jailReason: STORY_PRISON_REASON, jailSecurity: s.security ?? 1, bustNotices: false }
        : {})
    };
    const found = have.find((h) => h.username === s.username);
    if (found) {
      // A real player who somehow holds the name is left alone.
      if (found.isNpc) await prisma.player.update({ where: { id: found.id }, data: look });
      continue;
    }
    const joined = new Date(Date.now() - 40 * 24 * 3600_000);
    try {
      await prisma.user.create({
        data: {
          email: `${s.username.toLowerCase()}@story.invalid`,
          passwordHash,
          createdAt: joined,
          player: { create: { username: s.username, createdAt: joined, bornAt: joined, money: 0, ...look } }
        }
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
}

type State = { freed?: Record<string, string[]>; bossHp?: Record<string, number> } & Record<string, unknown>;
const stateOf = (raw: unknown): State => (raw && typeof raw === "object" ? (raw as State) : {});

async function activeMission(db: Db, playerId: string) {
  const run = await db.missionRun.findUnique({ where: { playerId } });
  const m = run?.active ? missionByNumber(run.mission) : undefined;
  if (!run || !m) return null;
  return { m, state: stateOf(run.state) };
}

// Breaking a mission prisoner out is a little easier than a real cell (a 10% head start), but never more than 45%,
// so each man usually takes a few tries, and every failed try lands you in a cell yourself.
// Rank 3 with no Agility: about 31% for Tommy down to 22% for Big Mick.
export function jailbreakChance(p: Pick<Player, "rankLevel" | "agilityPts">, security: number) {
  return Math.min(0.45, Math.max(0.1, bustChance(p.rankLevel, levelOf(p.agilityPts), security) + 0.1));
}

export type PrisonerJob = { m: Mission; k: string; prison: string; name: string; security: number; freed: string[]; total: number; state: State };

// The mission prisoners this player still has to bust out, by account name.
export async function prisonersWanted(db: Db, playerId: string): Promise<PrisonerJob[]> {
  const a = await activeMission(db, playerId);
  if (!a) return [];
  const out: PrisonerJob[] = [];
  a.m.objectives.forEach((o, i) => {
    if (o.kind !== "jailbreak") return;
    const k = String(i);
    const freed = a.state.freed?.[k] ?? [];
    for (const x of o.prisoners) {
      if (!freed.includes(x.name)) out.push({ m: a.m, k, prison: o.prison, name: x.name, security: x.security, freed, total: o.prisoners.length, state: a.state });
    }
  });
  return out;
}

export async function prisonerJob(db: Db, playerId: string, username: string) {
  const want = username.trim().toLowerCase();
  return (await prisonersWanted(db, playerId)).find((j) => storyUsername(j.name).toLowerCase() === want) ?? null;
}

// Marks a prisoner as broken out for the mission. He stays in his cell for everyone else.
export async function markFreed(db: Db, playerId: string, job: PrisonerJob) {
  const state = { ...job.state, freed: { ...(job.state.freed ?? {}), [job.k]: [...job.freed, job.name] } };
  await db.missionRun.update({ where: { playerId }, data: { state: state as unknown as Prisma.InputJsonValue } });
}

type BossObj = Extract<Objective, { kind: "boss" }>;
export type BossJob = { m: Mission; k: string; o: BossObj; hp: number; username: string; state: State };

// The mission boss this player has to take down right now, if any.
export async function bossJob(db: Db, playerId: string): Promise<BossJob | null> {
  const a = await activeMission(db, playerId);
  if (!a) return null;
  for (let i = 0; i < a.m.objectives.length; i++) {
    const o = a.m.objectives[i];
    if (o.kind !== "boss") continue;
    const k = String(i);
    const hp = Math.max(0, a.state.bossHp?.[k] ?? o.hp);
    if (hp > 0) return { m: a.m, k, o, hp, username: storyUsername(o.name), state: a.state };
  }
  return null;
}

// One round of the shoot-out. His account never dies: the damage is kept on the player's mission.
export async function fightBoss(
  tx: Prisma.TransactionClient,
  p: Player,
  job: BossJob,
  now: Date
): Promise<{ ok: false; error: string } | { ok: true; log: string[]; message: string; down: boolean }> {
  const { o } = job;
  if (p.currentCity !== o.city) return { ok: false, error: `${job.username} is in ${o.city}. Get there first.` };
  const h = regenHealth(p.health, p.healthAt, now.getTime());
  if (h.health < BOSS_MIN_HEALTH) {
    return { ok: false, error: `You're too badly hurt to fight (you need ${BOSS_MIN_HEALTH} health). Get patched up at the Hospital.` };
  }
  if (p.bullets < o.bullets) return { ok: false, error: `You need ${o.bullets} bullets for each round. You have ${Math.floor(p.bullets)}.` };

  const stats = equipmentStats(cleanEquipped(p.equipped), levelOf(p.strengthPts));
  if (stats.firepower <= 0) return { ok: false, error: "You need a gun in your hand. Equip one from your Character." };
  const roll = () => 0.7 + Math.random() * 0.6;
  const log: string[] = [];
  const dealt = Math.max(1, Math.round((10 + stats.firepower * 0.5) * roll()));
  const hpLeft = Math.max(0, job.hp - dealt);
  log.push(`You fire ${o.bullets} rounds and hit ${job.username} for ${dealt}.`);
  let health = h.health;
  if (hpLeft > 0 && Math.random() < 0.5) {
    const incoming = Math.max(1, Math.round(o.hit * roll() * (1 - 0.01 * stats.protection)));
    health = Math.max(BOSS_FLOOR_HEALTH, h.health - incoming);
    log.push(`${job.username} fires back and hits you for ${h.health - health}.`);
  } else if (hpLeft > 0) {
    log.push(`${job.username} fires back and misses.`);
  }
  await tx.player.update({
    where: { id: p.id },
    data: {
      bullets: { decrement: o.bullets },
      ...(health !== h.health ? { health, healthAt: health >= 100 ? null : h.healthAt ?? now } : {})
    }
  });
  const state = { ...job.state, bossHp: { ...(job.state.bossHp ?? {}), [job.k]: hpLeft } };
  await tx.missionRun.update({ where: { playerId: p.id }, data: { state: state as unknown as Prisma.InputJsonValue } });
  if (hpLeft <= 0) log.push(`${job.username} goes down and stays down. Go back to your Missions to finish the job.`);
  else if (health < BOSS_MIN_HEALTH) log.push("You're bleeding badly. Get patched up before you go again.");
  return { ok: true, log, down: hpLeft <= 0, message: hpLeft <= 0 ? `${job.username} is finished.` : `${job.username} has ${hpLeft} of ${o.hp} left.` };
}
