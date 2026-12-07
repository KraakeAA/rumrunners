import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { BUFF_MS, GYM_HALF_KEY, HALF_TIMERS_KEY, HOSTESSES, OC_SHAVE_KEY, OC_SHAVE_MS } from "@/lib/brothel";
import { ocShaveMs } from "@/lib/brothel-server";
import { OC_COOLDOWN_MS, ocWaitLeft } from "@/lib/oc";
import { maxEnergyFor } from "@/lib/game";

class Refuse extends Error {}

async function view(playerId: string) {
  const me = await prisma.player.findUnique({ where: { id: playerId }, select: { gold: true } });
  const rows = await prisma.brothelVisit.findMany({ where: { playerId } });
  const now = Date.now();
  const half = rows.find((r) => r.key === HALF_TIMERS_KEY);
  const gym = rows.find((r) => r.key === GYM_HALF_KEY);
  return {
    gold: me?.gold ?? 0,
    halfMs: half ? Math.max(0, half.readyAt.getTime() - now) : 0,
    gymMs: gym ? Math.max(0, gym.readyAt.getTime() - now) : 0,
    hostesses: HOSTESSES.map((h) => {
      const row = rows.find((r) => r.key === h.key);
      const left = row ? Math.max(0, row.readyAt.getTime() - now) : 0;
      return { ...h, readyInMs: left };
    })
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
    console.error("Brothel load failed:", error);
    return NextResponse.json({ error: "The Brothel could not be loaded." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const girl = HOSTESSES.find((h) => h.key === String(body.key ?? ""));
    if (!girl) return NextResponse.json({ error: "Choose someone first." }, { status: 400 });

    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");
      const now = new Date();

      const visit = await tx.brothelVisit.findUnique({ where: { playerId_key: { playerId: me.id, key: girl.key } } });
      if (visit && visit.readyAt.getTime() > now.getTime()) {
        throw new Refuse(`${girl.name} is resting. Come back later.`);
      }
      if (me.gold < girl.gold) throw new Refuse("You don't have enough gold.");

      const data: Prisma.PlayerUpdateInput = { gold: { decrement: girl.gold } };
      let text = "";

      if (girl.key === "violet") {
        const max = maxEnergyFor(me.rankLevel);
        if (me.energy >= max) throw new Refuse("Your energy is already full.");
        data.energy = max;
        data.lastEnergyAt = now;
        text = "Violet sends you home feeling like a new man. Your energy is full.";
      } else if (girl.key === "maisie") {
        const until = new Date(now.getTime() + BUFF_MS);
        await tx.brothelVisit.upsert({
          where: { playerId_key: { playerId: me.id, key: GYM_HALF_KEY } },
          create: { playerId: me.id, key: GYM_HALF_KEY, readyAt: until },
          update: { readyAt: until }
        });
        text = "Maisie gets you back on your feet. Gym sessions cost half the energy for the next hour.";
      } else if (girl.key === "vera") {
        const last = await tx.ocRecord.findFirst({ where: { playerId: me.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
        const shaved = await ocShaveMs(tx, me.id, last?.createdAt);
        const wait = ocWaitLeft(last?.createdAt, me.ocResetAt, now, shaved);
        if (!last || wait <= 0) throw new Refuse("You have no organised crime wait to cut down.");
        const total = Math.min(OC_COOLDOWN_MS, shaved + OC_SHAVE_MS);
        await tx.brothelVisit.upsert({
          where: { playerId_key: { playerId: me.id, key: OC_SHAVE_KEY } },
          create: { playerId: me.id, key: OC_SHAVE_KEY, readyAt: last.createdAt, amount: total },
          update: { readyAt: last.createdAt, amount: total }
        });
        text = "Vera has a word with the right people. Two hours come off your organised crime wait.";
      } else if (girl.key === "dolly") {
        const until = new Date(now.getTime() + BUFF_MS);
        await tx.brothelVisit.upsert({
          where: { playerId_key: { playerId: me.id, key: HALF_TIMERS_KEY } },
          create: { playerId: me.id, key: HALF_TIMERS_KEY, readyAt: until },
          update: { readyAt: until }
        });
        text = "Dolly keeps you company. Crime and auto theft waits run at half length for the next hour.";
      }

      await tx.player.update({ where: { id: me.id }, data });
      const readyAt = new Date(now.getTime() + girl.cooldownMin * 60_000);
      await tx.brothelVisit.upsert({
        where: { playerId_key: { playerId: me.id, key: girl.key } },
        create: { playerId: me.id, key: girl.key, readyAt },
        update: { readyAt }
      });
      await tx.goldSpend.create({ data: { playerId: me.id, item: `Brothel: ${girl.name}`, amount: girl.gold } });
      return text;
    });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    const head = me ? await view(me.id) : null;
    return NextResponse.json({ ok: true, message, ...head });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Brothel failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
