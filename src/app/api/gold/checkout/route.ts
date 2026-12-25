import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

// Gold packs are gone: gold is now sold as bonds, which are bought at /api/bonds/checkout.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({ error: "Gold is now sold as bonds. Open the Bonds page." }, { status: 410 });
}
