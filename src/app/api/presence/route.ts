import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { maybeRunNpcs } from "@/lib/npc";

export async function POST() {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Not signed in." },
        { status: 401 }
      );
    }

    const player = await prisma.player.findUnique({
      where: { userId },
      select: { id: true }
    });

    if (!player) {
      return NextResponse.json(
        { error: "Player not found." },
        { status: 404 }
      );
    }

    await prisma.player.update({
      where: { id: player.id },
      data: { updatedAt: new Date() }
    });

    // Keeps the computer-run players ticking over while someone is actually playing.
    maybeRunNpcs();

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Presence update error:", error);

    return NextResponse.json(
      { error: "Unable to update presence." },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const userId = await getSessionUserId();

    if (!userId) {
      return NextResponse.json(
        { error: "Not signed in." },
        { status: 401 }
      );
    }

    const cutoff = new Date(Date.now() - 5 * 60 * 1000);

    const players = await prisma.player.findMany({
      where: {
        // Admins are always listed, even when idle.
        OR: [{ updatedAt: { gte: cutoff } }, { user: { is: { isAdmin: true } } }]
      },
      select: {
        username: true,
        rank: true,
        rankLevel: true,
        updatedAt: true,
        user: { select: { isAdmin: true, staffRole: true } }
      },
      orderBy: {
        updatedAt: "desc"
      }
    });

    // Admins first, then mods. Everyone else (help desk included) stays most recently active first.
    const pin = (p: (typeof players)[number]) =>
      p.user.isAdmin ? 0 : p.user.staffRole === "MODERATOR" ? 1 : 2;
    players.sort((a, b) => pin(a) - pin(b));

    return NextResponse.json({
      players: players.map((p) => ({
        username: p.username,
        rank: p.rank,
        rankLevel: p.rankLevel,
        updatedAt: p.updatedAt,
        isAdmin: p.user.isAdmin,
        staffRole: p.user.staffRole ?? ""
      })),
      count: players.length
    });
  } catch (error) {
    console.error("Online players error:", error);

    return NextResponse.json(
      { error: "Unable to load online players." },
      { status: 500 }
    );
  }
}
