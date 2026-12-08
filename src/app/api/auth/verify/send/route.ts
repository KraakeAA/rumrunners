import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { sendVerification } from "@/lib/verify";
import { tooMany } from "@/lib/ratelimit";

// "Send me the e-mail again" from the Account tab.
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (tooMany(`verify:${userId}`, 5, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many e-mails requested. Try again in an hour." }, { status: 429 });
  }
  const error = await sendVerification(userId);
  if (error) return NextResponse.json({ error }, { status: 400 });
  return NextResponse.json({ ok: true, message: "E-mail sent. Check your inbox and junk folder." });
}
