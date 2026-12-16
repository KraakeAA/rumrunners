import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isHeadAdmin } from "@/lib/staff";
import { logAdmin } from "@/lib/adminlog";
import { CITIES } from "@/lib/venues";
import { currentRaid, setRaid } from "@/lib/raids";

// The police raid going on now (or null), for the Cities page and the Crimes page.
// The head administrator can also start a raid by hand or call one off.

async function viewerOf() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  return prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { id: true, username: true, currentCity: true } } }
  });
}

export async function GET() {
  const viewer = await viewerOf();
  if (!viewer?.player) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const raid = await currentRaid();
  return NextResponse.json({ raid, city: viewer.player.currentCity, staff: isHeadAdmin(viewer) });
}

export async function POST(req: Request) {
  const viewer = await viewerOf();
  if (!viewer?.player || !isHeadAdmin(viewer)) return NextResponse.json({ error: "Head administrator only." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  if (action === "start") {
    const asked = String(body.city ?? "");
    const city = CITIES.includes(asked) ? asked : CITIES[Math.floor(Math.random() * CITIES.length)];
    const raid = await setRaid(city);
    await logAdmin(viewer.player.id, viewer.player.username, "raid", "", `Started a police raid in ${city}`);
    return NextResponse.json({ ok: true, message: `Police raid started in ${city} for 15 minutes.`, raid, city: viewer.player.currentCity, staff: true });
  }
  if (action === "end") {
    await setRaid(null);
    await logAdmin(viewer.player.id, viewer.player.username, "raid", "", "Called off the police raid");
    return NextResponse.json({ ok: true, message: "The raid has been called off.", raid: null, city: viewer.player.currentCity, staff: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
