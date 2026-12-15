import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

const ONLINE_MS = 5 * 60 * 1000;

// A short letter in the other player's mailbox, so they know without having to look.
async function tell(toId: string, fromName: string, subject: string, body: string) {
  await prisma.message.create({ data: { toId, fromName, subject, body } }).catch(() => {});
}

async function me() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  return prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });
}

// Your friends, and the requests waiting for you.
export async function GET() {
  const player = await me();
  if (!player) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const links = await prisma.friend.findMany({
    where: { OR: [{ fromId: player.id }, { toId: player.id }] },
    include: {
      from: { select: { id: true, username: true, health: true, updatedAt: true } },
      to: { select: { id: true, username: true, health: true, updatedAt: true } }
    },
    orderBy: { createdAt: "asc" }
  });

  const now = Date.now();
  const friends: { username: string; dead: boolean; online: boolean }[] = [];
  const pending: { username: string }[] = [];
  const sent: { username: string }[] = [];
  for (const l of links) {
    const other = l.fromId === player.id ? l.to : l.from;
    if (l.accepted) {
      friends.push({
        username: other.username,
        dead: other.health <= 0,
        online: now - other.updatedAt.getTime() < ONLINE_MS
      });
    } else if (l.toId === player.id) {
      pending.push({ username: other.username });
    } else if (l.fromId === player.id) {
      sent.push({ username: other.username });
    }
  }
  friends.sort((a, b) => a.username.localeCompare(b.username));
  return NextResponse.json({ friends, pending, sent });
}

export async function POST(req: Request) {
  const player = await me();
  if (!player) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  const find = (name: string) =>
    prisma.player.findFirst({
      where: { username: { equals: name.trim(), mode: "insensitive" } },
      select: { id: true, username: true }
    });

  if (action === "add") {
    const other = await find(String(body.username ?? ""));
    if (!other) return NextResponse.json({ error: "No player has that name." }, { status: 404 });
    if (other.id === player.id) return NextResponse.json({ error: "You can't add yourself." }, { status: 400 });

    const existing = await prisma.friend.findFirst({
      where: {
        OR: [
          { fromId: player.id, toId: other.id },
          { fromId: other.id, toId: player.id }
        ]
      }
    });
    if (existing) {
      if (existing.accepted) return NextResponse.json({ error: "You are already friends." }, { status: 400 });
      if (existing.fromId === player.id) {
        return NextResponse.json({ error: "You have already sent them a request." }, { status: 400 });
      }
      // They had already asked you: adding them back accepts it.
      await prisma.friend.update({ where: { id: existing.id }, data: { accepted: true } });
      await tell(other.id, player.username, "Friend request accepted", `${player.username} has accepted your friend request. You can now chat in the Friends tab.`);
      return NextResponse.json({ ok: true });
    }
    await prisma.friend.create({ data: { fromId: player.id, toId: other.id } });
    await tell(
      other.id,
      player.username,
      "Friend request",
      `${player.username} has invited you to be their friend. Accept or decline right here, or in the Friends tab on your profile.`
    );
    return NextResponse.json({ ok: true, message: `Friend request sent to ${other.username}.` });
  }

  if (action === "accept" || action === "decline") {
    const other = await find(String(body.username ?? ""));
    if (!other) return NextResponse.json({ error: "No player has that name." }, { status: 404 });
    const link = await prisma.friend.findFirst({ where: { fromId: other.id, toId: player.id, accepted: false } });
    if (!link) return NextResponse.json({ error: "That request is no longer there." }, { status: 404 });
    if (action === "accept") {
      await prisma.friend.update({ where: { id: link.id }, data: { accepted: true } });
      await tell(other.id, player.username, "Friend request accepted", `${player.username} has accepted your friend request. You can now chat in the Friends tab.`);
    } else await prisma.friend.delete({ where: { id: link.id } });
    return NextResponse.json({ ok: true });
  }

  if (action === "remove") {
    const names: string[] = Array.isArray(body.usernames) ? body.usernames.map(String).slice(0, 100) : [];
    if (names.length === 0) return NextResponse.json({ error: "Tick a friend first." }, { status: 400 });
    const others = await prisma.player.findMany({
      where: { username: { in: names } },
      select: { id: true }
    });
    const ids = others.map((o) => o.id);
    await prisma.friend.deleteMany({
      where: {
        OR: [
          { fromId: player.id, toId: { in: ids } },
          { toId: player.id, fromId: { in: ids } }
        ]
      }
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
