import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { jailRemaining } from "@/lib/jail";
import { boozeByKey, upcomingSpikes } from "@/lib/booze";
import { smokeByKey, smokeSpikeInHour } from "@/lib/smokes";
import {
  CLOSED_TEXT,
  DRINKS,
  HOURS_TEXT,
  SHUT_TEXT,
  SPEAKEASY_OPEN,
  TIP_KEY,
  TIP_PRICE,
  TIP_WAIT_MIN,
  barChangeIn,
  barKey,
  barOpenNow,
  barWaitLeft,
  drinkBoostLeft,
  cashPrice,
  drinkByKey,
  drinkPrice,
  safeZone
} from "@/lib/speakeasy";

const HOUR = 3_600_000;

// "in 12 minutes", "in 1 hour 5 minutes", "right now"
function whenText(at: number, now: number): string {
  const mins = Math.round((at - now) / 60_000);
  if (mins <= 0) return "right now";
  if (mins < 60) return `in ${mins} minute${mins === 1 ? "" : "s"}`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `in ${h} hour${h === 1 ? "" : "s"}${m ? ` ${m} minute${m === 1 ? "" : "s"}` : ""}`;
}

// The player's timezone, sent by their browser, so the bar keeps their local evening hours.
const zoneOf = (req: Request) => safeZone(req.headers.get("x-time-zone"));

// What the page needs: opening hours, your cash, the drinks with today's prices and waits, and any boosts running.
async function view(playerId: string, tz: string) {
  const p = await prisma.player.findUnique({
    where: { id: playerId },
    select: { money: true, gold: true, rankLevel: true, currentCity: true, suppliesUsedAt: true }
  });
  if (!p) return null;
  const now = Date.now();
  const open = barOpenNow(now, tz);
  return {
    open,
    closedText: SPEAKEASY_OPEN ? SHUT_TEXT : CLOSED_TEXT,
    hoursText: HOURS_TEXT,
    changeIn: SPEAKEASY_OPEN ? barChangeIn(now, tz) : 0,
    city: p.currentCity,
    money: p.money,
    gold: p.gold,
    drinks: DRINKS.map((d) => ({
      key: d.key,
      name: d.name,
      line: d.line,
      note: d.note,
      boostMin: d.boostMin,
      price: drinkPrice(d, p.rankLevel).amount,
      currency: drinkPrice(d, p.rankLevel).currency,
      waitMin: d.waitMin,
      waitLeft: barWaitLeft(p.suppliesUsedAt, d.key, d.waitMin, now),
      boostLeft: drinkBoostLeft(p.suppliesUsedAt, d, now)
    })),
    tip: {
      price: cashPrice(TIP_PRICE, p.rankLevel),
      waitLeft: barWaitLeft(p.suppliesUsedAt, TIP_KEY, TIP_WAIT_MIN, now)
    }
  };
}

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  return NextResponse.json(await view(me.id, zoneOf(req)));
}

// Eddie's word on the street. One of a few kinds of tip, picked at random.
async function gossip(meId: string, city: string, now: number): Promise<string> {
  const kinds = ["booze", "smokes", "seen", "crowd"];
  const order = kinds.sort(() => Math.random() - 0.5);
  for (const kind of order) {
    if (kind === "booze") {
      const next = upcomingSpikes(now, 2).find((s) => s.startsAt > now) ?? upcomingSpikes(now, 1)[0];
      const b = next ? boozeByKey(next.key) : undefined;
      if (next && b) return `Word is ${b.name} will be fetching double in ${next.city} ${whenText(next.startsAt, now)}. Have a few crates ready.`;
    }
    if (kind === "smokes") {
      const hour = Math.floor(now / HOUR);
      const s = [hour, hour + 1, hour + 2].map(smokeSpikeInHour).find((x) => x.startsAt > now);
      const sm = s ? smokeByKey(s.key) : undefined;
      if (s && sm) return `A fella from the docks says ${sm.name} will sell for double in ${s.city} ${whenText(s.startsAt, now)}.`;
    }
    if (kind === "seen") {
      // Someone real who has been about in the last hour: not you, not staff, not hiding, not dead.
      const around = await prisma.player.findMany({
        where: {
          id: { not: meId },
          health: { gt: 0 },
          incognito: false,
          lastActive: { gt: new Date(now - HOUR) },
          user: { isAdmin: false, staffRole: null }
        },
        select: { username: true, currentCity: true },
        take: 30
      });
      if (around.length > 0) {
        const who = around[Math.floor(Math.random() * around.length)];
        return `I heard ${who.username} was knocking about ${who.currentCity} not long ago. Didn't hear it from me.`;
      }
    }
    if (kind === "crowd") {
      const here = await prisma.player.count({
        where: { currentCity: city, health: { gt: 0 }, incognito: false, lastActive: { gt: new Date(now - 15 * 60_000) } }
      });
      if (here > 1) return `Busy town tonight. There's ${here} of you lot about in ${city} right now. Watch your back.`;
      return `Quiet in ${city} tonight. Hardly a soul about. Good night for business.`;
    }
  }
  return "Nothing worth knowing tonight, pal. Come back later.";
}

