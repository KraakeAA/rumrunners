import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { makeActionToken } from "@/lib/actiontoken";

// The game page asks for its ticket here (see components/ScriptWatch.tsx). Signed-out callers get nothing.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({ ok: true, t: makeActionToken(userId) }, { headers: { "Cache-Control": "no-store" } });
}
