import { NextResponse } from "next/server";
import { confirmToken } from "@/lib/verify";
import { clientIp, tooMany } from "@/lib/ratelimit";

// The confirm button on /verify-email posts here. It has to be a button press (a POST),
// not just opening the link, so mail scanners that pre-open links can't verify an account.
export async function POST(req: Request) {
  if (tooMany(`verify-confirm:${clientIp(req)}`, 10, 10 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  }
  const data = await req.json().catch(() => null);
  const token = typeof data?.token === "string" ? data.token : "";
  const result = await confirmToken(token).catch(() => "invalid" as const);
  if (result === "ok") return NextResponse.json({ ok: true });
  return NextResponse.json(
    {
      error:
        result === "expired"
          ? "That link has expired. Open the Account tab in the game and ask for a new e-mail."
          : "That link is not valid, or has already been used. Open the Account tab in the game to get a new one."
    },
    { status: 400 }
  );
}
