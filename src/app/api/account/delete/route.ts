import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSessionUserId, destroySession } from "@/lib/session";
import { clientIp, tooMany } from "@/lib/ratelimit";

// Permanently erases the signed-in account and everything attached to it.
export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    if (tooMany(`delete:${userId}`, 5, 15 * 60_000) || tooMany(`delete:ip:${clientIp(req)}`, 20, 15 * 60_000)) {
      return NextResponse.json({ error: "Too many tries. Wait a few minutes and try again." }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const password = String(body.password ?? "");
    if (!password) return NextResponse.json({ error: "Enter your password to confirm." }, { status: 400 });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { player: { include: { ledCrew: { select: { id: true } } } } }
    });
    if (!user) return NextResponse.json({ error: "Account not found." }, { status: 404 });

    if (!(await bcrypt.compare(password, user.passwordHash))) {
      return NextResponse.json({ error: "That password is not correct." }, { status: 401 });
    }
    if (user.isAdmin) {
      return NextResponse.json({ error: "Admin accounts can't be deleted here." }, { status: 400 });
    }
    if (user.player?.ledCrew) {
      return NextResponse.json(
        { error: "You lead a crew. Hand it over or disband it before deleting your account." },
        { status: 400 }
      );
    }

    // Deleting the user removes the player and, through the database, the player's own records.
    await prisma.$transaction([
      prisma.pastLife.deleteMany({ where: { userId } }),
      prisma.ipLog.deleteMany({ where: { userId } }),
      prisma.deviceLog.deleteMany({ where: { userId } }),
      prisma.fingerprintLog.deleteMany({ where: { userId } }),
      prisma.user.delete({ where: { id: userId } })
    ]);
    await destroySession();

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Account delete failed:", error);
    return NextResponse.json({ error: "Your account could not be deleted. Contact support." }, { status: 500 });
  }
}
