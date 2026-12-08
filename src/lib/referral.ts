import { prisma } from "@/lib/prisma";

// Referral rules. Change the numbers here and they change everywhere.
export const REFERRAL_GOLD = 10; // gold the referrer earns for each friend who qualifies
export const REFERRAL_DAYS = 7; // different days the friend must have played
export const REFERRAL_RANK = 4; // rank level the friend must reach (4 = Crook)
export const REFERRAL_OCS = 1; // organised crimes the friend must have finished
export const REFERRAL_MONTHLY_CAP = 5; // most rewards one player can be paid in a calendar month

// Today's date in the UK, like "2026-12-08".
export function dayKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function monthStart(): Date {
  return new Date(`${dayKey().slice(0, 7)}-01T00:00:00Z`);
}

export type Progress = { verified: boolean; days: number; rankOk: boolean; ocs: number; ready: boolean };

export function progressOf(f: { rankLevel: number; ocsDone: number; verified: boolean; days: number }): Progress {
  const rankOk = f.rankLevel >= REFERRAL_RANK;
  return {
    verified: f.verified,
    days: f.days,
    rankOk,
    ocs: f.ocsDone,
    ready: f.verified && f.days >= REFERRAL_DAYS && rankOk && f.ocsDone >= REFERRAL_OCS
  };
}

// Called while a player is actively playing. Counts today once for a referred friend.
export async function noteDay(playerId: string): Promise<void> {
  const r = await prisma.referral.findUnique({ where: { friendId: playerId }, select: { id: true, status: true, lastDay: true } });
  if (!r || r.status !== "pending") return;
  const today = dayKey();
  if (r.lastDay === today) return;
  await prisma.referral.updateMany({
    where: { id: r.id, OR: [{ lastDay: null }, { lastDay: { not: today } }] },
    data: { lastDay: today, daysPlayed: { increment: 1 } }
  });
}

// Links a new player to the player who invited them (by username). Never throws into sign-up.
export async function attachReferral(friend: { id: string; username: string }, ip: string | null, refName: string): Promise<void> {
  const name = refName.trim();
  if (!name) return;
  const referrer = await prisma.player.findFirst({
    where: { username: { equals: name, mode: "insensitive" }, isNpc: false },
    select: { id: true, username: true, user: { select: { signupIp: true, banned: true, email: true, emailKey: true } } }
  });
  if (!referrer || referrer.id === friend.id || referrer.user.banned) return;

  let blockReason: string | null = null;
  if (ip) {
    if (referrer.user.signupIp && referrer.user.signupIp === ip) {
      blockReason = "Signed up from the same connection as the referrer";
    } else {
      const sibling = await prisma.referral.findFirst({ where: { referrerId: referrer.id, signupIp: ip }, select: { id: true } });
      if (sibling) blockReason = "Signed up from the same connection as another friend of this referrer";
    }
  }

  await prisma.referral.create({
    data: {
      referrerId: referrer.id,
      referrerName: referrer.username,
      referrerEmail: referrer.user.email.trim().toLowerCase(),
      friendId: friend.id,
      friendName: friend.username,
      signupIp: ip,
      status: blockReason ? "blocked" : "pending",
      blockReason
    }
  });
}

// Gold for approved referrals can only be claimed while an admin has claims open (e.g. after a reset).
export async function claimsOpen(): Promise<boolean> {
  const s = await prisma.setting.findUnique({ where: { key: "referralClaims" } });
  return s?.value === "open";
}
