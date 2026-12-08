import { prisma } from "@/lib/prisma";
import { getRawSessionUserId } from "@/lib/session";

// The reasons staff can pick when banning, and the lengths. 0 days means permanent.
export const BAN_CATEGORIES = [
  "Advertising",
  "Multi-accounting",
  "Harassment or abuse",
  "Cheating or bug abuse",
  "Scamming",
  "Inappropriate content",
  "Other"
];
export const BAN_DAYS = [1, 2, 3, 7, 14, 30, 0];

export type BanState = {
  username: string;
  banner: string;
  category: string;
  info: string;
  permanent: boolean;
  days: number;
  secondsLeft: number;
  appeal: "none" | "pending" | "denied";
};

const DAY = 86400000;

// What the signed-in player's ban looks like, or null if they are not banned.
// A temporary ban that has run out is lifted here.
export async function getBanState(): Promise<BanState | null> {
  const userId = await getRawSessionUserId();
  if (!userId) return null;
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      banned: true,
      banUntil: true,
      banCategory: true,
      banReason: true,
      bannedAt: true,
      bannedBy: true,
      player: { select: { username: true } }
    }
  });
  if (!u || !u.banned) return null;
  const now = Date.now();
  if (u.banUntil && u.banUntil.getTime() <= now) {
    await prisma.user.update({
      where: { id: userId },
      data: { banned: false, banReason: null, bannedAt: null, banUntil: null, banCategory: null, bannedBy: null }
    });
    return null;
  }
  const permanent = !u.banUntil;
  let appeal: BanState["appeal"] = "none";
  if (permanent && u.bannedAt) {
    const a = await prisma.banAppeal.findFirst({ where: { userId, bannedAt: u.bannedAt }, orderBy: { createdAt: "desc" }, select: { status: true } });
    if (a) appeal = a.status === "pending" ? "pending" : "denied";
  }
  const days = u.banUntil && u.bannedAt ? Math.max(1, Math.round((u.banUntil.getTime() - u.bannedAt.getTime()) / DAY)) : 0;
  return {
    username: u.player?.username ?? "",
    banner: u.bannedBy || "Staff",
    category: u.banCategory || "Other",
    info: u.banReason || "No additional information provided.",
    permanent,
    days,
    secondsLeft: u.banUntil ? Math.max(0, Math.ceil((u.banUntil.getTime() - now) / 1000)) : 0,
    appeal
  };
}
