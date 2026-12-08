import { prisma } from "@/lib/prisma";
import { tooMany } from "@/lib/ratelimit";

// Forum spam limits. Change the numbers here and they change everywhere.
// Staff (mods and admins) are never held up by these.
export const FORUM_GAP_MS = 5_000; // at least this long between any two posts
export const FORUM_WINDOW_MS = 10 * 60_000;
export const FORUM_MAX_POSTS = 12; // topics and replies together, per window
export const FORUM_MAX_TOPICS = 3; // new topics only, per window

// Returns a message to show if this player has to wait, or null if they can post.
export async function forumLimit(playerId: string, kind: "topic" | "reply"): Promise<string | null> {
  // The gap is checked in the server's memory, so a burst of posts sent at the same instant can't all get through.
  if (tooMany(`forum-gap:${playerId}`, 1, FORUM_GAP_MS)) {
    return "Slow down. Wait a few seconds before posting again.";
  }

  const since = new Date(Date.now() - FORUM_WINDOW_MS);
  const [replies, topics] = await Promise.all([
    prisma.forumPost.count({ where: { authorId: playerId, createdAt: { gt: since } } }),
    prisma.forumTopic.count({ where: { authorId: playerId, createdAt: { gt: since } } })
  ]);

  if (kind === "topic" && topics >= FORUM_MAX_TOPICS) {
    return `Slow down. You can start ${FORUM_MAX_TOPICS} topics every 10 minutes.`;
  }
  if (replies + topics >= FORUM_MAX_POSTS) {
    return "You are posting too much. Try again in a few minutes.";
  }
  return null;
}
