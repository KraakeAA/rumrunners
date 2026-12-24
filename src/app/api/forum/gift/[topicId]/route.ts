import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { claimDrop } from "@/lib/forumdrop";

type Context = {
  params: Promise<{ topicId: string }>;
};

// A player claims the drop on a forum topic (the website boards use this one). Every item in it is paid at once, once each.
export async function POST(_request: Request, context: Context) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { topicId } = await context.params;
  return claimDrop(userId, { topicId });
}
