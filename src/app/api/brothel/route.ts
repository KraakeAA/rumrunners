import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { HOSTESSES } from "@/lib/brothel";
import { currentHeat } from "@/lib/era";
import { maxEnergyFor } from "@/lib/game";

class Refuse extends Error {}

async function view(playerId: string) {
  const me = await prisma.player.findUnique({ where: { id: playerId }, select: { gold: true } });
  const rows = await prisma.brothelVisit.findMany({ where: { playerId } });
  const now = Date.now();
  return {
    gold: me?.gold ?? 0,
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
        if (me.health >= 100) throw new Refuse("You are already in perfect health.");
        data.health = 100;
        data.healthAt = null;
        text = "Maisie tends to you gently. You are back to full health.";
      } else if (girl.key === "vera") {
        if (!me.jailUntil || me.jailUntil.getTime() <= now.getTime()) throw new Refuse("You are not in jail.");
        const left = me.jailUntil.getTime() - now.getTime();
        data.jailUntil = new Date(now.getTime() + Math.floor(left / 2));
        text = "Vera has a quiet word with a friend at the station. Your sentence is cut in half.";
      } else if (girl.key === "dolly") {
        const cars = await tx.car.findMany({ where: { ownerId: me.id }, select: { id: true, heat: true, heatAt: true } });
        const hot = cars.filter((c) => currentHeat(c.heat, c.heatAt, now.getTime()) > 0);
        if (hot.length === 0) throw new Refuse("None of your cars are hot.");
        for (const c of hot) {
          const h = currentHeat(c.heat, c.heatAt, now.getTime());
          await tx.car.update({ where: { id: c.id }, data: { heat: Math.max(0, h - 20), heatAt: now } });
        }
        text = "Dolly makes your troubles disappear. Your cars are 20 heat cooler.";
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
