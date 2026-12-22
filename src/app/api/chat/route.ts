import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { denyIfDead } from "@/lib/alive";
import { denyIfUnverified } from "@/lib/verified";
import { BANNED_MESSAGE, hasBannedWord } from "@/lib/filter";
import { staffLevel } from "@/lib/staff";
import { tooMany } from "@/lib/ratelimit";
import { IMG_TAG } from "@/lib/imgtags";

const SHOWN = 60; // lines shown
const MAX_LEN = 300;
const KEEP_DAYS = 7;

// The reactions players can leave on a line.
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "👎"];

// A picture in a chat line, written out as words for the little reply preview.
const picWords = (body: string) => body.replace(new RegExp(IMG_TAG.source, "gi"), "📷 Picture").trim();

// Players who keep tripping the spam checks are muted for a short while. Kept in memory, so it resets on restart.
const MUTE_MS = 2 * 60_000;
const muted = new Map<string, number>();

// Returns why a line looks like spam, or "" if it looks fine.
function spamReason(text: string): string {
  if (/(.)\1{7,}/i.test(text)) return "Too many repeated letters.";
  const words = text.toLowerCase().split(" ");
  if (words.length >= 5) {
    const counts = new Map<string, number>();
    for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
    if (Math.max(...counts.values()) >= Math.ceil(words.length * 0.6)) return "Don't repeat the same word over and over.";
  }
  const letters = text.replace(/[^a-z]/gi, "");
  if (letters.length >= 12 && letters.replace(/[^A-Z]/g, "").length / letters.length > 0.7) return "Easy on the capitals.";
  if (/(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|co|uk|io|gg|ly|xyz|me|tv|ru)\b)/i.test(text)) return "Links aren't allowed in chat.";
  return "";
}

// The same line again, or nearly, so repeating it with a tweak doesn't get round the check.
const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");

// The key shared by the two players in a private chat.
const dmKeyOf = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

// The other player, if they are an accepted friend of this one.
async function friendNamed(myId: string, name: string) {
  const other = await prisma.player.findFirst({
    where: { username: { equals: name.trim(), mode: "insensitive" } },
    select: { id: true, username: true, health: true }
  });
  if (!other || other.id === myId) return null;
  const link = await prisma.friend.findFirst({
    where: { accepted: true, OR: [{ fromId: myId, toId: other.id }, { fromId: other.id, toId: myId }] },
    select: { id: true }
  });
  return link ? other : null;
}

async function who(userId: string) {
  const me = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, username: true, jailUntil: true, jailReason: true, crewId: true, crew: { select: { name: true } }, user: { select: { emailVerifiedAt: true, isAdmin: true, staffRole: true } } }
  });
  return me;
}

