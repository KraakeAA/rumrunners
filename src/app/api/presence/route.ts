import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId, getSessionStart } from "@/lib/session";
import { maybeRunNpcs } from "@/lib/npc";
import { staffLevel } from "@/lib/staff";
import { noteDay } from "@/lib/referral";
import { refreshCountry } from "@/lib/geo";
import { noteIp } from "@/lib/iplog";
import { clientIp } from "@/lib/ratelimit";
import { refreshStatsIfDue } from "@/lib/gamestats";
import { cookies } from "next/headers";
import { DEVICE_COOKIE, noteDevice, noteFingerprint } from "@/lib/devicelog";
import { STORY_NAMES } from "@/lib/storynames";
import { checkPassTier } from "@/lib/racketpass-server";
import { announceAchievements } from "@/lib/achievements-server";

export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Not signed in." },
        { status: 401 }
      );
    }

    // The game says whether the person has touched it recently. Anything else only proves the game is open.
    const sent = await req.json().catch(() => ({}));
    const active = sent?.active === true;

    const player = await prisma.player.findUnique({
      where: { userId },
      select: { id: true, onlineSince: true, countryAt: true, rankLevel: true }
    });

    if (!player) {
      return NextResponse.json(
        { error: "Player not found." },
        { status: 404 }
      );
    }

    // Their time online is counted from the moment they signed in, so someone who never signs out stays at the top.
    const signedIn = await getSessionStart();
    const changed = signedIn && (!player.onlineSince || player.onlineSince.getTime() !== signedIn.getTime());
    await prisma.player.update({
      where: { id: player.id },
      data: {
        updatedAt: new Date(),
        ...(active ? { lastActive: new Date() } : {}),
        ...(changed ? { onlineSince: signedIn } : {})
      }
    });

    // The flag on their profile: where they are connecting from, checked once a day. It runs in the background.
    refreshCountry(req, player.id, player.countryAt).catch(() => {});

    // Every address they play from is remembered, for the duplicate-account tools in Admin.
    noteIp(userId, clientIp(req)).catch(() => {});

    // And every device: each browser keeps its own random ID, so two accounts on one phone show up even on different addresses.
    const jar = await cookies();
    let deviceId = jar.get(DEVICE_COOKIE)?.value ?? "";
    const newDevice = !/^[a-f0-9-]{36}$/i.test(deviceId);
    if (newDevice) deviceId = crypto.randomUUID();
    noteDevice(userId, deviceId, req.headers.get("user-agent") ?? "").catch(() => {});
    noteFingerprint(userId, sent?.fp, req.headers.get("user-agent") ?? "").catch(() => {});

    // The Racket Pass: deals the day's contracts and banks yesterday's Stars once a new day starts. In the background.
    checkPassTier(player.id, player.rankLevel).catch(() => {});

    // A referred friend earns a "day played" for each different day they are active.
    if (active) noteDay(player.id).catch(() => {});

    // Keeps the computer-run players ticking over while someone is actually playing.
    maybeRunNpcs();

    // The game statistics are counted on the hour. If this hour's count hasn't happened yet, it starts now (in the background).
    refreshStatsIfDue().catch(() => {});

    // New achievements: an inbox message is sent and they come back here so the game can show a popup.
    const achievements = await announceAchievements(player.id).catch(() => []);

    const res = NextResponse.json({ ok: true, achievements });
    if (newDevice) {
      res.cookies.set(DEVICE_COOKIE, deviceId, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 730 });
    }
    return res;
  } catch (error) {
    console.error("Presence update error:", error);

    return NextResponse.json(
      { error: "Unable to update presence." },
      { status: 500 }
    );
  }
}
export async function GET() {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Not signed in." },
        { status: 401 }
      );
    }

    // Only admins are told which players are computer-run.
    const viewer = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } });
    const seeNpc = staffLevel(viewer) >= 3;
    // Admins who have gone incognito are only shown to other admins.

    const cutoff = new Date(Date.now() - 5 * 60 * 1000);
    // Real players who are not on right now stay on the list as "idle" instead of dropping off, for this many days since they
    // were last seen. Computer-run players are never added this way. Set IDLE_DAYS to 0 to switch it off.
    const IDLE_DAYS = 7;
    const idleCutoff = new Date(Date.now() - IDLE_DAYS * 24 * 60 * 60 * 1000);

    const players = await prisma.player.findMany({
      where: {
        // The dead are not online.
        health: { gt: 0 },
        // Admins are always listed, even when idle.
        OR: [
          { updatedAt: { gte: cutoff } },
          ...(IDLE_DAYS > 0 ? [{ updatedAt: { gte: idleCutoff }, isNpc: false }] : []),
          { user: { is: { isAdmin: true } } }
        ],
        // The mission characters are never listed, not even for admins. Any change to them (a boss being hit,
        // a server restart) touches updatedAt, which would otherwise make them look online for 5 minutes.
        username: { notIn: STORY_NAMES },
        // Banned accounts are not listed.
        user: { is: { banned: false, email: { not: { endsWith: "@dummy.invalid" } } } },
        ...(seeNpc ? {} : { incognito: false })
      },
      select: {
        id: true,
        username: true,
        rank: true,
        rankLevel: true,
        updatedAt: true,
        onlineSince: true,
        bornAt: true,
        isNpc: true,
        incognito: true,
        user: { select: { isAdmin: true, staffRole: true } }
      },
      orderBy: {
        updatedAt: "desc"
      }
    });

    // The head administrator first, then the other admins, then mods. Everyone else (help desk included) follows. Within each group, whoever has been
    // online (since they last signed in) comes first, so the order stays put instead of shuffling as people play.
    const pin = (p: (typeof players)[number]) =>
      p.user.isAdmin && p.user.staffRole === "HEAD_ADMIN" ? 0 : p.user.isAdmin ? 1 : p.user.staffRole === "MODERATOR" ? 2 : 3;
    // A revived name starts again at the bottom: its new life counts from when it was reborn.
    const since = (p: (typeof players)[number]) => Math.max((p.onlineSince ?? p.updatedAt).getTime(), p.bornAt.getTime());
    const idle = (p: (typeof players)[number]) => p.updatedAt.getTime() < cutoff.getTime();
    // Staff stay on top. After that, everyone who is on now comes before anyone who is idle.
    players.sort(
      (a, b) => pin(a) - pin(b) || Number(idle(a)) - Number(idle(b)) || since(a) - since(b) || a.username.localeCompare(b.username)
    );

    // The viewer's accepted friends, so the list can show them in orange.
    const links = await prisma.player.findUnique({ where: { userId }, select: { id: true } }).then((me) =>
      me
        ? prisma.friend.findMany({
            where: { accepted: true, OR: [{ fromId: me.id }, { toId: me.id }] },
            select: { from: { select: { username: true } }, to: { select: { username: true } } }
          })
        : []
    );
    const friendNames = new Set(links.flatMap((l) => [l.from.username, l.to.username]));

    // Racket Pass tier 40 (Gold): the name glows gold on this list.
    const glowing = new Set(
      (await prisma.passUnlock.findMany({ where: { key: "glow", playerId: { in: players.map((p) => p.id) } }, select: { playerId: true } })).map((g) => g.playerId)
    );

    return NextResponse.json({
      players: players.map((p) => ({
        friend: friendNames.has(p.username),
        glow: glowing.has(p.id),
        username: p.username,
        rank: p.rank,
        rankLevel: p.rankLevel,
        updatedAt: p.updatedAt,
        idle: idle(p),
        isAdmin: p.user.isAdmin,
        staffRole: p.user.staffRole ?? "",
        ...(seeNpc ? { isNpc: p.isNpc, incognito: p.incognito } : {})
      })),
      showNpc: seeNpc,
      count: players.length,
      idleCount: players.filter(idle).length
    });
  } catch (error) {
    console.error("Online players error:", error);

    return NextResponse.json(
      { error: "Unable to load online players." },
      { status: 500 }
    );
  }
}
