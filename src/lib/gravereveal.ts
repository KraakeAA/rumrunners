import { prisma } from "@/lib/prisma";

const WINDOW_MS = 10 * 60 * 1000;

// An opened witness statement this player holds that names the killer of this grave's owner, if any.
export async function witnessStatementFor(life: { username: string; killedBy: string | null; diedAt: Date }, playerId: string) {
  if (!life.killedBy || life.killedBy === "suicide") return null;
  return prisma.statement.findFirst({
    where: {
      ownerId: playerId,
      opened: true,
      escrowId: null,
      victimName: { equals: life.username, mode: "insensitive" },
      killerName: { equals: life.killedBy, mode: "insensitive" },
      createdAt: { gte: new Date(life.diedAt.getTime() - WINDOW_MS) }
    },
    select: { id: true }
  });
}
