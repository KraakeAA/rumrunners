import { prisma } from "@/lib/prisma";
import { levelOf } from "@/lib/training";
import { ACH_BY_KEY, earnedFrom, viewOf, type AchStats, type AchView } from "@/lib/achievements";

// Works out which achievements a player has now, adds any new ones to the list saved on them, and returns the lot.
// The saved list only ever grows, so resetting the counters (rebirth) never takes an achievement away.
export async function syncAchievements(playerId: string): Promise<string[]> {
  const p = await prisma.player.findUnique({
    where: { id: playerId },
    select: {
      username: true,
      updatedAt: true,
      achievements: true,
      crewId: true,
      kills: true,
      theftWins: true,
      ocsDone: true,
      ocsLed: true,
      boozeSold: true,
      bustWins: true,
      strengthPts: true,
      staminaPts: true,
      agilityPts: true,
      chatSent: true,
      _count: { select: { chatMessages: true, forumTopics: true, forumPosts: true } }
    }
  });
  if (!p) return [];
  const [crimes, mailSent, unlocks, daily] = await Promise.all([
    prisma.crimeLog.count({ where: { playerId, success: true } }),
    prisma.message.count({ where: { fromName: { equals: p.username, mode: "insensitive" }, ocId: null, toId: { not: playerId } } }),
    prisma.passUnlock.findMany({ where: { playerId, key: { in: ["title_racketeer", "title_mademan"] } }, select: { key: true } }),
    prisma.dailyLogin.findUnique({ where: { playerId }, select: { best: true, run: true } })
  ]);
  const forum = p._count.forumTopics + p._count.forumPosts;
  const stats: AchStats = {
    crimes,
    theft: p.theftWins,
    ocsDone: p.ocsDone,
    ocsLed: p.ocsLed,
    forum,
    messages: mailSent + forum + Math.max(p.chatSent, p._count.chatMessages),
    strength: levelOf(p.strengthPts),
    stamina: levelOf(p.staminaPts),
    agility: levelOf(p.agilityPts),
    kills: p.kills,
    booze: p.boozeSold,
    busts: p.bustWins,
    racketeer: unlocks.some((u) => u.key === "title_racketeer") ? 1 : 0,
    mademan: unlocks.some((u) => u.key === "title_mademan") ? 1 : 0,
    streak: Math.max(daily?.best ?? 0, daily?.run ?? 0),
    crew: p.crewId ? 1 : 0
  };
  const now = earnedFrom(stats);
  const merged = [...p.achievements, ...now.filter((k) => !p.achievements.includes(k))];
  if (merged.length !== p.achievements.length) {
    // Keep updatedAt as it was: it is what shows a player as online.
    await prisma.player.update({ where: { id: playerId }, data: { achievements: merged, updatedAt: p.updatedAt } });
  }
  return merged;
}

// When a player last had their achievements checked for new ones, so the check is not done on every heartbeat.
const lastChecked = new Map<string, number>();

// Finds achievements the player has earned but not yet been told about, sends them an inbox message and returns them
// so the game can show a popup. The first time it runs for a player it only records what they already have, silently.
export async function announceAchievements(playerId: string): Promise<AchView[]> {
  const now = Date.now();
  const last = lastChecked.get(playerId) ?? 0;
  if (now - last < 4 * 60 * 1000) return [];
  lastChecked.set(playerId, now);

  const earned = await syncAchievements(playerId);
  const p = await prisma.player.findUnique({ where: { id: playerId }, select: { updatedAt: true, achievementsSeen: true, achievementsSeenAt: true } });
  if (!p) return [];
  if (!p.achievementsSeenAt) {
    await prisma.player.update({ where: { id: playerId }, data: { achievementsSeen: earned, achievementsSeenAt: new Date(), updatedAt: p.updatedAt } });
    return [];
  }
  const fresh = earned.filter((k) => ACH_BY_KEY[k] && !p.achievementsSeen.includes(k));
  if (fresh.length === 0) return [];

  const views = fresh.map((k) => viewOf(ACH_BY_KEY[k]));
  await prisma.player.update({ where: { id: playerId }, data: { achievementsSeen: [...p.achievementsSeen, ...fresh], updatedAt: p.updatedAt } });
  const tip = "You can choose which ones to show on your profile card under Edit profile.";
  if (views.length <= 3) {
    for (const v of views) {
      await prisma.message.create({
        data: { toId: playerId, fromName: "The Underworld", subject: `Achievement unlocked: ${v.name}`, body: `You earned "${v.name}": ${v.desc}. ${tip}` }
      });
    }
  } else {
    await prisma.message.create({
      data: {
        toId: playerId,
        fromName: "The Underworld",
        subject: `${views.length} achievements unlocked`,
        body: `You earned:\n${views.map((v) => `${v.name}: ${v.desc}`).join("\n")}\n\n${tip}`
      }
    });
  }
  return views;
}
