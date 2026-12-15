import { NextResponse } from "next/server";
import type { MissionRun, Player, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { CRIMES, levelFromXp, maxEnergyFor } from "@/lib/game";
import { levelOf } from "@/lib/training";
import { rankFor } from "@/lib/titles";
import { notifyPromotion } from "@/lib/promotion";
import { bustChance, jailRemaining, sendToJail, sentenceFor } from "@/lib/jail";
import { regenHealth } from "@/lib/whack";
import { cleanEquipped, equipmentStats } from "@/lib/store";
import { boozeByKey, cargoFromOf, cargoOf } from "@/lib/booze";
import { equippedCar } from "@/lib/cars-server";
import { makePlate, carModel } from "@/lib/era";
import { supplyOf, supplyType } from "@/lib/supplies";
import { TIP_KEY } from "@/lib/speakeasy";
import {
  BOSS_FLOOR_HEALTH,
  BOSS_MIN_HEALTH,
  MISSIONS,
  missionByNumber,
  objectiveText,
  type Mission,
  type Objective
} from "@/lib/missions";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

type Db = Prisma.TransactionClient;
type Base = { theftWins: number; bustWins: number; boozeSold: number; ocsDone: number; gym: number };
type State = {
  paid?: Record<string, boolean>;
  delivered?: Record<string, boolean>;
  freed?: Record<string, string[]>;
  bossHp?: Record<string, number>;
};
type PlayerRow = Player;
type RunRow = MissionRun;

const crimeName = (id: string) => CRIMES.find((c) => c.id === id)?.name ?? id;
const boozeName = (key: string) => boozeByKey(key)?.name ?? key;
const gymOf = (p: PlayerRow) => p.strengthPts + p.staminaPts + p.agilityPts;
const baseOf = (raw: unknown): Base => {
  const b = (raw && typeof raw === "object" ? raw : {}) as Partial<Base>;
  return { theftWins: b.theftWins ?? 0, bustWins: b.bustWins ?? 0, boozeSold: b.boozeSold ?? 0, ocsDone: b.ocsDone ?? 0, gym: b.gym ?? 0 };
};
const stateOf = (raw: unknown): State => (raw && typeof raw === "object" ? (raw as State) : {});

// The player's run, made the first time they look.
async function runFor(db: Db, playerId: string): Promise<RunRow> {
  return db.missionRun.upsert({ where: { playerId }, create: { playerId }, update: {} });
}

// How far along each objective of the running mission is.
async function progressOf(db: Db, p: PlayerRow, run: RunRow, m: Mission) {
  const since = run.startedAt ?? new Date();
  const base = baseOf(run.base);
  const state = stateOf(run.state);
  const out: { have: number; need: number; done: boolean }[] = [];
  for (let i = 0; i < m.objectives.length; i++) {
    const o = m.objectives[i];
    const k = String(i);
    let have = 0;
    let need = 1;
    switch (o.kind) {
      case "crimes":
        need = o.n;
        have = await db.crimeLog.count({ where: { playerId: p.id, success: true, createdAt: { gte: since } } });
        break;
      case "crime":
        need = o.n;
        have = await db.crimeLog.count({ where: { playerId: p.id, success: true, crimeType: crimeName(o.crime), createdAt: { gte: since } } });
        break;
      case "thefts":
        need = o.n;
        have = p.theftWins - base.theftWins;
        break;
      case "busts":
        need = o.n;
        have = p.bustWins - base.bustWins;
        break;
      case "crates":
        need = o.n;
        have = p.boozeSold - base.boozeSold;
        break;
      case "ocs":
        need = o.n;
        have = p.ocsDone - base.ocsDone;
        break;
      case "gym":
        need = o.n;
        have = gymOf(p) - base.gym;
        break;
      case "casino":
        need = o.n;
        have = await db.casinoLog.count({ where: { playerId: p.id, createdAt: { gte: since } } });
        break;
      case "rackets":
        need = o.n;
        have = await db.playerRacket.count({ where: { playerId: p.id } });
        break;
      case "drink": {
        const used = (p.suppliesUsedAt && typeof p.suppliesUsedAt === "object" ? p.suppliesUsedAt : {}) as Record<string, string>;
        have = Object.entries(used).some(
          ([key, at]) => key.startsWith("bar:") && key !== `bar:${TIP_KEY}` && new Date(at).getTime() >= since.getTime()
        )
          ? 1
          : 0;
        break;
      }
      case "city":
        have = p.currentCity === o.city ? 1 : 0;
        break;
      case "pay":
        have = state.paid?.[k] ? 1 : 0;
        break;
      case "deliver":
        need = o.n;
        have = state.delivered?.[k] ? o.n : 0;
        break;
      case "jailbreak":
        need = o.prisoners.length;
        have = (state.freed?.[k] ?? []).length;
        break;
      case "boss": {
        need = o.hp;
        const hp = state.bossHp?.[k] ?? o.hp;
        have = o.hp - Math.max(0, hp);
        break;
      }
    }
    have = Math.max(0, Math.min(need, have));
    out.push({ have, need, done: have >= need });
  }
  return out;
}

async function view(playerId: string) {
  const p = await prisma.player.findUnique({ where: { id: playerId } });
  if (!p) return null;
  const run = await runFor(prisma, p.id);
  const now = Date.now();
  const m = missionByNumber(run.mission);
  const h = regenHealth(p.health, p.healthAt, now);
  const stats = equipmentStats(cleanEquipped(p.equipped), levelOf(p.strengthPts));
  const state = stateOf(run.state);

  // The mission being played or next up (none once all 13 are done).
  const currentOf = async (m: Mission) => {
    const prog = run.active ? await progressOf(prisma, p, run, m) : m.objectives.map(() => ({ have: 0, need: 1, done: false }));
    const ride = run.active && m.objectives.some((o) => o.kind === "deliver")
      ? await equippedCar(prisma, p.id, p.equippedCarId, p.currentCity)
      : null;
    const cargo: Record<string, number> = ride ? cargoOf(p.cargo) : {};
    return {
      n: m.n,
      active: run.active,
      readyIn: run.readyAt ? Math.max(0, Math.ceil((run.readyAt.getTime() - now) / 1000)) : 0,
      allDone: run.active && prog.every((x) => x.done),
      objectives: m.objectives.map((o, i) => {
        const k = String(i);
        const base = { i, text: objectiveText(o, crimeName, boozeName), ...prog[i] };
        if (o.kind === "pay") return { ...base, action: "pay", amount: o.amount };
        if (o.kind === "deliver") return { ...base, action: "deliver", inBoot: cargo[o.booze] ?? 0, here: p.currentCity === o.city, hasCar: !!ride, city: o.city };
        if (o.kind === "jailbreak") {
          const freed = state.freed?.[k] ?? [];
          return {
            ...base,
            action: "jailbreak",
            here: p.currentCity === m.city,
            city: m.city,
            prisoners: o.prisoners.map((x) => ({
              name: x.name,
              security: x.security,
              freed: freed.includes(x.name),
              chance: Math.round(jailbreakChance(p, x.security) * 100)
            }))
          };
        }
        if (o.kind === "boss") {
          const hp = Math.max(0, state.bossHp?.[k] ?? o.hp);
          return { ...base, action: "boss", name: o.name, hp, maxHp: o.hp, bullets: o.bullets, here: p.currentCity === o.city, city: o.city };
        }
        return { ...base, action: null };
      })
    };
  };
  const current = m ? await currentOf(m) : null;

  return {
    mission: run.mission,
    finished: run.mission > MISSIONS.length,
    current,
    player: {
      money: p.money,
      bullets: p.bullets,
      health: h.health,
      city: p.currentCity,
      jailed: jailRemaining(p.jailUntil, new Date(now)),
      firepower: stats.firepower,
      protection: stats.protection
    }
  };
}

// Breaking a mission prisoner out is easier than a real cell: a 30% head start, never more than 90%.
function jailbreakChance(p: PlayerRow, security: number) {
  return Math.min(0.9, bustChance(p.rankLevel, levelOf(p.agilityPts), security) + 0.3);
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  return NextResponse.json(await view(me.id), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const i = Math.floor(Number(body.i));

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const p = await tx.player.findUnique({ where: { userId } });
      if (!p) throw new Refuse("Player not found.");
      const run = await runFor(tx, p.id);
      const m = missionByNumber(run.mission);
      if (!m) throw new Refuse("You've finished every mission. London is yours.");
      const now = new Date();
      const state = stateOf(run.state);
      let message = "";
      const log: string[] = [];
      let reward: { cash: number; xp: number; items: string[]; car: string | null } | null = null;

      // ----- Take the job -----
      if (action === "start") {
        if (run.active) throw new Refuse("You're already on this mission.");
        if (run.readyAt && run.readyAt.getTime() > now.getTime()) throw new Refuse("Your contact isn't ready for you yet.");
        const base: Base = { theftWins: p.theftWins, bustWins: p.bustWins, boozeSold: p.boozeSold, ocsDone: p.ocsDone, gym: gymOf(p) };
        await tx.missionRun.update({ where: { playerId: p.id }, data: { active: true, startedAt: now, base, state: {} } });
        return { message: `Mission ${m.n}: ${m.title}. Good luck.`, log, reward };
      }

      if (!run.active) throw new Refuse("Take the mission first.");
      const o: Objective | undefined = m.objectives[i];
      const k = String(i);

      // ----- Hand over cash -----
      if (action === "pay") {
        if (!o || o.kind !== "pay") throw new Refuse("There's nothing to pay.");
        if (state.paid?.[k]) throw new Refuse("You've already paid.");
        const paid = await tx.player.updateMany({ where: { id: p.id, money: { gte: o.amount } }, data: { money: { decrement: o.amount } } });
        if (paid.count !== 1) throw new Refuse(`You need £${o.amount.toLocaleString("en-GB")} in cash.`);
        state.paid = { ...(state.paid ?? {}), [k]: true };
        message = `You hand £${o.amount.toLocaleString("en-GB")} to ${o.to}.`;
      }

      // ----- Hand over crates from the boot -----
      else if (action === "deliver") {
        if (!o || o.kind !== "deliver") throw new Refuse("There's nothing to deliver.");
        if (state.delivered?.[k]) throw new Refuse("You've already delivered those.");
        if (p.currentCity !== o.city) throw new Refuse(`${o.to} is waiting in ${o.city}.`);
        const ride = await equippedCar(tx, p.id, p.equippedCarId, p.currentCity);
        if (!ride) throw new Refuse("The crates have to come in the boot of your equipped car, here in this city.");
        const cargo = cargoOf(p.cargo);
        const from = cargoFromOf(p.cargoFrom);
        const held = cargo[o.booze] ?? 0;
        if (held < o.n) throw new Refuse(`You need ${o.n} crates of ${boozeName(o.booze)} in your boot. You have ${held}.`);
        if (held === o.n) delete cargo[o.booze];
        else cargo[o.booze] = held - o.n;
        const origin = from[o.booze] ?? {};
        let left = o.n;
        for (const city of Object.keys(origin)) {
          const take = Math.min(origin[city], left);
          origin[city] -= take;
          left -= take;
          if (origin[city] <= 0) delete origin[city];
          if (left === 0) break;
        }
        if (Object.keys(origin).length === 0) delete from[o.booze];
        await tx.player.update({ where: { id: p.id }, data: { cargo, cargoFrom: from } });
        state.delivered = { ...(state.delivered ?? {}), [k]: true };
        message = `${o.n} crates of ${boozeName(o.booze)} handed to ${o.to}.`;
      }

      // ----- Break a mission prisoner out -----
      else if (action === "jailbreak") {
        if (!o || o.kind !== "jailbreak") throw new Refuse("There's nobody to break out.");
        if (jailRemaining(p.jailUntil, now) > 0) throw new Refuse("You're locked up yourself.");
        if (p.currentCity !== m.city) throw new Refuse(`${o.prison} is in ${m.city}. Get yourself there first.`);
        const who = o.prisoners.find((x) => x.name === String(body.name ?? ""));
        if (!who) throw new Refuse("Pick a prisoner.");
        const freed = state.freed?.[k] ?? [];
        if (freed.includes(who.name)) throw new Refuse(`${who.name} is already out.`);
        if (Math.random() < jailbreakChance(p, who.security)) {
          state.freed = { ...(state.freed ?? {}), [k]: [...freed, who.name] };
          message = `You get ${who.name} over the wall. ${o.prisoners.length - freed.length - 1 > 0 ? "Keep going." : "That's all of them!"}`;
        } else {
          const sentence = sentenceFor(who.security + 1, p.rankLevel);
          const secs = await sendToJail(tx, p.id, sentence.seconds, who.security, `Caught breaking ${who.name} out of ${o.prison}`, now);
          await tx.missionRun.update({ where: { playerId: p.id }, data: { state } });
          return {
            message: `A guard's whistle! You're caught trying to free ${who.name} and thrown in a cell for ${secs >= 60 ? `${Math.ceil(secs / 60)} minutes` : `${secs} seconds`}.`,
            log,
            reward,
            caught: true
          };
        }
      }

      // ----- Shoot it out with a boss -----
      else if (action === "boss") {
        if (!o || o.kind !== "boss") throw new Refuse("There's nobody to fight.");
        if (jailRemaining(p.jailUntil, now) > 0) throw new Refuse("You're locked up.");
        if (p.currentCity !== o.city) throw new Refuse(`${o.name} is in ${o.city}.`);
        const hp = state.bossHp?.[k] ?? o.hp;
        if (hp <= 0) throw new Refuse(`${o.name} is already down.`);
        const h = regenHealth(p.health, p.healthAt, now.getTime());
        if (h.health < BOSS_MIN_HEALTH) throw new Refuse(`You're too badly hurt to fight (you need ${BOSS_MIN_HEALTH} health). Get patched up at the Hospital.`);
        if (p.bullets < o.bullets) throw new Refuse(`You need ${o.bullets} bullets for each round. You have ${Math.floor(p.bullets)}.`);
        const stats = equipmentStats(cleanEquipped(p.equipped), levelOf(p.strengthPts));
        const roll = () => 0.7 + Math.random() * 0.6;
        const dealt = Math.max(1, Math.round((10 + stats.firepower * 0.5) * roll()));
        const hpLeft = Math.max(0, hp - dealt);
        log.push(`You fire ${o.bullets} rounds and hit ${o.name} for ${dealt}.`);
        let health = h.health;
        if (hpLeft > 0 && Math.random() < 0.5) {
          const incoming = Math.max(1, Math.round(o.hit * roll() * (1 - 0.1 * stats.protection)));
          health = Math.max(BOSS_FLOOR_HEALTH, h.health - incoming);
          log.push(`${o.name} fires back and hits you for ${h.health - health}.`);
        } else if (hpLeft > 0) {
          log.push(`${o.name} fires back and misses.`);
        }
        await tx.player.update({
          where: { id: p.id },
          data: {
            bullets: { decrement: o.bullets },
            ...(health !== h.health ? { health, healthAt: health >= 100 ? null : h.healthAt ?? now } : {})
          }
        });
        state.bossHp = { ...(state.bossHp ?? {}), [k]: hpLeft };
        if (hpLeft <= 0) log.push(`${o.name} goes down and stays down.`);
        else if (health < BOSS_MIN_HEALTH) log.push("You're bleeding badly. Get patched up before you go again.");
        message = hpLeft <= 0 ? `${o.name} is finished.` : `${o.name} has ${hpLeft} of ${o.hp} left.`;
      }

      // ----- Finish the mission and collect -----
      else if (action === "claim") {
        const prog = await progressOf(tx, p, run, m);
        if (!prog.every((x) => x.done)) throw new Refuse("You haven't done everything yet.");
        const r = m.reward;
        const items: string[] = [];
        for (const it of r.items ?? []) {
          const s = supplyOf(it.key);
          if (!s) continue;
          await tx.inventoryItem.upsert({
            where: { playerId_itemType: { playerId: p.id, itemType: supplyType(s.key) } },
            create: { playerId: p.id, itemType: supplyType(s.key), quantity: s.uses * it.n },
            update: { quantity: { increment: s.uses * it.n } }
          });
          items.push(`${it.n} × ${s.name}`);
        }
        let car: string | null = null;
        if (r.car) {
          const model = carModel(r.car);
          await tx.car.create({
            data: {
              ownerId: p.id,
              model: r.car,
              originCity: p.currentCity,
              city: p.currentCity,
              heat: 0,
              plate: makePlate(p.currentCity),
              damage: 0,
              heatAt: now,
              sweptAt: now,
              plateChanged: true,
              hasShipped: true
            }
          });
          car = model?.name ?? r.car;
        }
        const newXp = p.experience + r.xp;
        const newLevel = Math.max(p.rankLevel, levelFromXp(newXp));
        await tx.player.update({
          where: { id: p.id },
          data: {
            money: { increment: r.cash },
            experience: newXp,
            rankLevel: newLevel,
            maxEnergy: maxEnergyFor(newLevel),
            rank: await rankFor(tx, p.id, newLevel)
          }
        });
        await notifyPromotion(tx, p.id, p.rankLevel, newLevel);
        await tx.missionRun.update({
          where: { playerId: p.id },
          data: {
            mission: m.n + 1,
            active: false,
            startedAt: null,
            state: {},
            readyAt: m.waitHours > 0 ? new Date(now.getTime() + m.waitHours * 3_600_000) : null
          }
        });
        const parts = [`£${r.cash.toLocaleString("en-GB")}`, `${r.xp.toLocaleString("en-GB")} XP`, ...items, ...(car ? [car] : [])];
        await tx.message.create({
          data: {
            toId: p.id,
            fromName: "Nell Hartigan",
            subject: `Mission ${m.n} complete: ${m.title}`,
            body: `Good work. Here's what you've earned: ${parts.join(", ")}.${m.n < MISSIONS.length ? ` Come and see me when you've rested.` : " You've done it all. London is yours."}`
          }
        });
        reward = { cash: r.cash, xp: r.xp, items, car };
        return { message: `Mission ${m.n} complete!`, log, reward };
      } else {
        throw new Refuse("Unknown action.");
      }

      await tx.missionRun.update({ where: { playerId: p.id }, data: { state } });
      return { message, log, reward };
    });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    return NextResponse.json({ ok: true, ...result, view: me ? await view(me.id) : null });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Missions failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
