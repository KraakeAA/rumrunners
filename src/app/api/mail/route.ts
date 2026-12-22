import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { BANNED_MESSAGE, hasBannedWord } from "@/lib/filter";
import { npcMaybeReply } from "@/lib/npc";
import { denyIfUnverified } from "@/lib/verified";
import { presenceState } from "@/lib/presence";

export async function GET() {
  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });

  if (!me) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  // Letters dated in the future (replies still on their way) are not shown yet.
  const rows = await prisma.message.findMany({
    where: { toId: me.id, createdAt: { lte: new Date() } },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  // Letters you have sent: they sit in the other player's mailbox, so they are read from there.
  // Letters the game wrote in your name for an organised crime job are not part of a conversation.
  const sentRows = await prisma.message.findMany({
    where: { fromName: me.username, senderHidden: false, ocId: null, toId: { not: me.id }, createdAt: { lte: new Date() } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, body: true, createdAt: true, readAt: true, to: { select: { username: true } } }
  });

  const blocks = await prisma.mailBlock.findMany({
    where: { blockerId: me.id },
    orderBy: { createdAt: "desc" },
    select: { blocked: { select: { username: true } } }
  });

  // Which senders are real players (their name links to a profile). Crews and the game itself are not.
  const senderNames = [...new Set(rows.map((m) => m.fromName))];
  const senders = senderNames.length
    ? await prisma.player.findMany({ where: { username: { in: senderNames } }, select: { username: true } })
    : [];
  const isPlayer = new Set(senders.map((p) => p.username));

  // Who you are writing to that is playing right now (an admin who has gone incognito is never shown).
  const partnerNames = [...new Set([...senderNames, ...sentRows.map((m) => m.to.username)])];
  const partners = partnerNames.length
    ? await prisma.player.findMany({
        where: { username: { in: partnerNames }, incognito: false },
        select: { username: true, updatedAt: true, lastActive: true }
      })
    : [];
  const nowMs = Date.now();
  const online = partners.filter((p) => presenceState(p.updatedAt, p.lastActive, nowMs) === "online").map((p) => p.username);

  return NextResponse.json({
    blocked: blocks.map((b) => b.blocked.username),
    online,
    sent: sentRows.map((m) => ({
      id: m.id,
      to: m.to.username,
      body: m.body,
      read: m.readAt !== null,
      createdAt: m.createdAt.toISOString()
    })),
    messages: rows.map((m) => ({
      id: m.id,
      from: m.fromName,
      fromPlayer: isPlayer.has(m.fromName),
      subject: m.subject,
      body: m.body,
      ocId: m.ocId,
      read: m.readAt !== null,
      createdAt: m.createdAt.toISOString()
    }))
  });
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const me = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, username: true }
  });

  if (!me) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const id = String(body.id ?? "");

  if (body.action === "send") {
    const unverified = await denyIfUnverified(userId);
    if (unverified) return unverified;
    const name = String(body.to ?? "").trim();
    // Name tags are for letters the game writes. A player's own "[[" is broken up so it can never act as one.
    const text = String(body.body ?? "").trim().replace(/\[\[/g, "[ [");

    if (!name) {
      return NextResponse.json({ error: "Type the name of the player to write to." }, { status: 400 });
    }
    if (!text) {
      return NextResponse.json({ error: "Write something in the message first." }, { status: 400 });
    }
        if (text.length > 2000) {
      return NextResponse.json({ error: "Messages can be up to 2,000 characters." }, { status: 400 });
    }

    if (hasBannedWord(text)) {
      return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });
    }

    const target = await prisma.player.findFirst({
      where: { username: { equals: name, mode: "insensitive" } },
      select: { id: true, username: true, isNpc: true }
    });

    if (!target) {
      return NextResponse.json({ error: "There is no player with that name." }, { status: 404 });
    }
    if (target.id === me.id) {
      return NextResponse.json({ error: "You can't send a message to yourself." }, { status: 400 });
    }

    // A player who has blocked you does not receive your letters.
    const blocked = await prisma.mailBlock.findUnique({
      where: { blockerId_blockedId: { blockerId: target.id, blockedId: me.id } },
      select: { id: true }
    });
    if (blocked) {
      return NextResponse.json({ error: `${target.username} is not accepting messages from you.` }, { status: 403 });
    }

    // Stop floods: no more than 10 letters a minute.
    const recent = await prisma.message.count({
      where: { fromName: me.username, createdAt: { gt: new Date(Date.now() - 60_000) } }
    });
    if (recent >= 10) {
      return NextResponse.json({ error: "Slow down. Try again in a minute." }, { status: 429 });
    }

    const firstLine = text.split("\n")[0];
    await prisma.message.create({
      data: {
        toId: target.id,
        fromName: me.username,
        subject: firstLine.length > 40 ? firstLine.slice(0, 40) + "…" : firstLine,
        body: text
      }
    });

    // Runs in the background so the sender isn't kept waiting.
    if (target.isNpc) void npcMaybeReply(target.username, me.id, text).catch(() => {});

    return NextResponse.json({ ok: true, message: `Message sent to ${target.username}.` });
  }

  if (body.action === "block") {
    // Block by the name on a letter. Only letters in your own mailbox can be used.
    let name = String(body.name ?? "").trim();
    if (id) {
      const m = await prisma.message.findFirst({ where: { id, toId: me.id }, select: { fromName: true } });
      if (m) name = m.fromName;
    }
    if (!name) {
      return NextResponse.json({ error: "Choose a player to block." }, { status: 400 });
    }
    const target = await prisma.player.findFirst({
      where: { username: { equals: name, mode: "insensitive" } },
      select: { id: true, username: true }
    });
    if (!target) {
      return NextResponse.json({ error: "There is no player with that name." }, { status: 404 });
    }
    if (target.id === me.id) {
      return NextResponse.json({ error: "You can't block yourself." }, { status: 400 });
    }
    await prisma.mailBlock.upsert({
      where: { blockerId_blockedId: { blockerId: me.id, blockedId: target.id } },
      create: { blockerId: me.id, blockedId: target.id },
      update: {}
    });
    return NextResponse.json({ ok: true, message: `${target.username} can no longer send you messages.` });
  }

  if (body.action === "unblock") {
    const name = String(body.name ?? "").trim();
    const target = await prisma.player.findFirst({
      where: { username: { equals: name, mode: "insensitive" } },
      select: { id: true }
    });
    if (target) {
      await prisma.mailBlock.deleteMany({ where: { blockerId: me.id, blockedId: target.id } });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "read") {
    await prisma.message.updateMany({
      where: { id, toId: me.id, readAt: null },
      data: { readAt: new Date() }
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "readAll") {
    await prisma.message.updateMany({
      where: { toId: me.id, readAt: null },
      data: { readAt: new Date() }
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete") {
    await prisma.message.deleteMany({ where: { id, toId: me.id } });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "deleteMany") {
    const ids = Array.isArray(body.ids) ? body.ids.map(String).slice(0, 200) : [];
    if (ids.length > 0) await prisma.message.deleteMany({ where: { id: { in: ids }, toId: me.id } });
    return NextResponse.json({ ok: true });
  }

  // Delete whole conversations: everything they sent you goes, and your side of it is hidden.
  if (body.action === "deleteThreads") {
    const names = Array.isArray(body.names) ? body.names.map(String).slice(0, 100) : [];
    for (const n of names) {
      await prisma.message.deleteMany({ where: { toId: me.id, fromName: n } });
      await prisma.message.updateMany({
        where: { fromName: me.username, to: { username: n } },
        data: { senderHidden: true }
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "deleteAll") {
    await prisma.message.deleteMany({ where: { toId: me.id } });
    await prisma.message.updateMany({ where: { fromName: me.username }, data: { senderHidden: true } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
