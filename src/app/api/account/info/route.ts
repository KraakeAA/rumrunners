import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// What the Account tab shows: your e-mail address and how many letters are in your mailbox.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerifiedAt: true, player: { select: { id: true } } }
  });
  if (!user?.player) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  const mailbox = await prisma.message.count({ where: { toId: user.player.id, receiverHidden: false } });
  return NextResponse.json({ email: user.email, mailbox, verified: !!user.emailVerifiedAt });
}
