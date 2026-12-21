import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";

// Players the game suspects of using a script. Moderators and admins read the list and mark each one handled.
async function requireStaff() {
  const userId = await getSessionUserId();
  if (!userId) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } });
  return !!user && staffLevel(user) >= 2;
}

export async function GET() {
  if (!(await requireStaff())) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const rows = await prisma.securityFlag.findMany({ where: { resolved: false }, orderBy: { createdAt: "desc" }, take: 60 });
  return NextResponse.json({
    flags: rows.map((r) => ({ id: r.id, username: r.username, kind: r.kind, detail: r.detail, at: r.createdAt.toISOString() }))
  });
}

export async function POST(req: Request) {
  if (!(await requireStaff())) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "Missing flag." }, { status: 400 });
  await prisma.securityFlag.updateMany({ where: { id }, data: { resolved: true } });
  return NextResponse.json({ ok: true });
}
