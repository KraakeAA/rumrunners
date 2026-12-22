import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";

// The small extras around the chat in the app: who is online, the pinned line, and who is typing right now.
// Typing is kept in memory only (it lasts a few seconds), so it resets on a deploy and costs the database nothing.

const ONLINE_MS = 5 * 60 * 1000;
const TYPING_MS = 4_000;
const PIN_KEY = "chatPinned";
const PIN_MAX = 140;

type TypingStore = Map<string, Map<string, number>>;
const g = globalThis as unknown as { __rrTyping?: TypingStore };
const store: TypingStore = g.__rrTyping ?? (g.__rrTyping = new Map());

// One room for everyone, one per crew, one per pair of friends.
function roomOf(channel: string, myName: string, other: string, crewId: string | null): string | null {
  if (channel === "crew") return crewId ? `c:${crewId}` : null;
  if (channel === "friends") {
    const a = myName.toLowerCase();
    const b = other.trim().toLowerCase();
    if (!b) return null;
    return `f:${a < b ? a : b}:${a < b ? b : a}`;
  }
  return "g";
}

async function me(userId: string) {
  return prisma.player.findUnique({
    where: { userId },
    select: { id: true, username: true, incognito: true, crewId: true, user: { select: { isAdmin: true, staffRole: true } } }
  });
}

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await me(userId);
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const params = new URL(req.url).searchParams;
  const channel = params.get("channel") ?? "global";
  const room = roomOf(channel, player.username, params.get("with") ?? "", player.crewId);

  const typing: string[] = [];
  if (room) {
    const now = Date.now();
    const people = store.get(room);
    if (people) {
      for (const [name, at] of people) {
        if (now - at > TYPING_MS) people.delete(name);
        else if (name.toLowerCase() !== player.username.toLowerCase()) typing.push(name);
      }
      if (people.size === 0) store.delete(room);
    }
  }

  // The quick poll only wants who is typing, which is held in memory, so the database is left alone.
  if (params.get("light") === "1") return NextResponse.json({ typing }, { headers: { "Cache-Control": "no-store" } });

  const since = new Date(Date.now() - ONLINE_MS);
  const where = { updatedAt: { gte: since }, incognito: false, health: { gt: 0 } };
  const [count, rows, pin] = await Promise.all([
    prisma.player.count({ where }),
    prisma.player.findMany({ where, orderBy: { updatedAt: "desc" }, take: 12, select: { username: true } }),
    prisma.setting.findUnique({ where: { key: PIN_KEY } })
  ]);

  return NextResponse.json(
    { online: { count, people: rows.map((r) => r.username) }, pinned: pin?.value ?? "", typing },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await me(userId);
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const body = await req.json().catch(() => ({}));

  if (body?.action === "typing") {
    // Staff in incognito are never shown as typing.
    if (player.incognito) return NextResponse.json({ ok: true });
    const channel = typeof body.channel === "string" ? body.channel : "global";
    const room = roomOf(channel, player.username, typeof body.with === "string" ? body.with : "", player.crewId);
    if (!room) return NextResponse.json({ ok: true });
    const people = store.get(room) ?? new Map<string, number>();
    people.set(player.username, Date.now());
    store.set(room, people);
    return NextResponse.json({ ok: true });
  }

  if (body?.action === "stop") {
    const channel = typeof body.channel === "string" ? body.channel : "global";
    const room = roomOf(channel, player.username, typeof body.with === "string" ? body.with : "", player.crewId);
    if (room) store.get(room)?.delete(player.username);
    return NextResponse.json({ ok: true });
  }

  if (body?.action === "pin") {
    if (staffLevel(player.user) < 2) return NextResponse.json({ error: "Only staff can pin a line." }, { status: 403 });
    const text = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim().slice(0, PIN_MAX) : "";
    if (text) {
      await prisma.setting.upsert({ where: { key: PIN_KEY }, update: { value: text }, create: { key: PIN_KEY, value: text } });
    } else {
      await prisma.setting.deleteMany({ where: { key: PIN_KEY } });
    }
    return NextResponse.json({ ok: true, pinned: text });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
