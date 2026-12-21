import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";
import { SCRIPT_JAIL_REASON } from "@/lib/scripters";

// Players the game suspects of using a script. Moderators and admins read the list, and either mark a flag handled
// ("done") or let an innocent player out of the Sewer ("free").
async function requireStaff() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true, staffRole: true } });
  return user && staffLevel(user) >= 2 ? userId : null;
}

export async function GET() {
  if (!(await requireStaff())) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const rows = await prisma.securityFlag.findMany({ where: { resolved: false }, orderBy: { createdAt: "desc" }, take: 60 });
  const now = Date.now();
  return NextResponse.json({
    flags: rows.map((r) => ({
      id: r.id,
      username: r.username,
      kind: r.kind,
      detail: r.detail,
      at: r.createdAt.toISOString(),
      inSewer: !!r.jailUntil && r.jailUntil.getTime() > now,
      offence: r.offence
    }))
  });
}

export async function POST(req: Request) {
  if (!(await requireStaff())) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "Missing flag." }, { status: 400 });

  if (body.action === "free") {
    const flag = await prisma.securityFlag.findUnique({ where: { id } });
    if (flag) {
      await prisma.player.updateMany({ where: { userId: flag.userId, jailReason: SCRIPT_JAIL_REASON }, data: { jailUntil: null, jailReason: null } });
      await prisma.user.update({ where: { id: flag.userId }, data: { humanCheckAt: null } });
    }
  }
  await prisma.securityFlag.updateMany({ where: { id }, data: { resolved: true } });
  return NextResponse.json({ ok: true });
}
