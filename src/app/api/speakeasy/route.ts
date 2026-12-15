import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { levelOf } from "@/lib/training";
import { energyAfterRegen, maxEnergyFor } from "@/lib/game";
import { regenHealth } from "@/lib/whack";
import { jailRemaining } from "@/lib/jail";
import { boozeByKey, upcomingSpikes } from "@/lib/booze";
import { smokeByKey, smokeSpikeInHour } from "@/lib/smokes";
import {
  CLOSED_TEXT,
  DRINKS,
  SPEAKEASY_OPEN,
  TIP_KEY,
  TIP_PRICE,
  TIP_WAIT_MIN,
  barKey,
  barWaitLeft,
  boostLeft,
  drinkByKey,
  drinkPrice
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

// What the page needs: your cash, the drinks with today's prices and waits, and any boosts running.
async function view(playerId: string) {
  const p = await prisma.player.findUnique({
    where: { id: playerId },
    select: { money: true, rankLevel: true, currentCity: true, suppliesUsedAt: true }
  });
  if (!p) return null;
  const now = Date.now();
  return {
    open: SPEAKEASY_OPEN,
    closedText: CLOSED_TEXT,
    city: p.currentCity,
    money: p.money,
    drinks: DRINKS.map((d) => ({
      key: d.key,
      name: d.name,
      line: d.line,
      note: d.note,
      price: drinkPrice(d.price, p.rankLevel),
      waitMin: d.waitMin,
      waitLeft: barWaitLeft(p.suppliesUsedAt, d.key, d.waitMin, now)
    })),
    tip: {
      price: drinkPrice(TIP_PRICE, p.rankLevel),
      waitLeft: barWaitLeft(p.suppliesUsedAt, TIP_KEY, TIP_WAIT_MIN, now)
    },
    boosts: {
      pay: boostLeft(p.suppliesUsedAt, "pay", now),
      xp: boostLeft(p.suppliesUsedAt, "xp", now)
    }
  };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  return NextResponse.json(await view(me.id));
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

  // The bar is shut while the drinks are being changed.
  if (!SPEAKEASY_OPEN) return NextResponse.json({ error: CLOSED_TEXT }, { status: 400 });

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
        const price = drinkPrice(TIP_PRICE, p.rankLevel);
        if (p.money < price) throw new Error("BROKE");
        text = await gossip(p.id, p.currentCity, now.getTime());
        data.money = { decrement: price };
        data.suppliesUsedAt = { ...prev, [barKey(TIP_KEY)]: now.toISOString() };
        await tx.player.update({ where: { id: p.id }, data });
        return { text, energy: null as number | null };
      }

      if (action !== "drink") throw new Error("BAD_ACTION");
      const d = drinkByKey(key);
      if (!d) throw new Error("NO_DRINK");
      const wait = barWaitLeft(p.suppliesUsedAt, d.key, d.waitMin, now.getTime());
      if (wait > 0) throw new Error(`WAIT:${wait}`);
      const price = drinkPrice(d.price, p.rankLevel);
      if (p.money < price) throw new Error("BROKE");

      let energyNow: number | null = null;
      const e = d.effect;
      if (e.kind === "health") {
        const h = regenHealth(p.health, p.healthAt, now.getTime());
        if (h.health >= 100) throw new Error("HEALTH_FULL");
        const health = Math.min(100, h.health + e.amount);
        data.health = health;
        data.healthAt = health >= 100 ? null : h.healthAt ?? now;
        text = `+${health - h.health} health.`;
      } else if (e.kind === "energy" || e.kind === "moonshine") {
        const max = maxEnergyFor(p.rankLevel);
        const regen = energyAfterRegen(p.energy, max, p.lastEnergyAt, now, levelOf(p.staminaPts));
        if (regen.energy >= max) throw new Error("ENERGY_FULL");
        const energy = Math.min(max, regen.energy + Math.round(max * e.share));
        data.energy = energy;
        data.maxEnergy = max;
        data.lastEnergyAt = energy >= max ? now : regen.lastEnergyAt;
        energyNow = energy;
        text = `+${(energy - regen.energy).toLocaleString("en-GB")} energy.`;
        if (e.kind === "moonshine") {
          const h = regenHealth(p.health, p.healthAt, now.getTime());
          if (h.health <= e.hurt) throw new Error("TOO_WEAK");
          data.health = h.health - e.hurt;
          data.healthAt = h.healthAt ?? now;
          text += ` -${e.hurt} health. Rough stuff.`;
        }
      } else {
        text = e.kind === "pay" ? "Your crimes pay 15% more for the next 30 minutes." : "Your crimes give 15% more XP for the next 30 minutes.";
      }

      data.money = { decrement: price };
      data.suppliesUsedAt = { ...prev, [barKey(d.key)]: now.toISOString() };
      await tx.player.update({ where: { id: p.id }, data });
      return { text: `${d.line} ${text}`, energy: energyNow };
    });

    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    return NextResponse.json({ ok: true, message: result.text, energy: result.energy, ...(me ? await view(me.id) : {}) });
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
      HEALTH_FULL: "You're fit as a fiddle. Save it for when you need it.",
      ENERGY_FULL: "You're full of beans already. Come back when you're flagging.",
      TOO_WEAK: "You're in no state for moonshine. It'd finish you off.",
      NO_DRINK: "Eddie doesn't serve that.",
      BAD_ACTION: "Eddie doesn't follow.",
      NOT_FOUND: "Player not found."
    };
    if (errors[m]) return NextResponse.json({ error: errors[m] }, { status: 400 });
    console.error("Speakeasy failed:", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
