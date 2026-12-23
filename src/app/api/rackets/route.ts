import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayerId } from "@/lib/lock";
import { isAdminUser } from "@/lib/admin-bypass";
import { jailRemaining } from "@/lib/jail";
import { rankForLevel } from "@/lib/ranks";
import { RACKETS, RACKET_CAP_HOURS, influenceCapacity, nextCollectAt, racketProfit, racketRate } from "@/lib/rackets";
import { chaosCash } from "@/lib/chaos";

class Refuse extends Error {}

async function view(playerId: string) {
  const me = await prisma.player.findUnique({
    where: { id: playerId },
    select: { money: true, currentCity: true, rankLevel: true }
  });
  if (!me) return null;

  const now = new Date();
  const rows = await prisma.playerRacket.findMany({ where: { playerId }, orderBy: { startedAt: "asc" } });

  const active = rows.flatMap((r) => {
    const def = RACKETS.find((d) => d.key === r.key);
    if (!def) return [];
    return [
      {
        id: r.id,
        key: def.key,
        name: def.name,
        rate: racketRate(def, me.rankLevel),
        influence: def.influence,
        city: r.city,
        profit: racketProfit(racketRate(def, me.rankLevel), r.lastCollectAt, now),
        full: now.getTime() - r.lastCollectAt.getTime() >= RACKET_CAP_HOURS * 3_600_000,
        // Milliseconds until the next full hour of takings is added (the clock starts afresh when a racket is started).
        nextInMs: 3_600_000 - ((now.getTime() - r.lastCollectAt.getTime()) % 3_600_000)
      }
    ];
  });

  return {
    money: me.money,
    city: me.currentCity,
    capacity: influenceCapacity(me.rankLevel),
    used: active.reduce((n, a) => n + a.influence, 0),
    rackets: RACKETS.map((d) => ({
      key: d.key,
      name: d.name,
      note: d.note,
      rate: racketRate(d, me.rankLevel),
      influence: d.influence,
      locked: me.rankLevel < d.minRank,
      unlockRank: rankForLevel(d.minRank)
    })),
    active,
    cityProfit: active.filter((a) => a.city === me.currentCity).reduce((n, a) => n + a.profit, 0),
    totalProfit: active.reduce((n, a) => n + a.profit, 0)
  };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  return NextResponse.json(await view(me.id), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    const first = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!first) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    let message = "";

    await prisma.$transaction(async (tx) => {
      await lockPlayerId(tx, first.id);
      const me = await tx.player.findUnique({ where: { id: first.id } });
      if (!me) throw new Refuse("Player not found.");
      if (me.health <= 0) throw new Refuse("You are dead.");
      const now = new Date();
      const admin = await isAdminUser(userId, tx);
      if (!admin && jailRemaining(me.jailUntil, now) > 0) throw new Refuse("You can't do that from a prison cell.");

      const mine = await tx.playerRacket.findMany({ where: { playerId: me.id } });
      // What each racket pays an hour at this player's rank.
      const rateOf = (key: string) => {
        const d = RACKETS.find((x) => x.key === key);
        return d ? racketRate(d, me.rankLevel) : 0;
      };

      // Pays out one racket and moves its collection clock on. Returns what was paid.
      async function payOut(r: (typeof mine)[number]) {
        const amount = await chaosCash(racketProfit(rateOf(r.key), r.lastCollectAt, now));
        if (amount <= 0) return 0;
        await tx.playerRacket.update({ where: { id: r.id }, data: { lastCollectAt: nextCollectAt(r.lastCollectAt, now) } });
        await tx.player.update({ where: { id: me!.id }, data: { money: { increment: amount } } });
        return amount;
      }

      if (action === "start") {
        const def = RACKETS.find((d) => d.key === String(body.key ?? ""));
        if (!def) throw new Refuse("Choose a racket.");
        if (me.rankLevel < def.minRank && !admin) throw new Refuse(`You need to be a ${rankForLevel(def.minRank)} for that.`);
        const used = mine.reduce((n, r) => n + (RACKETS.find((d) => d.key === r.key)?.influence ?? 0), 0);
        if (used + def.influence > influenceCapacity(me.rankLevel)) {
          throw new Refuse("You don't have enough Criminal Influence free. Shut down another racket first, or rank up.");
        }
        await tx.playerRacket.create({ data: { playerId: me.id, key: def.key, city: me.currentCity } });
        message = `${def.name} is up and running in ${me.currentCity}.`;
        return;
      }

      if (action === "collect") {
        const r = mine.find((x) => x.id === String(body.id ?? ""));
        if (!r) throw new Refuse("You don't run that racket.");
        if (r.city !== me.currentCity) throw new Refuse(`You have to be in ${r.city} to collect from that racket.`);
        const paid = await payOut(r);
        message = paid > 0 ? `You collected £${paid.toLocaleString("en-GB")}.` : "Nothing has built up yet. Takings add up every full hour.";
        return;
      }

      if (action === "collectAll") {
        let paid = 0;
        for (const r of mine.filter((x) => x.city === me.currentCity)) paid += await payOut(r);
        message = paid > 0 ? `You collected £${paid.toLocaleString("en-GB")} from your rackets in ${me.currentCity}.` : `Nothing to collect in ${me.currentCity} yet.`;
        return;
      }

      if (action === "stop") {
        const r = mine.find((x) => x.id === String(body.id ?? ""));
        if (!r) throw new Refuse("You don't run that racket.");
        const waiting = racketProfit(rateOf(r.key), r.lastCollectAt, now);
        if (waiting > 0 && r.city !== me.currentCity) {
          throw new Refuse(`Takings are waiting in ${r.city}. Go there and collect before you shut it down.`);
        }
        const paid = await payOut(r);
        await tx.playerRacket.delete({ where: { id: r.id } });
        const def = RACKETS.find((d) => d.key === r.key);
        message = `${def?.name ?? "The racket"} is shut down.${paid > 0 ? ` You collected £${paid.toLocaleString("en-GB")}.` : ""}`;
        return;
      }

      throw new Refuse("Unknown action.");
    });

    const after = await view(first.id);
    return NextResponse.json({ ...after, message });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Rackets failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
