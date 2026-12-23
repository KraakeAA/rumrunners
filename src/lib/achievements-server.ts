import { prisma } from "@/lib/prisma";
import { levelOf } from "@/lib/training";
import { earnedFrom, type AchStats } from "@/lib/achievements";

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
