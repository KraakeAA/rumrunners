import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";
import { logAdmin } from "@/lib/adminlog";

// Staff only: the letters one player has sent to and received from other players, newest first, so moderators can
// look into reports of scams, threats or abuse. Letters from the game itself (the Bank, the Casino and so on) are left out.
// Moderators can read any ordinary player's letters; only admins can read an admin's. Every look is written to the
// staff activity log, so the head administrator can see who read whose letters and when.

const SHOWN = 100;

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const viewer = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { id: true, username: true } } }
  });
  const level = staffLevel(viewer);
  if (!viewer?.player || level < 2) return NextResponse.json({ error: "Staff only." }, { status: 403 });

  const params = new URL(req.url).searchParams;
  const name = (params.get("username") ?? "").trim();
  const withName = (params.get("with") ?? "").trim();
  if (!name) return NextResponse.json({ error: "Look a player up first." }, { status: 400 });

  const target = await prisma.player.findFirst({
    where: { username: { equals: name, mode: "insensitive" } },
    select: { id: true, username: true, user: { select: { isAdmin: true, staffRole: true } } }
  });
  if (!target) return NextResponse.json({ error: "No player with that name." }, { status: 404 });
  if (staffLevel(target.user) >= 3 && level < 3) {
    return NextResponse.json({ error: "Only admins can read an admin's letters." }, { status: 403 });
  }

  const other = withName
    ? await prisma.player.findFirst({ where: { username: { equals: withName, mode: "insensitive" } }, select: { id: true, username: true } })
    : null;
  if (withName && !other) return NextResponse.json({ error: `No player called ${withName}.` }, { status: 404 });

  const [received, sent] = await Promise.all([
    prisma.message.findMany({
      where: { toId: target.id, ...(other ? { fromName: { equals: other.username, mode: "insensitive" as const } } : {}) },
      orderBy: { createdAt: "desc" },
      take: SHOWN * 2,
      select: { id: true, fromName: true, subject: true, body: true, readAt: true, senderHidden: true, createdAt: true }
    }),
    prisma.message.findMany({
      where: { fromName: target.username, ...(other ? { toId: other.id } : {}) },
      orderBy: { createdAt: "desc" },
      take: SHOWN,
      select: { id: true, subject: true, body: true, readAt: true, senderHidden: true, createdAt: true, to: { select: { username: true } } }
    })
  ]);

  // Only letters from real players count: a sender's name must belong to a player, now or in a past life.
  const senders = [...new Set(received.map((m) => m.fromName))];
  const [livePlayers, pastLives] = senders.length
    ? await Promise.all([
        prisma.player.findMany({ where: { username: { in: senders } }, select: { username: true } }),
        prisma.pastLife.findMany({ where: { username: { in: senders } }, select: { username: true } })
      ])
    : [[], []];
  const players = new Set([...livePlayers, ...pastLives].map((p) => p.username));

  const letters = [
    ...received
      .filter((m) => players.has(m.fromName))
      .map((m) => ({
        id: m.id,
        at: m.createdAt.toISOString(),
        from: m.fromName,
        to: target.username,
        subject: m.subject,
        body: m.body,
        read: m.readAt !== null,
        senderDeleted: m.senderHidden
      })),
    ...sent.map((m) => ({
      id: m.id,
      at: m.createdAt.toISOString(),
      from: target.username,
      to: m.to.username,
      subject: m.subject,
      body: m.body,
      read: m.readAt !== null,
      senderDeleted: m.senderHidden
    }))
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, SHOWN);

  await logAdmin(
    viewer.player.id,
    viewer.player.username,
    "viewletters",
    target.username,
    other ? `Read the letters between ${target.username} and ${other.username}.` : `Read ${target.username}'s letters.`
  );

  return NextResponse.json({ letters }, { headers: { "Cache-Control": "no-store" } });
}
