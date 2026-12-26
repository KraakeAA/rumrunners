import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { BUFF_MS, GYM_HALF_KEY, HALF_TIMERS_KEY, HOSTESSES, JAIL_HALF_KEY, hostessPrice } from "@/lib/brothel";
import { maxEnergyFor } from "@/lib/game";

class Refuse extends Error {}

async function view(playerId: string) {
  const me = await prisma.player.findUnique({ where: { id: playerId }, select: { gold: true, rankLevel: true, energy: true } });
  const rows = await prisma.brothelVisit.findMany({ where: { playerId } });
  const now = Date.now();
  const half = rows.find((r) => r.key === HALF_TIMERS_KEY);
  const gym = rows.find((r) => r.key === GYM_HALF_KEY);
  const jail = rows.find((r) => r.key === JAIL_HALF_KEY);
  return {
    gold: me?.gold ?? 0,
    energyFull: (me?.energy ?? 0) >= maxEnergyFor(me?.rankLevel ?? 1),
    halfMs: half ? Math.max(0, half.readyAt.getTime() - now) : 0,
    gymMs: gym ? Math.max(0, gym.readyAt.getTime() - now) : 0,
    jailMs: jail ? Math.max(0, jail.readyAt.getTime() - now) : 0,
    hostesses: HOSTESSES.map((h) => {
      const row = rows.find((r) => r.key === h.key);
      const left = row ? Math.max(0, row.readyAt.getTime() - now) : 0;
      return { ...h, gold: hostessPrice(h, me?.rankLevel ?? 1), readyInMs: left };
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
      const price = hostessPrice(girl, me.rankLevel);
      if (me.gold < price) throw new Refuse("You don't have enough gold.");

      const data: Prisma.PlayerUpdateInput = { gold: { decrement: price } };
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
        const until = new Date(now.getTime() + BUFF_MS);
        await tx.brothelVisit.upsert({
          where: { playerId_key: { playerId: me.id, key: JAIL_HALF_KEY } },
          create: { playerId: me.id, key: JAIL_HALF_KEY, readyAt: until },
          update: { readyAt: until }
        });
        text = "Vera has a word with the men at the station. Sentences from crimes and auto theft are half length for the next hour.";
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
      await tx.goldSpend.create({ data: { playerId: me.id, item: `Brothel: ${girl.name}`, amount: price } });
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
