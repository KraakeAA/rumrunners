import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { maxEnergyFor } from "@/lib/game";
import {
  BULLET_PACK,
  CASH_PER_ORNAMENT,
  ENERGY_REFILL_COST,
  DAILY_SPAWNS,
  MIN_GAP_MS,
  SCREEN_CHANCE,
  ORNAMENT_KINDS,
  ORNAMENT_LIFE_MS,
  christmasOn,
  storeOpen,
  type OrnamentKind
} from "@/christmas/config";

type Tx = Prisma.TransactionClient;

function rollKind(): OrnamentKind {
  let r = Math.random() * 100;
  for (const k of Object.keys(ORNAMENT_KINDS) as OrnamentKind[]) {
    r -= ORNAMENT_KINDS[k].weight;
    if (r < 0) return k;
  }
  return "blue";
}

function view(row: { count: number; ever: number; kind: string | null; expiresAt: Date | null }, now: number) {
  const hanging = row.kind && row.expiresAt && row.expiresAt.getTime() > now && row.kind in ORNAMENT_KINDS;
  const kind = row.kind as OrnamentKind;
  return {
    on: true,
    count: row.count,
    ever: row.ever,
    spawn: hanging
      ? { kind, name: ORNAMENT_KINDS[kind].name, value: ORNAMENT_KINDS[kind].value, msLeft: row.expiresAt!.getTime() - now }
      : null
  };
}

// The player's own row, made if it does not exist yet.
async function rowFor(tx: Tx, playerId: string) {
  return tx.ornament.upsert({ where: { playerId }, update: {}, create: { playerId } });
}

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const now = Date.now();
  if (!storeOpen(now)) return NextResponse.json({ on: false, count: 0, ever: 0, spawn: null });
  // ?screen=1 means the player has just opened a new screen, so an ornament may turn up.
  const newScreen = new URL(req.url).searchParams.get("screen") === "1";

  try {
    const player = await prisma.player.findUnique({ where: { userId }, select: { id: true, health: true } });
    if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    const quick = await prisma.ornament.findUnique({ where: { playerId: player.id } });
    const hanging = Boolean(quick?.kind && quick.expiresAt && quick.expiresAt.getTime() > now);
    const spaced = !quick?.lastAt || now - quick.lastAt.getTime() >= MIN_GAP_MS;
    const wanted = newScreen && christmasOn(now) && player.health > 0 && !hanging && spaced && Math.random() < SCREEN_CHANCE;
    if (!wanted) {
      const row = quick ?? { count: 0, ever: 0, kind: null, expiresAt: null };
      const shown = view(row, now);
      return NextResponse.json(christmasOn(now) && player.health > 0 ? shown : { ...shown, spawn: null }, { headers: { "Cache-Control": "no-store" } });
    }

    const today = new Date(now).toISOString().slice(0, 10);
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const row = await rowFor(tx, player.id);
      const t = Date.now();
      if (row.kind && row.expiresAt && row.expiresAt.getTime() > t) return row;
      if (row.lastAt && t - row.lastAt.getTime() < MIN_GAP_MS) return row;
      const used = row.day === today ? row.dayCount : 0;
      if (used >= DAILY_SPAWNS) return row;
      return tx.ornament.update({
        where: { playerId: player.id },
        data: { kind: rollKind(), expiresAt: new Date(t + ORNAMENT_LIFE_MS), lastAt: new Date(t), day: today, dayCount: used + 1 }
      });
    });
    return NextResponse.json(view(result, Date.now()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Ornament check failed:", error);
    return NextResponse.json({ error: "Could not check for ornaments." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const dead = await denyIfDead();
  if (dead) return dead;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? "");

  try {
    const done = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId } });
      if (!player) throw new Error("Player not found.");
      const row = await rowFor(tx, player.id);
      const now = Date.now();

      if (action === "collect") {
        if (!christmasOn(now) || !storeOpen(now)) throw new Error("The Christmas event is over.");
        // A couple of seconds of grace for a slow connection.
        if (!row.kind || !row.expiresAt || row.expiresAt.getTime() + 3000 < now || !(row.kind in ORNAMENT_KINDS)) {
          throw new Error("Too late, it has gone.");
        }
        const gained = ORNAMENT_KINDS[row.kind as OrnamentKind].value;
        const next = await tx.ornament.update({
          where: { playerId: player.id },
          data: { count: { increment: gained }, ever: { increment: gained }, kind: null, expiresAt: null }
        });
        return { count: next.count, gained };
      }

      if (action === "trade") {
        if (!storeOpen(now)) throw new Error("The Ornament Store is closed.");
        const item = String(body?.item ?? "");
        const qty = Number(body?.qty ?? 1);
        if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1_000_000) throw new Error("Enter a whole number of at least 1.");

        let cost = 0;
        const data: Prisma.PlayerUpdateInput = {};
        if (item === "cash") {
          cost = qty;
          data.money = { increment: qty * CASH_PER_ORNAMENT };
        } else if (item === "energy") {
          if (qty !== 1) throw new Error("One refill at a time.");
          const max = maxEnergyFor(player.rankLevel);
          if (player.energy >= max) throw new Error("Your energy is already full.");
          cost = ENERGY_REFILL_COST;
          data.energy = max;
          data.maxEnergy = max;
          data.lastEnergyAt = new Date();
        } else if (item === "bullets") {
          if (qty > 1000) throw new Error("That is too many packs at once.");
          cost = qty * BULLET_PACK.cost;
          data.bullets = { increment: qty * BULLET_PACK.bullets };
        } else {
          throw new Error("Unknown item.");
        }

        const paid = await tx.ornament.updateMany({
          where: { playerId: player.id, count: { gte: cost } },
          data: { count: { decrement: cost } }
        });
        if (paid.count !== 1) throw new Error("You do not have enough ornaments.");
        const after = await tx.player.update({ where: { id: player.id }, data });
        const left = await tx.ornament.findUnique({ where: { playerId: player.id } });
        return { count: left?.count ?? 0, money: after.money, energy: after.energy, bullets: after.bullets, spent: cost };
      }

      throw new Error("Unknown action.");
    });
    return NextResponse.json({ ok: true, ...done });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Something went wrong." }, { status: 400 });
  }
}
