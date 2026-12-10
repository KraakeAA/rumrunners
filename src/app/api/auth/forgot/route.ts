import { NextResponse } from "next/server";
import { sendPasswordReset } from "@/lib/reset";
import { clientIp, tooMany } from "@/lib/ratelimit";

// "I forgot my password" on /lost-password. The answer is always the same whether or not the account exists.
const REPLY = { ok: true, message: "If that account exists, an e-mail with a reset link is on its way. Check your inbox and junk folder." };

export async function POST(req: Request) {
  const data = await req.json().catch(() => null);
  const login = typeof data?.login === "string" ? data.login.trim().slice(0, 254) : "";
  if (!login) return NextResponse.json({ error: "Enter your username or e-mail address." }, { status: 400 });

  if (tooMany(`forgot:ip:${clientIp(req)}`, 6, 15 * 60_000) || tooMany(`forgot:who:${login.toLowerCase()}`, 4, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many requests. Wait a little while and try again." }, { status: 429 });
  }

  try {
    await sendPasswordReset(login);
  } catch (e) {
    console.error("Password reset request failed:", e);
  }
  return NextResponse.json(REPLY);
}
