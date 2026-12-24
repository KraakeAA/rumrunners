import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { claimDrop } from "@/lib/forumdrop";

type Context = {
  params: Promise<{ giftId: string }>;
};

// A player claims a drop on a topic or a reply, by the drop's own id.
export async function POST(_request: Request, context: Context) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { giftId } = await context.params;
  return claimDrop(userId, { id: giftId });
}
