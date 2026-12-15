import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { editionFor, ukDay } from "@/lib/herald";

export const dynamic = "force-dynamic";

// The Daily Herald. ?day=YYYY-MM-DD picks an edition from the last week; no day means today's.
export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  // The last 7 UK days, newest first.
  const days: string[] = [];
  for (let i = 0; i < 7; i++) days.push(ukDay(new Date(Date.now() - i * 86_400_000)));
  const asked = new URL(req.url).searchParams.get("day") ?? "";
  const day = days.includes(asked) ? asked : days[0];

  try {
    const edition = await editionFor(day);
    return NextResponse.json({ days, edition }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Herald failed:", error);
    return NextResponse.json({ error: "The presses have jammed. Try again in a moment." }, { status: 500 });
  }
}
