import { denyIfDead } from "@/lib/alive";
import { NextResponse } from "next/server";
import { dropPlinko } from "@/lib/plinko";
import { runWager } from "@/lib/casino-action";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isHeadAdmin } from "@/lib/staff";
import { logAdmin } from "@/lib/adminlog";
import { getPlinkoSettings, savePlinkoSettings } from "@/lib/plinko-settings";

// Who is asking, and whether they are the head administrator (the only one who can change Plinko's settings).
async function viewer() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { id: true, username: true } } }
  });
  return user ? { headAdmin: isHeadAdmin(user), player: user.player } : null;
}

// The current maximum bet for the page. The on/off switch is only sent to the head administrator:
// players see Plinko exactly as normal, and are only told it is closed if they try to bet.
export async function GET() {
  const me = await viewer();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const s = await getPlinkoSettings();
  return NextResponse.json(me.headAdmin ? { maxBet: s.maxBet, open: s.open, canManage: true } : { maxBet: s.maxBet });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);

  // The head administrator's controls: open or close Plinko, and set its maximum bet, for every city at once.
  if (body?.action === "settings") {
    const me = await viewer();
    if (!me?.headAdmin || !me.player) return NextResponse.json({ error: "Only the head administrator can change Plinko." }, { status: 403 });
    const before = await getPlinkoSettings();
    const saved = await savePlinkoSettings({ open: body.open, maxBet: body.maxBet });
    if ("error" in saved) return NextResponse.json({ error: saved.error }, { status: 400 });
    const changes: string[] = [];
    if (saved.open !== before.open) changes.push(saved.open ? "opened Plinko" : "closed Plinko");
    if (saved.maxBet !== before.maxBet) changes.push(`set the Plinko maximum bet to £${saved.maxBet.toLocaleString("en-GB")}`);
    if (changes.length) await logAdmin(me.player.id, me.player.username, "plinko", "", `Plinko (every city): ${changes.join(", ")}.`);
    return NextResponse.json({ ok: true, maxBet: saved.maxBet, open: saved.open, canManage: true });
  }

  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const bet = Number(body?.bet);

  try {
    const outcome = dropPlinko(Number(body?.rows), String(body?.risk ?? ""));
    return runWager("Plinko", bet, outcome, outcome.multiplier);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Choose how many rows and how much risk." },
      { status: 400 }
    );
  }
}
