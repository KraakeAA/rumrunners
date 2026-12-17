import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { supplyType } from "@/lib/supplies";
import { TUTORIAL_MAX_RANK, TUTORIAL_STEPS, tutorialLabel, type TutorialFacts } from "@/lib/tutorial";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

type Db = Prisma.TransactionClient | typeof prisma;

async function factsOf(db: Db, playerId: string): Promise<TutorialFacts | null> {
  const [p, crimes, daily] = await Promise.all([
    db.player.findUnique({
      where: { id: playerId },
      select: {
        rankLevel: true,
        bank: true,
        strengthPts: true,
        staminaPts: true,
        agilityPts: true,
        boozeBought: true,
        boozeSold: true,
        travelStartedAt: true,
        driveStartedAt: true,
        currentCity: true,
        chatSent: true
      }
    }),
    db.crimeLog.count({ where: { playerId } }),
    db.dailyLogin.findUnique({ where: { playerId }, select: { total: true } })
  ]);
  if (!p) return null;
  return {
    crimes,
    daily: daily?.total ?? 0,
    gym: p.strengthPts + p.staminaPts + p.agilityPts,
    bank: p.bank,
    boozeBought: p.boozeBought,
    travelled: Boolean(p.travelStartedAt || p.driveStartedAt) || p.currentCity !== "London",
    boozeSold: p.boozeSold,
    chatSent: p.chatSent,
    rankLevel: p.rankLevel
  };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, rankLevel: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const row = await prisma.tutorial.findUnique({ where: { playerId: me.id } });
  const finished = Boolean(row?.finishedAt) || (row?.claimed.length ?? 0) >= TUTORIAL_STEPS.length;
  // Not shown once finished or put away, or to anyone past the early ranks (unless they still have rewards waiting).
  if (row?.hidden || finished) return NextResponse.json({ show: false });
  const facts = await factsOf(prisma, me.id);
  if (!facts) return NextResponse.json({ show: false });
  const claimed = row?.claimed ?? [];
  const steps = TUTORIAL_STEPS.map((s) => ({
    key: s.key,
    title: s.title,
    hint: s.hint,
    href: s.href,
    icon: s.icon,
    done: s.done(facts),
    claimed: claimed.includes(s.key),
    rewards: s.rewards.map(tutorialLabel)
  }));
  const waiting = steps.some((s) => s.done && !s.claimed);
  if (me.rankLevel > TUTORIAL_MAX_RANK && claimed.length === 0 && !waiting) return NextResponse.json({ show: false });
  return NextResponse.json({ show: true, steps });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId }, select: { id: true, rankLevel: true, health: true, isNpc: true } });
      if (!me || me.isNpc) throw new Refuse("Player not found.");
      const row = await tx.tutorial.findUnique({ where: { playerId: me.id } });

      // ---- Put the guide away for good ----
      if (action === "hide") {
        await tx.tutorial.upsert({ where: { playerId: me.id }, create: { playerId: me.id, hidden: true }, update: { hidden: true } });
        return { message: "Guide put away." };
      }

      // ---- Claim a finished step's reward ----
      if (action === "claim") {
        if (me.health <= 0) throw new Refuse("You are dead. Start a new life first.");
        const step = TUTORIAL_STEPS.find((s) => s.key === String(body.step ?? ""));
        if (!step) throw new Refuse("No such step.");
        if (row?.claimed.includes(step.key)) throw new Refuse("Already claimed.");
        const facts = await factsOf(tx, me.id);
        if (!facts || !step.done(facts)) throw new Refuse("You haven't done that one yet.");
        for (const r of step.rewards) {
          if (r.kind === "cash") await tx.player.update({ where: { id: me.id }, data: { money: { increment: r.amount } } });
          else if (r.kind === "bullets") await tx.player.update({ where: { id: me.id }, data: { bullets: { increment: r.amount } } });
          else if (r.kind === "gold") await tx.player.update({ where: { id: me.id }, data: { gold: { increment: r.amount } } });
          else
            await tx.inventoryItem.upsert({
              where: { playerId_itemType: { playerId: me.id, itemType: supplyType(r.key) } },
              create: { playerId: me.id, itemType: supplyType(r.key), quantity: r.amount },
              update: { quantity: { increment: r.amount } }
            });
        }
        const claimed = [...(row?.claimed ?? []), step.key];
        const finishedAt = claimed.length >= TUTORIAL_STEPS.length ? new Date() : null;
        await tx.tutorial.upsert({
          where: { playerId: me.id },
          create: { playerId: me.id, claimed, finishedAt },
          update: { claimed, finishedAt }
        });
        return { step: step.key, rewards: step.rewards.map(tutorialLabel), finished: Boolean(finishedAt) };
      }

      throw new Refuse("Unknown action.");
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Tutorial failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
