import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// Keno numbers kept on the account: up to 12 saved sets, plus the last 10 numbers played.
// Stored on the player (kenoSets), so they are there on any phone or computer, and in the Home Screen app as well as Safari.

type Stored = { sets: number[][]; last: number[] };

// A valid set: 10 different whole numbers from 1 to 80, sorted.
function cleanSet(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== 10) return null;
  const nums = raw.map(Number);
  if (nums.some((x) => !Number.isInteger(x) || x < 1 || x > 80)) return null;
  if (new Set(nums).size !== 10) return null;
  return [...nums].sort((a, b) => a - b);
}

function read(raw: unknown): Stored {
  const o = (raw && typeof raw === "object" ? raw : {}) as { sets?: unknown; last?: unknown };
  const sets: number[][] = [];
  if (Array.isArray(o.sets)) {
    for (const s of o.sets) {
      const c = cleanSet(s);
      if (c && !sets.some((x) => x.join(",") === c.join(","))) sets.push(c);
      if (sets.length >= 12) break;
    }
  }
  return { sets, last: cleanSet(o.last) ?? [] };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ sets: [], last: [] });
  const p = await prisma.player.findUnique({ where: { userId }, select: { kenoSets: true } });
  return NextResponse.json({ ...read(p?.kenoSets), saved: p?.kenoSets != null }, { headers: { "Cache-Control": "no-store" } });
}

// Body: { sets?: number[][], last?: number[] }. Whatever is sent replaces what is kept; anything left out stays as it was.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { sets?: unknown; last?: unknown } | null;
  if (!body) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const p = await prisma.player.findUnique({ where: { userId }, select: { id: true, kenoSets: true } });
  if (!p) return NextResponse.json({ error: "No player." }, { status: 404 });
  const cur = read(p.kenoSets);
  const next: Stored = {
    sets: body.sets !== undefined ? read({ sets: body.sets }).sets : cur.sets,
    last: body.last !== undefined ? cleanSet(body.last) ?? cur.last : cur.last
  };
  await prisma.player.update({ where: { id: p.id }, data: { kenoSets: next } });
  return NextResponse.json({ ok: true, ...next });
}
