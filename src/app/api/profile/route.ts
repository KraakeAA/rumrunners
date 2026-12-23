import { NextResponse } from "next/server";
import { BANNED_MESSAGE, hasBannedWord } from "@/lib/filter";
import { dropCasinosOf } from "@/lib/death";
import { cancelLedOc } from "@/lib/oc";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { ACHIEVEMENTS, ACH_BY_KEY, BADGE_FILE, defaultPicks } from "@/lib/achievements";
import { syncAchievements } from "@/lib/achievements-server";

const DAY_MS = 24 * 60 * 60 * 1000;

const OPTION_KEYS = [
  "allowProfileImages",
  "friendsOnlyImages",
  "showOcStatus",
  "showProfileViews",
  "showOrganization",
  "bustNotices",
  "auctionBanner"
] as const;

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const p = await prisma.player.findUnique({
    where: { userId },
    select: {
      id: true,
      username: true,
      achievementPicks: true,
      profileQuote: true,
      profilePictureUrl: true,
      profileStatus: true,
      statusExpiresAt: true,
      allowProfileImages: true,
      friendsOnlyImages: true,
      showOcStatus: true,
      showProfileViews: true,
      showOrganization: true,
      bustNotices: true,
      auctionBanner: true
    }
  });
  if (!p) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const account = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
  const left = account ? DAY_MS - (Date.now() - account.createdAt.getTime()) : 0;
  const suicideInHours = left > 0 ? Math.ceil(left / 3600000) : 0;

  const live = p.profileStatus && (!p.statusExpiresAt || p.statusExpiresAt.getTime() > Date.now());
  const earned = await syncAchievements(p.id);
  const achievements = ACHIEVEMENTS.map((a) => ({ key: a.key, name: a.name, desc: a.desc, file: BADGE_FILE[a.img], tier: a.tier, earned: earned.includes(a.key) }));
  const picks = p.achievementPicks.filter((k) => earned.includes(k));
  return NextResponse.json({ ...p, achievementPicks: picks.length ? picks : defaultPicks(earned), achievements, profileStatus: live ? p.profileStatus : null, suicideInHours });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, username: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  if (action === "quote") {
    const quote = String(body.quote ?? "").slice(0, 2000);
    if (hasBannedWord(quote)) return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });
    await prisma.player.update({ where: { id: me.id }, data: { profileQuote: quote || null } });
    return NextResponse.json({ ok: true, message: "Your quote has been updated." });
  }

  if (action === "achievements") {
    const picks: string[] = Array.isArray(body.picks) ? body.picks.map((k: unknown) => String(k)) : [];
    const earned = await syncAchievements(me.id);
    const clean = picks.filter((k, i) => ACH_BY_KEY[k] && earned.includes(k) && picks.indexOf(k) === i).slice(0, 5);
    const cur = await prisma.player.findUnique({ where: { id: me.id }, select: { updatedAt: true } });
    await prisma.player.update({ where: { id: me.id }, data: { achievementPicks: clean, updatedAt: cur?.updatedAt } });
    return NextResponse.json({ ok: true, message: "Your achievements have been updated." });
  }

  if (action === "picture") {
    const url = String(body.url ?? "").trim();
    if (url === "") {
      await prisma.player.update({ where: { id: me.id }, data: { profilePictureUrl: null } });
      return NextResponse.json({ ok: true, message: "Your picture has been removed." });
    }
    if (url.length > 500 || !/^https:\/\/[^\s"'<>]+$/i.test(url)) {
      return NextResponse.json(
        { error: "Use the full https:// web address of a picture." },
        { status: 400 }
      );
    }
    await prisma.player.update({ where: { id: me.id }, data: { profilePictureUrl: url } });
    return NextResponse.json({ ok: true, message: "Your picture has been updated." });
  }

  if (action === "status") {
    const message = String(body.message ?? "").trim().slice(0, 140);
    if (hasBannedWord(message)) return NextResponse.json({ error: BANNED_MESSAGE }, { status: 400 });
    if (!message) {
      await prisma.player.update({ where: { id: me.id }, data: { profileStatus: null, statusExpiresAt: null } });
      return NextResponse.json({ ok: true, message: "Your status bar has been cleared." });
    }
    const minutes = Math.floor(Number(body.minutes));
    let expires: Date | null = null;
    if (Number.isFinite(minutes) && minutes > 0) {
      expires = new Date(Date.now() + Math.min(minutes, 60 * 24 * 365) * 60000);
    }
    await prisma.player.update({
      where: { id: me.id },
      data: { profileStatus: message, statusExpiresAt: expires }
    });
    return NextResponse.json({ ok: true, message: "Your status bar has been posted." });
  }

  if (action === "options") {
    const data: Record<string, boolean> = {};
    for (const key of OPTION_KEYS) {
      if (typeof body[key] === "boolean") data[key] = body[key];
    }
    await prisma.player.update({ where: { id: me.id }, data });
    return NextResponse.json({ ok: true, message: "Your options have been saved." });
  }

  if (action === "suicide") {
    if (body.confirm !== true) {
      return NextResponse.json({ error: "Please confirm first." }, { status: 400 });
    }
    const account = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
    const left = account ? DAY_MS - (Date.now() - account.createdAt.getTime()) : 0;
    if (left > 0) {
      return NextResponse.json(
        { error: `Your account must be 24 hours old first. ${Math.ceil(left / 3600000)} hour(s) to go.` },
        { status: 400 }
      );
    }
    // Same as being shot dead: health to nothing, so the death page takes over.
    const done = await prisma.player.updateMany({
      where: { id: me.id, health: { gt: 0 } },
      data: { health: 0, healthAt: null, diedAt: new Date(), killedBy: "suicide" }
    });
    if (done.count === 0) {
      return NextResponse.json({ error: "You are already dead." }, { status: 400 });
    }
    await cancelLedOc(prisma, me.id, me.username);
    await dropCasinosOf(prisma, me.id);
    return NextResponse.json({ ok: true, message: "You are dead." });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
