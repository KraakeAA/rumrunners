import { NextResponse } from "next/server";
import type { MissionRun, Player, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { isAdminUser } from "@/lib/admin-bypass";
import { denyIfDead } from "@/lib/alive";
import { CRIMES, levelFromXp, maxEnergyFor } from "@/lib/game";
import { levelOf } from "@/lib/training";
import { rankFor } from "@/lib/titles";
import { notifyPromotion } from "@/lib/promotion";
import { jailRemaining } from "@/lib/jail";
import { ensureStoryNpcs, jailbreakChance } from "@/lib/storynpc";
import { regenHealth } from "@/lib/whack";
import { cleanEquipped, equipmentStats } from "@/lib/store";
import { boozeByKey, cargoFromOf, cargoOf } from "@/lib/booze";
import { equippedCar } from "@/lib/cars-server";
import { makePlate, carModel } from "@/lib/era";
import { supplyOf, supplyType } from "@/lib/supplies";
import { TIP_KEY } from "@/lib/speakeasy";
import { DEBTS } from "@/lib/debts";
import { missionFilmsStamp } from "@/lib/missionFilms";
import {
  contactHandle,
  MISSIONS,
  missionByNumber,
  objectiveText,
  type Mission,
  type Objective
} from "@/lib/missions";
import { chaosXp, chaosCash } from "@/lib/chaos";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

type Db = Prisma.TransactionClient;
type Base = { theftWins: number; bustWins: number; boozeSold: number; ocsDone: number; gym: number };
type State = {
  paid?: Record<string, boolean>;
  delivered?: Record<string, boolean>;
  freed?: Record<string, string[]>;
  debts?: Record<string, boolean>;
  debtLockUntil?: number; // Mission 2: a wrong pick locks the ledger until this time (ms)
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
  return db.missionRun.upsert({ where: { playerId }, create: { playerId, filmsSeenAt: missionFilmsStamp() }, update: {} });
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
        // Every organised crime you took part in since the mission began counts, a failed one too. (Each job leaves a record
        // for every person on the team whether it went well or not.)
        have = await db.ocRecord.count({ where: { playerId: p.id, createdAt: { gte: since } } });
        break;
      case "gym": {
        need = o.n;
        const nowGym = gymOf(p);
        if (nowGym < base.gym) {
          // Their stats were lowered after the mission started (a staff reset, say): count from where they are now.
          base.gym = nowGym;
          await db.missionRun.update({ where: { playerId: p.id }, data: { base } });
        }
        have = nowGym - base.gym;
        // Every stat already at the top: there is nothing left to train, so this one counts as done.
        if ([p.strengthPts, p.staminaPts, p.agilityPts].every((x) => levelOf(x) >= 30)) have = need;
        break;
      }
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
      case "debts":
        need = DEBTS.length;
        have = DEBTS.filter((d) => state.debts?.[d.id]).length;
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
  // Admins never wait between missions, so they can test them back to back.
  const admin = await isAdminUser(p.userId);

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
      readyIn: !admin && run.readyAt ? Math.max(0, Math.ceil((run.readyAt.getTime() - now) / 1000)) : 0,
      allDone: run.active && prog.every((x) => x.done),
      objectives: m.objectives.map((o, i) => {
        const k = String(i);
        const base = { i, text: objectiveText(o, crimeName, boozeName), ...prog[i] };
        if (o.kind === "pay") return { ...base, action: "pay", amount: o.amount, payTo: contactHandle(o.to) };
        if (o.kind === "debts") {
          // Only the labels go to the browser. Which choice works stays on the server.
          const payIdx = m.objectives.findIndex((x) => x.kind === "pay");
          return {
            ...base,
            action: "debts",
            here: p.currentCity === "Birmingham",
            city: "Birmingham",
            paid: payIdx < 0 || !!state.paid?.[String(payIdx)],
            retryIn: admin ? 0 : Math.max(0, Math.ceil(((state.debtLockUntil ?? 0) - now) / 1000)),
            accounts: DEBTS.map((d) => ({
              id: d.id,
              name: d.name,
              due: d.due,
              location: d.location,
              prompt: d.prompt,
              choices: d.choices.map((c) => c.label),
              collected: !!state.debts?.[d.id]
            }))
          };
        }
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
              username: contactHandle(x.name),
              security: x.security,
              freed: freed.includes(x.name),
              chance: Math.round(jailbreakChance(p, x.security) * 100)
            }))
          };
        }
        if (o.kind === "boss") {
          const hp = Math.max(0, state.bossHp?.[k] ?? o.hp);
          return { ...base, action: "boss", name: o.name, username: contactHandle(o.name), hp, maxHp: o.hp, bullets: o.bullets, here: p.currentCity === o.city, city: o.city };
        }
        return { ...base, action: null };
      })
    };
  };
  const current = m ? await currentOf(m) : null;

  return {
    mission: run.mission,
    finished: run.mission > MISSIONS.length,
    ending: run.ending === "custody" || run.ending === "revenge" ? run.ending : null,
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

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    await ensureStoryNpcs();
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
      let miss = false;
      const log: string[] = [];
      let reward: { cash: number; xp: number; items: string[]; car: string | null } | null = null;

      // ----- Take the job -----
      if (action === "start") {
        if (run.active) throw new Refuse("You're already on this mission.");
        // Admins skip the wait between missions.
        const admin = await isAdminUser(userId, tx);
        if (!admin && run.readyAt && run.readyAt.getTime() > now.getTime()) throw new Refuse("Your contact isn't ready for you yet.");
        const base: Base = { theftWins: p.theftWins, bustWins: p.bustWins, boozeSold: p.boozeSold, ocsDone: p.ocsDone, gym: gymOf(p) };
        await tx.missionRun.update({ where: { playerId: p.id }, data: { active: true, startedAt: now, base, state: {} } });
        return { message: `Mission ${m.n}: ${m.title}. Good luck.`, log, reward };
      }

      if (!run.active) throw new Refuse("Take the mission first.");
      const o: Objective | undefined = m.objectives[i];
      const k = String(i);

      // ----- Hand over cash -----
      if (action === "pay") {
        // Payments are made like any other: from Send Money at the Local Bank (see api/bank/transfer).
        if (!o || o.kind !== "pay") throw new Refuse("There's nothing to pay.");
        if (state.paid?.[k]) throw new Refuse("You've already paid.");
        throw new Refuse(`Send £${o.amount.toLocaleString("en-GB")} to ${contactHandle(o.to)} from the Local Bank.`);
      }

      // ----- Collect a debt (Mission 2) -----
      else if (action === "debts") {
        if (!o || o.kind !== "debts") throw new Refuse("There's nothing to collect.");
        if (p.currentCity !== "Birmingham") throw new Refuse("Travel to Birmingham.");
        const payIdx = m.objectives.findIndex((x) => x.kind === "pay");
        if (payIdx >= 0 && !state.paid?.[String(payIdx)]) throw new Refuse("Pay Solly £1,500 to clear Nell's debt first.");
        const debt = DEBTS.find((d) => d.id === String(body.id ?? ""));
        const pick = Number(body.choice);
        if (!debt || !Number.isInteger(pick) || !debt.choices[pick]) throw new Refuse("Check the ledger.");
        if (state.debts?.[debt.id]) throw new Refuse("Already paid.");
        // The debtors are taken one at a time, in the order of the ledger.
        const nextDebt = DEBTS.find((d) => !state.debts?.[d.id]);
        if (nextDebt && nextDebt.id !== debt.id) throw new Refuse(`Take them in order. Finish with ${nextDebt.name} first.`);
        // A wrong pick locks the ledger for a few minutes, so nobody can just click through the choices.
        const lockLeft = Math.ceil(((state.debtLockUntil ?? 0) - now.getTime()) / 1000);
        if (lockLeft > 0 && !(await isAdminUser(userId, tx))) {
          throw new Refuse(`You chose wrong. Wait a bit before trying again (${Math.floor(lockLeft / 60)}:${String(lockLeft % 60).padStart(2, "0")}).`);
        }
        const c = debt.choices[pick];
        // A wrong choice costs nothing and leaves the other debts alone, but you wait before the next try.
        if (c.ok) state.debts = { ...(state.debts ?? {}), [debt.id]: true };
        else {
          miss = true;
          state.debtLockUntil = now.getTime() + 3 * 60_000;
        }
        message = c.ok ? c.message : `You chose wrong. ${c.message} Wait a bit before trying again.`;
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
        throw new Refuse(`Go to the Jail page and bust them out from there: ${o.prisoners.map((x) => contactHandle(x.name)).join(", ")}.`);
      }

      // ----- Bosses are shot from the Whack page -----
      else if (action === "boss") {
        if (!o || o.kind !== "boss") throw new Refuse("There's nobody to fight.");
        throw new Refuse(`Go to the Whack page in ${o.city} to take on ${contactHandle(o.name)}.`);
      }

      // ----- Finish the mission and collect -----
      else if (action === "claim") {
        const prog = await progressOf(tx, p, run, m);
        if (!prog.every((x) => x.done)) throw new Refuse("You haven't done everything yet.");
        // The last mission ends one of two ways, chosen once: take him in, or settle it there and then.
        const ending = String(body.ending ?? "");
        if (m.n === 13 && ending !== "custody" && ending !== "revenge") throw new Refuse("Choose how it ends: take him in, or settle it here.");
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
        const newXp = p.experience + (await chaosXp(r.xp));
        const newLevel = Math.max(p.rankLevel, levelFromXp(newXp));
        await tx.player.update({
          where: { id: p.id },
          data: {
                  money: { increment: await chaosCash(r.cash) },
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
            ...(m.n === 13 ? { ending } : {}),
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
      return { message, log, reward, miss };
    });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    return NextResponse.json({ ok: true, ...result, view: me ? await view(me.id) : null });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Missions failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
