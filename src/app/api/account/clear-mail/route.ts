import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

// Deletes every letter in your mailbox.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  const r = await prisma.message.deleteMany({ where: { toId: me.id } });
  return NextResponse.json({ ok: true, message: `Mailbox cleared (${r.count} deleted).` });
}
