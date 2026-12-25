import { NextResponse } from "next/server";
import { chaosStatus } from "@/lib/chaos";

// Is chaos mode on, and how many milliseconds ago did this round start? Read by the message on every player's screen.
export async function GET() {
  const s = await chaosStatus().catch(() => ({ on: false, since: "0" }));
  const age = s.on ? Math.max(0, Date.now() - Number(s.since || 0)) : 0;
  return NextResponse.json({ ...s, age }, { headers: { "Cache-Control": "no-store" } });
}
