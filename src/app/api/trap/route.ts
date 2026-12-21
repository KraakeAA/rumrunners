import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { raise } from "@/lib/botwatch";

// The honeypot. A real player can never see or tap the hidden button that calls this (see components/Honeypot.tsx),
// so anyone who does is a script reading the page code. They go straight to The Sewer.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ ok: false }, { status: 401 });
  await raise(userId, "honeypot", "Pressed a hidden button that no real player can see or reach.", true);
  // A normal-looking answer, so a script learns nothing from it.
  return NextResponse.json({ ok: true });
}
