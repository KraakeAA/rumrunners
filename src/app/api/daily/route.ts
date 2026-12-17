import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { supplyType } from "@/lib/supplies";
import { dayBefore, ukDay } from "@/lib/racketpass";
import { dailyLabel, dailyRewards, dailyState, type DailyReward } from "@/lib/daily";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

function card(r: DailyReward) {
  return { kind: r.kind, key: r.kind === "item" ? r.key : null, amount: r.amount, label: dailyLabel(r) };
}

// Midnight UK time from now, for the "next reward in" countdown.
function msToMidnight(now: number): number {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "numeric", second: "numeric", hour12: false });
  const [h, m, s] = f.format(new Date(now)).split(":").map(Number);
  return ((24 - h) * 3600 - m * 60 - s) * 1000;
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, rankLevel: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const now = Date.now();
  const today = ukDay(now);
  const row = await prisma.dailyLogin.findUnique({ where: { playerId: me.id } });
  const st = dailyState(row, today, dayBefore(today));
  return NextResponse.json({
    next: st.next,
    collected: st.collected,
    broken: st.broken,
    // The run of days in a row so far (it carries on round the calendar; a missed day takes it back to 0).
    run: st.collected || row?.lastDay === dayBefore(today) ? row?.run ?? 0 : 0,
    best: row?.best ?? 0,
    total: row?.total ?? 0,
    resetInMs: msToMidnight(now),
    days: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ day: d, rewards: dailyRewards(d, me.rankLevel).map(card) }))
  });
}

export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId }, select: { id: true, rankLevel: true, health: true, isNpc: true } });
      if (!me || me.isNpc) throw new Refuse("Player not found.");
      if (me.health <= 0) throw new Refuse("You are dead. Start a new life first.");

      const today = ukDay();
      const row = await tx.dailyLogin.findUnique({ where: { playerId: me.id } });
      const st = dailyState(row, today, dayBefore(today));
      if (st.collected) throw new Refuse("You've already collected today's reward. Come back tomorrow.");

      const rewards = dailyRewards(st.next, me.rankLevel);
      for (const r of rewards) {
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

      const run = st.next === 1 && (row?.lastDay ?? "") !== dayBefore(today) ? 1 : (row?.run ?? 0) + 1;
      const data = { day: st.next, lastDay: today, run, best: Math.max(row?.best ?? 0, run), total: (row?.total ?? 0) + 1 };
      if (row) {
        // Only the request that still sees the old day can collect, so a double tap can't pay twice.
        const moved = await tx.dailyLogin.updateMany({ where: { playerId: me.id, lastDay: row.lastDay }, data });
        if (moved.count !== 1) throw new Refuse("You've already collected today's reward.");
      } else {
        await tx.dailyLogin.create({ data: { playerId: me.id, ...data } });
      }
      return { day: st.next, run, rewards: rewards.map(card) };
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Daily reward failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
