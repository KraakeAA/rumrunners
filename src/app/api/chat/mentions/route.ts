import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { tooMany } from "@/lib/ratelimit";

// Living players whose name starts with what was typed after an @. Used by the chat's @ suggestions.
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, crewId: true } });
  if (!me) return NextResponse.json({ names: [] });
  if (tooMany(`chat-mention:${me.id}`, 40, 10_000)) return NextResponse.json({ names: [] });

  const q = (new URL(req.url).searchParams.get("q") ?? "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 20);
  if (!q) return NextResponse.json({ names: [] });

  // In the crew chat only your own crew can be tagged.
  const crewOnly = new URL(req.url).searchParams.get("channel") === "crew";
  if (crewOnly && !me.crewId) return NextResponse.json({ names: [] });

  const rows = await prisma.player.findMany({
    where: {
      username: { startsWith: q, mode: "insensitive" },
      health: { gt: 0 },
      id: { not: me.id },
      user: { is: { email: { not: { endsWith: "@dummy.invalid" } } } },
      ...(crewOnly ? { crewId: me.crewId } : {})
    },
    orderBy: { username: "asc" },
    take: 6,
    select: { username: true }
  });

  return NextResponse.json({ names: rows.map((r) => r.username) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
