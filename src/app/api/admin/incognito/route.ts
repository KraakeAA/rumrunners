import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";

// Incognito is for admins only (level 3): it hides them from Users Online and makes their profile show offline.
async function admin() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { id: true, incognito: true } } }
  });
  if (!user?.player || staffLevel(user) < 3) return null;
  return user.player;
}

export async function GET() {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  return NextResponse.json({ incognito: me.incognito }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const on = body?.on === true;
  await prisma.player.update({ where: { id: me.id }, data: { incognito: on } });
  return NextResponse.json({ incognito: on });
}
