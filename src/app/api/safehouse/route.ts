import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { isAdminUser } from "@/lib/admin-bypass";
import { ukDay } from "@/lib/racketpass";
import { hasUnlock } from "@/lib/racketpass-server";
import { SAFE_DAILY_MS, SAFE_MIN_MS, bankLeft, inSafeHouse, leaveFields, safeFee, settleExpired, hm } from "@/lib/safehouse";
import { safeBlock } from "@/lib/safehouse-server";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const now = Date.now();
  const [owned, half] = await Promise.all([hasUnlock(prisma, me.id, "safehouse"), hasUnlock(prisma, me.id, "safehouse_half")]);
  const inside = inSafeHouse(me, now);
  const block = owned && !inside ? await safeBlock(prisma, me, now) : null;
  return NextResponse.json({
    owned,
    inside,
    leftMs: bankLeft(me, now),
    dailyMs: SAFE_DAILY_MS,
    fee: safeFee(me.rankLevel, half),
    half,
    money: me.money,
    block,
    enteredAt: inside ? me.safeEnteredAt : null,
    until: inside ? me.safeUntil : null
  });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  try {
    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");
      if (me.health <= 0) throw new Refuse("You are dead. Start a new life first.");
      const now = Date.now();

      if (action === "leave") {
        if (!inSafeHouse(me, now)) throw new Refuse("You're not in the safe house.");
        const data = leaveFields(me, now);
        await tx.player.update({ where: { id: me.id }, data });
        return `You slip back out onto the street. ${hm(bankLeft({ ...me, ...data } as typeof me, now))} left in today's time bank.`;
      }

      if (action !== "enter") throw new Refuse("Unknown action.");
      if (!(await hasUnlock(tx, me.id, "safehouse"))) throw new Refuse("The Safe House is a Gold reward on the Racket Pass (tier 1).");
      if (inSafeHouse(me, now)) throw new Refuse("You're already inside.");

      // Close off a stay that ran out, so today's use is right.
      const settled = settleExpired(me, now) ?? {};
      const p = { ...me, ...settled };
      const admin = await isAdminUser(userId, tx);
      const why = admin ? null : await safeBlock(tx, p, now);
      if (why) throw new Refuse(why);

      const today = ukDay(now);
      const used = p.safeDay === today ? p.safeUsedMs : 0;
      const left = SAFE_DAILY_MS - used;
      if (left < SAFE_MIN_MS) throw new Refuse("Today's 12 hours are used up. The time bank refills at midnight.");

      const fee = safeFee(me.rankLevel, await hasUnlock(tx, me.id, "safehouse_half"));
      const paid = await tx.player.updateMany({ where: { id: me.id, money: { gte: fee } }, data: { money: { decrement: fee } } });
      if (paid.count !== 1) throw new Refuse(`Going in costs £${fee.toLocaleString("en-GB")}, and you don't have it on you.`);

      await tx.player.update({
        where: { id: me.id },
        data: {
          ...settled,
          safeDay: today,
          safeUsedMs: used,
          safeEnteredAt: new Date(now),
          safeUntil: new Date(now + left)
        }
      });
      return `The door locks behind you. You're safe for up to ${hm(left)}. Do anything in the game and you'll leave.`;
    });
    return NextResponse.json({ ok: true, message });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Safe house failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
