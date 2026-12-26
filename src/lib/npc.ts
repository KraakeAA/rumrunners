import { prisma } from "@/lib/prisma";
import { STORY_NAMES } from "@/lib/storynames";

// There are no computer-run filler players any more. This file only clears away any that are left from before:
// every computer-run account that is not a mission character (see storynames.ts) is removed, as a staff removal would do it.
// It is called from the presence ping, does a small batch at a time, and stops looking once none are left.
// Mission characters are never touched.

const TICK_MS = 25_000;
let lastTick = 0;
let running = false;
let finished = false;

async function clearFillers() {
  const old = await prisma.player.findMany({
    where: { isNpc: true, username: { notIn: STORY_NAMES } },
    select: { id: true, userId: true },
    take: 25
  });
  if (old.length === 0) {
    finished = true;
    return;
  }
  for (const r of old) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.hunt.updateMany({ where: { targetId: r.id, status: { in: ["searching", "found"] } }, data: { status: "lost" } });
        await tx.bounty.updateMany({ where: { targetId: r.id, status: "active" }, data: { status: "cancelled", resolvedAt: new Date() } });
        await tx.user.delete({ where: { id: r.userId } });
      });
    } catch (e) {
      console.error("Computer player removal failed:", e);
    }
  }
}

// Called from the presence ping. At most one batch every 25 seconds, and nothing at all once none are left.
export function maybeRunNpcs() {
  if (finished) return;
  const now = Date.now();
  if (running || now - lastTick < TICK_MS) return;
  lastTick = now;
  running = true;
  clearFillers()
    .catch((e) => console.error("Computer player clean-up failed:", e))
    .finally(() => {
      running = false;
    });
}

// Computer players no longer write back to letters. A letter sent to one just sits in its mailbox, unanswered.
// (Kept as a function that does nothing, so the mail page that calls it needs no change.)
export async function npcMaybeReply(_npcName: string, _toId: string, _theirText: string): Promise<void> {
  return;
}