export async function POST(req: Request) {
  const dead = await denyIfDead();
  if (dead) return dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  // Eddie only serves in opening hours (and not at all while the master switch is off).
  if (!barOpenNow(Date.now(), zoneOf(req))) return NextResponse.json({ error: SPEAKEASY_OPEN ? SHUT_TEXT : CLOSED_TEXT }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const key = String(body.key ?? "");

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const p = await tx.player.findUnique({ where: { userId } });
      if (!p) throw new Error("NOT_FOUND");
      const now = new Date();
      if (jailRemaining(p.jailUntil, now) > 0) throw new Error("JAILED");

      const prev = (p.suppliesUsedAt && typeof p.suppliesUsedAt === "object" ? p.suppliesUsedAt : {}) as Record<string, string>;
      const data: Prisma.PlayerUpdateInput = {};
      let text = "";

      if (action === "tip") {
        const wait = barWaitLeft(p.suppliesUsedAt, TIP_KEY, TIP_WAIT_MIN, now.getTime());
        if (wait > 0) throw new Error(`WAIT:${wait}`);
        const price = cashPrice(TIP_PRICE, p.rankLevel);
        if (p.money < price) throw new Error("BROKE");
        text = await gossip(p.id, p.currentCity, now.getTime());
        data.money = { decrement: price };
        data.suppliesUsedAt = { ...prev, [barKey(TIP_KEY)]: now.toISOString() };
        await tx.player.update({ where: { id: p.id }, data });
        return { text };
      }

      if (action !== "drink") throw new Error("BAD_ACTION");
      const d = drinkByKey(key);
      if (!d) throw new Error("NO_DRINK");
      const wait = barWaitLeft(p.suppliesUsedAt, d.key, d.waitMin, now.getTime());
      if (wait > 0) throw new Error(`WAIT:${wait}`);
      const cost = drinkPrice(d, p.rankLevel);
      if (cost.currency === "gold" ? p.gold < cost.amount : p.money < cost.amount) throw new Error(cost.currency === "gold" ? "NO_GOLD" : "BROKE");

      // The boost starts now and is read by the part of the game it helps (see BoostKind in src/lib/speakeasy.ts).
      const lasts = d.boostMin >= 60 ? `${d.boostMin / 60} hour${d.boostMin === 60 ? "" : "s"}` : `${d.boostMin} minutes`;
      text = `${d.note} for the next ${lasts}.`;

      if (cost.currency === "gold") data.gold = { decrement: cost.amount };
      else data.money = { decrement: cost.amount };
      data.suppliesUsedAt = { ...prev, [barKey(d.key)]: now.toISOString() };
      await tx.player.update({ where: { id: p.id }, data });
      return { text: `${d.line} ${text}` };
    });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    return NextResponse.json({ ok: true, message: result.text, ...(me ? await view(me.id, zoneOf(req)) : {}) });
  } catch (err) {
    const m = err instanceof Error ? err.message : "";
    if (m.startsWith("WAIT:")) {
      const secs = Number(m.slice(5));
      const h = Math.floor(secs / 3600);
      const mins = Math.max(1, Math.ceil((secs % 3600) / 60));
      return NextResponse.json({ error: `Eddie shakes his head. "Not yet, pal." Try again in ${h > 0 ? `${h}h ` : ""}${mins}m.` }, { status: 400 });
    }
    const errors: Record<string, string> = {
      JAILED: "You can't get to the bar from a prison cell.",
      BROKE: "You haven't the cash for that, pal.",
      NO_GOLD: "That one's paid in gold, pal, and you're short.",
      NO_DRINK: "Eddie doesn't serve that.",
      BAD_ACTION: "Eddie doesn't follow.",
      NOT_FOUND: "Player not found."
    };
    if (errors[m]) return NextResponse.json({ error: errors[m] }, { status: 400 });
    console.error("Speakeasy failed:", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
