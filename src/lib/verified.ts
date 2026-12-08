import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { staffLevel } from "@/lib/staff";
import { VERIFY_MESSAGE } from "@/lib/verify";

// Some things need a verified e-mail address: sending letters, moving money and gold, and forum posts.
// Returns a 403 response to send back when the player isn't verified, or null when they may carry on.
// Moderators and admins are exempt.
export async function denyIfUnverified(userId: string): Promise<NextResponse | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { emailVerifiedAt: true, isAdmin: true, staffRole: true }
  });
  if (!u || u.emailVerifiedAt || staffLevel(u) >= 2) return null;
  return NextResponse.json({ error: VERIFY_MESSAGE }, { status: 403 });
}