// The latest lines in the global chat, or (with ?channel=crew) in your own crew's private chat. Lines from players you have blocked are left out.
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const me = await who(userId);
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const staff = staffLevel(me.user);
  const params = new URL(req.url).searchParams;
  const isCrew = params.get("channel") === "crew";
  const isFriends = params.get("channel") === "friends";
  const canPostBase = Boolean(me.user.emailVerifiedAt) || staff >= 2;

  // Private chats with friends: with no name, the list of friends; with a name, the lines between the two of you.
  let dmKey: string | null = null;
  if (isFriends) {
    const withName = params.get("with") ?? "";
    if (!withName) {
      const links = await prisma.friend.findMany({
        where: { accepted: true, OR: [{ fromId: me.id }, { toId: me.id }] },
        include: {
          from: { select: { id: true, username: true, health: true, updatedAt: true } },
          to: { select: { id: true, username: true, health: true, updatedAt: true } }
        }
      });
      const others = links.map((l) => (l.fromId === me.id ? l.to : l.from));
      const keys = others.map((o) => dmKeyOf(me.id, o.id));
      const recent = keys.length
        ? await prisma.chatMessage.findMany({
            where: { dmKey: { in: keys } },
            orderBy: { createdAt: "desc" },
            take: 300,
            select: { dmKey: true, authorId: true, createdAt: true }
          })
        : [];
      const lastBy = new Map<string, { at: string; mine: boolean }>();
      for (const r of recent) if (r.dmKey && !lastBy.has(r.dmKey)) lastBy.set(r.dmKey, { at: r.createdAt.toISOString(), mine: r.authorId === me.id });
      const now = Date.now();
      const friends = others
        .map((o) => {
          const last = lastBy.get(dmKeyOf(me.id, o.id));
          return {
            username: o.username,
            dead: o.health <= 0,
            online: now - o.updatedAt.getTime() < 5 * 60 * 1000,
            last: last?.at ?? "",
            lastMine: last?.mine ?? false
          };
        })
        .sort((a, b) => (b.last || "").localeCompare(a.last || "") || a.username.localeCompare(b.username));
      return NextResponse.json({ canPost: canPostBase, staff, me: me.username, friends, messages: [] }, { headers: { "Cache-Control": "no-store, max-age=0" } });
    }
    const friend = await friendNamed(me.id, withName);
    if (!friend) {
      return NextResponse.json({ canPost: canPostBase, staff, me: me.username, noFriend: true, messages: [] }, { headers: { "Cache-Control": "no-store, max-age=0" } });
    }
    dmKey = dmKeyOf(me.id, friend.id);
  }

  // The crew chat is only ever read with your own crew's id. No crew, nothing to read, whoever you are.
  if (isCrew && !me.crewId) {
    return NextResponse.json(
      { canPost: canPostBase, staff, me: me.username, crewName: "", noCrew: true, messages: [] },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const blocks = await prisma.mailBlock.findMany({ where: { blockerId: me.id }, select: { blockedId: true } });
  const blockedIds = blocks.map((b) => b.blockedId);

  const rows = await prisma.chatMessage.findMany({
    where: {
      crewId: isCrew ? me.crewId : null,
      dmKey,
      ...(blockedIds.length ? { authorId: { notIn: blockedIds } } : {})
    },
    orderBy: { createdAt: "desc" },
    take: SHOWN,
    select: {
      id: true,
      body: true,
      reports: true,
      createdAt: true,
      replyTo: { select: { id: true, body: true, author: { select: { id: true, username: true } } } },
      author: { select: { id: true, username: true, rank: true, health: true, crew: { select: { name: true, color: true } }, user: { select: { isAdmin: true, staffRole: true } } } }
    }
  });

  // Reactions on the lines being shown: how many of each, and which one is yours. Blocked players' reactions are left out.
  const ids = rows.map((r) => r.id);
  const reactRows = ids.length
    ? await prisma.chatReaction.findMany({
        where: { messageId: { in: ids }, ...(blockedIds.length ? { playerId: { notIn: blockedIds } } : {}) },
        select: { messageId: true, playerId: true, emoji: true }
      })
    : [];
  const reactsBy = new Map<string, Map<string, { n: number; mine: boolean }>>();
  for (const r of reactRows) {
    const per = reactsBy.get(r.messageId) ?? new Map<string, { n: number; mine: boolean }>();
    const cur = per.get(r.emoji) ?? { n: 0, mine: false };
    cur.n += 1;
    if (r.playerId === me.id) cur.mine = true;
    per.set(r.emoji, cur);
    reactsBy.set(r.messageId, per);
  }

  return NextResponse.json(
    {
    canPost: canPostBase,
    staff,
    me: me.username,
    crewName: me.crew?.name ?? "",
    noCrew: !me.crewId,
    messages: rows
      .reverse()
      .map((m) => ({
        id: m.id,
        name: m.author.username,
        rank: m.author.rank,
        crew: m.author.crew?.name ?? "",
        crewColor: m.author.crew?.color ?? "",
        role: staffLevel(m.author.user) >= 3 ? "Admin" : staffLevel(m.author.user) === 2 ? "Mod" : "",
        body: m.body,
        mine: m.author.id === me.id,
        alive: m.author.health > 0,
        reply: m.replyTo
          ? blockedIds.includes(m.replyTo.author.id)
            ? { id: m.replyTo.id, name: "Blocked player", body: "", mine: false }
            : {
                id: m.replyTo.id,
                name: m.replyTo.author.username,
                body: (() => {
                                    const b = picWords(m.replyTo.body);
                  return b.length > 90 ? `${b.slice(0, 90)}…` : b;
                })(),
                mine: m.replyTo.author.id === me.id
              }
          : null,
        reports: staff >= 2 ? m.reports : 0,
        reacts: Array.from(reactsBy.get(m.id)?.entries() ?? []).map(([e, v]) => ({ e, n: v.n, mine: v.mine })),
        at: m.createdAt.toISOString()
      }))
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const me = await who(userId);
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const staff = staffLevel(me.user);
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  if (action === "send") {
    const unverified = await denyIfUnverified(userId);
    if (unverified) return unverified;

    // Players can chat from a prison cell too.

    // Muted for a bit after repeated spam. Staff are never held up.
    if (staff < 2) {
      const until = muted.get(me.id) ?? 0;
      if (until > Date.now()) {
        const secs = Math.ceil((until - Date.now()) / 1000);
        return NextResponse.json({ error: `You're muted from chat for spamming. Try again in ${secs}s.` }, { status: 429 });
      }
      muted.delete(me.id);
    }

    // One line every two seconds, and no more than six in twenty seconds.
    if (staff < 2 && (tooMany(`chat-gap:${me.id}`, 1, 2000) || tooMany(`chat-burst:${me.id}`, 6, 20_000))) {
      // Hammering the button counts as a strike too.
      if (tooMany(`chat-strike:${me.id}`, 5, 60_000)) muted.set(me.id, Date.now() + MUTE_MS);
      return NextResponse.json({ error: "Slow down." }, { status: 429 });
    }

    // A line can carry one picture, and only one of our own uploads (see /api/img), never a link to another site.
    // The picture is taken out first, so the words around it are checked on their own.
    const pics: string[] = [];
    const words = String(body.body ?? "").replace(new RegExp(IMG_TAG.source, "gi"), (_tag: string, id: string) => {
      pics.push(id);
      return " ";
    });
    if (pics.length > 1) return NextResponse.json({ error: "One picture per line." }, { status: 400 });
    if (pics.length === 1) {
      const pic = await prisma.userImage.findUnique({ where: { id: pics[0] }, select: { id: true } });
      if (!pic) return NextResponse.json({ error: "That picture has gone. Upload it again." }, { status: 400 });
    }

    // One line only. A player's own "[[" is broken up so it can never act as one of the game's name tags.
    const text = words.replace(/\s+/g, " ").trim().replace(/\[\[/g, "[ [");
    if (!text && pics.length === 0) return NextResponse.json({ error: "Type something first." }, { status: 400 });
    if (text.length > MAX_LEN) {
      return NextResponse.json({ error: `Chat lines can be up to ${MAX_LEN} characters.` }, { status: 400 });
    }
    if (hasBannedWord(text)) return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });

    if (staff < 2) {
      let reason = spamReason(text);
      if (!reason) {
        // Same (or near-same) line as one of their last few, in the last two minutes.
        const recent = await prisma.chatMessage.findMany({
          where: { authorId: me.id, createdAt: { gt: new Date(Date.now() - 2 * 60_000) } },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { body: true }
        });
        const mine = squash(text);
                if (mine && recent.some((r) => squash(r.body) === mine)) reason = "You just said that.";
      }
      if (reason) {
        if (tooMany(`chat-strike:${me.id}`, 5, 60_000)) muted.set(me.id, Date.now() + MUTE_MS);
        return NextResponse.json({ error: reason }, { status: 400 });
      }
    }

    // Which room the line goes to. The crew room needs a crew, and the line is stamped with yours.
    const toCrew = String(body.channel ?? "") === "crew";
    if (toCrew && !me.crewId) {
      return NextResponse.json({ error: "You need to be in a crew to use the crew chat." }, { status: 403 });
    }
    const room = toCrew ? me.crewId : null;

    // A private line to a friend: only accepted friends, and not if they have blocked you.
    let dmKey: string | null = null;
    if (String(body.channel ?? "") === "friends") {
      const friend = await friendNamed(me.id, String(body.with ?? ""));
      if (!friend) return NextResponse.json({ error: "You can only chat privately with a friend." }, { status: 403 });
      const blocked = await prisma.mailBlock.findFirst({ where: { blockerId: friend.id, blockedId: me.id }, select: { id: true } });
      if (blocked) return NextResponse.json({ error: "You can't message that player." }, { status: 403 });
      dmKey = dmKeyOf(me.id, friend.id);
    }

    // A reply points at an earlier line in the same room. If that line has gone, it is simply sent as a normal line.
    const replyId = String(body.replyTo ?? "");
    const replyTo = replyId
      ? await prisma.chatMessage.findFirst({ where: { id: replyId, crewId: room, dmKey }, select: { id: true } })
      : null;

    // Keep a running total of lines sent, so deleting or clearing out lines never lowers it. Lines already in the table when this was added are counted in too.
    const [kept, tally] = await Promise.all([
      prisma.chatMessage.count({ where: { authorId: me.id } }),
      prisma.player.findUnique({ where: { id: me.id }, select: { chatSent: true } })
    ]);
    await prisma.player.update({ where: { id: me.id }, data: { chatSent: Math.max(tally?.chatSent ?? 0, kept) + 1 } });

    // The picture is kept as a short tag after the words, e.g. "look at this [img]/api/img/abc123[/img]".
    const stored = pics.length ? `${text}${text ? " " : ""}[img]/api/img/${pics[0]}[/img]` : text;
    await prisma.chatMessage.create({ data: { authorId: me.id, body: stored, crewId: room, dmKey, ...(replyTo ? { replyToId: replyTo.id } : {}) } });

    // Pictures in lines that have scrolled out of view (past the newest SHOWN in this chat) are thrown away for good.
    // A picture that is also in a forum post, a letter, a profile or a line still on screen is kept.
    try {
      const gone = await prisma.chatMessage.findMany({
        where: { crewId: room, dmKey },
        orderBy: { createdAt: "desc" },
        skip: SHOWN,
        take: 20,
        select: { id: true, body: true }
      });
      const goneIds = gone.map((g) => g.id);
      const goneImgs = new Set<string>();
      for (const g of gone) for (const m of g.body.matchAll(/\/api\/img\/([A-Za-z0-9_-]+)/g)) goneImgs.add(m[1]);
      for (const pid of goneImgs) {
        const needle = { contains: `/api/img/${pid}` };
        const [a, b, c, d, e] = await Promise.all([
          prisma.forumPost.count({ where: { body: needle } }),
          prisma.forumTopic.count({ where: { body: needle } }),
          prisma.message.count({ where: { body: needle } }),
          prisma.player.count({ where: { OR: [{ profilePictureUrl: needle }, { profileQuote: needle }] } }),
          prisma.chatMessage.count({ where: { body: needle, id: { notIn: goneIds } } })
        ]);
        if (a + b + c + d + e === 0) await prisma.userImage.deleteMany({ where: { id: pid } });
      }
    } catch {
      /* tidying up must never stop a chat line going out */
    }

    // Now and then, clear out old lines so the table stays small.
    if (Math.random() < 0.02) {
      const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000);
      await prisma.chatReaction.deleteMany({ where: { createdAt: { lt: cutoff } } }).catch(() => {});
      await prisma.chatMessage.deleteMany({ where: { createdAt: { lt: cutoff } } }).catch(() => {});
      await prisma.pokerChatLine.deleteMany({ where: { createdAt: { lt: cutoff } } }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "report") {
    const id = String(body.id ?? "");
    const msg = await prisma.chatMessage.findUnique({ where: { id }, select: { id: true, authorId: true, crewId: true, dmKey: true } });
    if (msg?.dmKey && !msg.dmKey.split(":").includes(me.id)) {
      return NextResponse.json({ error: "That line has gone." }, { status: 404 });
    }
    if (!msg || (msg.crewId && msg.crewId !== me.crewId && staff < 2)) {
      return NextResponse.json({ error: "That line has gone." }, { status: 404 });
    }
    if (msg.authorId === me.id) return NextResponse.json({ error: "You can't report your own line." }, { status: 400 });

    try {
      await prisma.$transaction([
        prisma.chatReport.create({ data: { messageId: id, reporterId: me.id } }),
        prisma.chatMessage.update({ where: { id }, data: { reports: { increment: 1 } } })
      ]);
    } catch {
      // Already reported by this player.
    }
    return NextResponse.json({ ok: true });
  }

  // Leave an emoji on a line. Tapping the same one again takes it off, a different one swaps it.
  if (action === "react") {
    const unverified = await denyIfUnverified(userId);
    if (unverified) return unverified;
    if (staff < 2 && tooMany(`chat-react:${me.id}`, 20, 10_000)) return NextResponse.json({ error: "Slow down." }, { status: 429 });
    const emoji = String(body.emoji ?? "");
    if (!REACTIONS.includes(emoji)) return NextResponse.json({ error: "That reaction isn't available." }, { status: 400 });
    const id = String(body.id ?? "");
    const msg = await prisma.chatMessage.findUnique({ where: { id }, select: { id: true, authorId: true, crewId: true, dmKey: true } });
    if (!msg) return NextResponse.json({ error: "That line has gone." }, { status: 404 });
    if (msg.authorId === me.id) return NextResponse.json({ error: "You can't react to your own line." }, { status: 400 });
    if (msg.dmKey && !msg.dmKey.split(":").includes(me.id)) return NextResponse.json({ error: "That line has gone." }, { status: 404 });
    if (msg.crewId && msg.crewId !== me.crewId && staff < 2) return NextResponse.json({ error: "That line has gone." }, { status: 404 });

    const existing = await prisma.chatReaction.findUnique({ where: { messageId_playerId: { messageId: id, playerId: me.id } }, select: { id: true, emoji: true } });
    if (existing && existing.emoji === emoji) {
      await prisma.chatReaction.delete({ where: { id: existing.id } }).catch(() => {});
    } else if (existing) {
      await prisma.chatReaction.update({ where: { id: existing.id }, data: { emoji } });
    } else {
      await prisma.chatReaction.create({ data: { messageId: id, playerId: me.id, emoji } }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  // Blocking hides a player's chat lines and stops their letters (it is the same block list as the mailbox).
  if (action === "block") {
    const target = await prisma.player.findFirst({
      where: { username: { equals: String(body.name ?? ""), mode: "insensitive" } },
      select: { id: true, user: { select: { isAdmin: true, staffRole: true } } }
    });
    if (!target) return NextResponse.json({ error: "There is no player with that name." }, { status: 404 });
    if (target.id === me.id) return NextResponse.json({ error: "You can't block yourself." }, { status: 400 });
    if (staffLevel(target.user) >= 2) {
      return NextResponse.json({ error: "Staff can't be blocked. Report them if there is a problem." }, { status: 400 });
    }
    await prisma.mailBlock.upsert({
      where: { blockerId_blockedId: { blockerId: me.id, blockedId: target.id } },
      create: { blockerId: me.id, blockedId: target.id },
      update: {}
    });
    return NextResponse.json({ ok: true });
  }

  // Moderators and admins remove a line.
  if (action === "delete") {
    if (staff < 2) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
    await prisma.chatReaction.deleteMany({ where: { messageId: String(body.id ?? "") } });
    await prisma.chatMessage.deleteMany({ where: { id: String(body.id ?? "") } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
