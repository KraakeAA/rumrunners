import { NextResponse } from "next/server";
import { resetPassword } from "@/lib/reset";
import { clientIp, tooMany } from "@/lib/ratelimit";

// The "Set my new password" button on /reset-password posts here. It has to be a button press (a POST),
// not just opening the link, so mail scanners that pre-open links can't use up the link.
const MESSAGES: Record<string, string> = {
  invalid: "That link is not valid, or has already been used. Ask for a new one on the Lost Password page.",
  expired: "That link has expired. Ask for a new one on the Lost Password page.",
  short: "Your new password must be at least 10 characters.",
  long: "Your new password must be no more than 128 characters.",
  mismatch: "The two passwords don't match."
};

export async function POST(req: Request) {
  if (tooMany(`reset:ip:${clientIp(req)}`, 10, 15 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  }
  const data = await req.json().catch(() => null);
  const token = typeof data?.token === "string" ? data.token : "";
  const password = typeof data?.password === "string" ? data.password : "";
  const confirm = typeof data?.confirm === "string" ? data.confirm : "";

  let result: string;
  try {
    result = await resetPassword(token, password, confirm);
  } catch (e) {
    console.error("Password reset failed:", e);
    return NextResponse.json({ error: "Something went wrong. Try again in a minute." }, { status: 500 });
  }
  if (result === "ok") return NextResponse.json({ ok: true, message: "Your password has been changed. You can sign in now." });
  return NextResponse.json({ error: MESSAGES[result] ?? MESSAGES.invalid }, { status: 400 });
}
