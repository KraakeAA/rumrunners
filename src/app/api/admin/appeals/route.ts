import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";

// Appeals against permanent bans. Moderators and admins read them and either lift the ban or turn the appeal down.
async function requireStaff() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { username: true } } }
  });
  if (!user?.player || staffLevel(user) < 2) return null;
  return user.player;
}

export async function GET() {
  const me = await requireStaff();
  if (!me) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const rows = await prisma.banAppeal.findMany({ where: { status: "pending" }, orderBy: { createdAt: "asc" }, take: 100 });
  const users = await prisma.user.findMany({
    where: { id: { in: rows.map((r) => r.userId) } },
    select: { id: true, banCategory: true, banReason: true, bannedBy: true }
  });
  const by = new Map(users.map((u) => [u.id, u]));
  return NextResponse.json({
    appeals: rows.map((r) => ({
      id: r.id,
      username: r.username,
      text: r.text,
      at: r.createdAt.toISOString(),
      category: by.get(r.userId)?.banCategory ?? "Other",
      info: by.get(r.userId)?.banReason ?? "",
      banner: by.get(r.userId)?.bannedBy ?? ""
    }))
  });
}

export async function POST(req: Request) {
  const me = await requireStaff();
  if (!me) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id ?? "");
  const action = String(body.action ?? "");
  if (!["grant", "deny"].includes(action)) return NextResponse.json({ error: "Pick grant or deny." }, { status: 400 });

  const appeal = await prisma.banAppeal.findUnique({ where: { id } });
  if (!appeal || appeal.status !== "pending") return NextResponse.json({ error: "That appeal has already been handled." }, { status: 400 });

  // Only the first one to handle it counts.
  const claimed = await prisma.banAppeal.updateMany({
    where: { id, status: "pending" },
    data: { status: action === "grant" ? "granted" : "denied", handledBy: me.username }
  });
  if (claimed.count === 0) return NextResponse.json({ error: "That appeal has already been handled." }, { status: 400 });

  if (action === "grant") {
    await prisma.user.update({
      where: { id: appeal.userId },
      data: { banned: false, banReason: null, bannedAt: null, banUntil: null, banCategory: null, bannedBy: null }
    });
  }
  return NextResponse.json({ ok: true, message: action === "grant" ? `${appeal.username} is unbanned.` : `Appeal from ${appeal.username} denied.` });
}
