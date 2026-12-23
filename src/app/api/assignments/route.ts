import { NextResponse } from "next/server";
import { randomInt } from "crypto";
import type { Player, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { BOOZE_CITIES } from "@/lib/booze";
import { levelFromXp } from "@/lib/game";
import { rankForLevel } from "@/lib/ranks";
import { notifyPromotion } from "@/lib/promotion";
import {
  ASSIGN_WAIT_MS,
  TEMPLATES,
  assignmentPay,
  difficultyOf,
  fill,
  parseAssignState,
  parseAssignStats,
  standingFor,
  type AssignState
} from "@/lib/assignments";
import { chaosXp, chaosCash } from "@/lib/chaos";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

type Db = Prisma.TransactionClient;

const keyOf = (playerId: string) => `assignment-${playerId}`;
const statsKeyOf = (playerId: string) => `assignment-stats-${playerId}`;
const gymOf = (p: Pick<Player, "strengthPts" | "staminaPts" | "agilityPts">) => p.strengthPts + p.staminaPts + p.agilityPts;

// How far along the job is. Counted from the moment it was taken.
async function progressOf(db: Db, p: Player, st: AssignState): Promise<{ have: number; need: number }> {
  const since = new Date(st.startedAt);
  switch (st.kind) {
    case "crimes":
      return { have: await db.crimeLog.count({ where: { playerId: p.id, success: true, createdAt: { gte: since } } }), need: st.n };
    case "thefts":
      return { have: p.theftWins - st.base.thefts, need: st.n };
    case "crates":
      return { have: p.boozeSold - st.base.crates, need: st.n };
    case "gym":
      return { have: gymOf(p) - st.base.gym, need: st.n };
    case "travel":
      return { have: !p.travelDestination && p.currentCity === st.city ? 1 : 0, need: 1 };
    case "ship": {
      // A car you got since taking the job, shipped out of where it was stolen and now sitting in the city you were told.
      const cars = await db.car.findMany({
        where: { ownerId: p.id, createdAt: { gte: since }, city: st.city ?? "" },
        select: { originCity: true, shipArrivesAt: true }
      });
      const arrived = cars.some((c) => c.originCity !== st.city && (!c.shipArrivesAt || c.shipArrivesAt.getTime() <= Date.now()));
      return { have: arrived ? 1 : 0, need: 1 };
    }
  }
}

async function view(db: Db, p: Player, st: AssignState | null, now: number) {
  let current = null;
  if (st && !st.collected) {
    const pr = await progressOf(db, p, st);
    let have = Math.max(0, Math.min(pr.need, pr.have));
    let need = pr.need;
    // A "steal it and ship it" job has two steps: get the car, then see it arrive.
    let steps: { label: string; done: boolean }[] = [];
    if (st.kind === "ship") {
      const got = await db.car.count({ where: { ownerId: p.id, createdAt: { gte: new Date(st.startedAt) } } });
      const first = got > 0 || pr.have >= pr.need;
      steps = [
        { label: "Steal a car", done: first },
        { label: `Ship to ${st.city ?? "the city"}`, done: pr.have >= pr.need }
      ];
      have = steps.filter((x) => x.done).length;
      need = 2;
    }
    current = {
      text: st.text,
      title: st.title,
      client: st.client,
      tag: st.tag,
      pay: st.pay,
      xp: st.xp,
      have,
      need,
      steps,
      kind: st.kind,
      done: pr.have >= pr.need
    };
  }
  const statRow = await db.setting.findUnique({ where: { key: statsKeyOf(p.id) } });
  const stats = parseAssignStats(statRow?.value);
  return {
    current,
    nextInMs: st ? Math.max(0, st.startedAt + ASSIGN_WAIT_MS - now) : 0,
    waitMs: ASSIGN_WAIT_MS,
    stats: { done: stats.done, earned: stats.earned, standing: standingFor(stats.done) }
  };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  const row = await prisma.setting.findUnique({ where: { key: keyOf(me.id) } });
  return NextResponse.json({ ...(await view(prisma, me, parseAssignState(row?.value), Date.now())), money: me.money });
}

export async function POST(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { action?: string };

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me || me.isNpc) throw new Refuse("Player not found.");
      if (me.health <= 0) throw new Refuse("You are dead. Start a new life first.");
      const now = Date.now();
      if (me.jailUntil && me.jailUntil.getTime() > now) throw new Refuse("You can't take on a job from a cell.");

      const row = await tx.setting.findUnique({ where: { key: keyOf(me.id) } });
      const st = parseAssignState(row?.value);
      const save = (s: AssignState) =>
        tx.setting.upsert({
          where: { key: keyOf(me.id) },
          create: { key: keyOf(me.id), value: JSON.stringify(s) },
          update: { value: JSON.stringify(s) }
        });

      if (body.action === "get") {
        if (st && !st.collected) throw new Refuse("Finish the job you have first, or give it up.");
        if (st && now < st.startedAt + ASSIGN_WAIT_MS) throw new Refuse("There is no new job yet. Come back later.");
        const open = TEMPLATES.filter((t) => t.minRank <= me.rankLevel);
        const t = open[randomInt(open.length)];
        // The city for a "ship it" or "get yourself to" job: anywhere but where you are.
        const others = BOOZE_CITIES.filter((c) => c !== me.currentCity);
        const city = t.kind === "ship" || t.kind === "travel" ? others[randomInt(others.length)] : null;
        const fresh: AssignState = {
          kind: t.kind,
          n: t.n,
          city,
          text: fill(t.text, t.n, city),
          done: fill(t.done, t.n, city),
          pay: assignmentPay(me.rankLevel, t.pay),
          xp: t.xp,
          client: t.client,
          title: fill(t.title, t.n, city),
          tag: difficultyOf(t.pay),
          startedAt: now,
          collected: false,
          base: { thefts: me.theftWins, crates: me.boozeSold, gym: gymOf(me) }
        };
        await save(fresh);
        return { message: "You've got a job.", paid: 0, xp: 0, st: fresh, me };
      }

      if (body.action === "report") {
        if (!st || st.collected) throw new Refuse("You have no job to report on.");
        const pr = await progressOf(tx, me, st);
        if (pr.have < pr.need) throw new Refuse("You haven't done it yet.");
        const done: AssignState = { ...st, collected: true };
        await save(done);
        const xp = await chaosXp(Math.max(0, st.xp));
        const newXp = me.experience + xp;
        const newLevel = Math.max(me.rankLevel, levelFromXp(newXp));
        await tx.player.update({
          where: { id: me.id },
              data: { money: { increment: await chaosCash(st.pay) }, experience: newXp, rankLevel: newLevel, rank: rankForLevel(newLevel) }
        });
        await notifyPromotion(tx, me.id, me.rankLevel, newLevel);
        const sRow = await tx.setting.findUnique({ where: { key: statsKeyOf(me.id) } });
        const stats = parseAssignStats(sRow?.value);
        const nextStats = JSON.stringify({ done: stats.done + 1, earned: stats.earned + st.pay });
        await tx.setting.upsert({
          where: { key: statsKeyOf(me.id) },
          create: { key: statsKeyOf(me.id), value: nextStats },
          update: { value: nextStats }
        });
        return { message: st.done, paid: st.pay, xp, st: done, me };
      }

      if (body.action === "giveup") {
        if (!st || st.collected) throw new Refuse("You have no job to give up.");
        const done: AssignState = { ...st, collected: true };
        await save(done);
        return { message: "You gave the job up. No pay.", paid: 0, xp: 0, st: done, me };
      }

      throw new Refuse("Unknown action.");
    });

    const player = await prisma.player.findUnique({ where: { userId } });
    return NextResponse.json({
      ok: true,
      message: result.message,
      paid: result.paid,
      xp: result.xp,
      money: player?.money ?? 0,
      experience: player?.experience ?? 0,
      rank: player?.rank ?? "",
      rankLevel: player?.rankLevel ?? 1,
      ...(player ? await view(prisma, player, result.st, Date.now()) : { current: null, nextInMs: 0, waitMs: ASSIGN_WAIT_MS, stats: { done: 0, earned: 0, standing: "Unknown" } })
    });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Assignments failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
