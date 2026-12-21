import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { notePulse, raise } from "@/lib/botwatch";

// The game page calls this every 30 seconds. It says the page is really open, and how many taps in that time were
// real fingers or mouse clicks (the browser marks scripted clicks as "untrusted"). Real players never notice it.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ ok: false }, { status: 401 });
  notePulse(userId);

  const b = await req.json().catch(() => ({}));
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100000, Math.floor(v))) : 0);
  const real = num(b.real);
  const fake = num(b.fake);

  if (b.webdriver === true) {
    void raise(userId, "webdriver", "The browser says it is being controlled by automation (navigator.webdriver).", false);
  }
  // Dozens of scripted clicks and no real ones in half a minute: a macro firing clicks inside the page.
  if (fake >= 40 && real === 0) {
    void raise(userId, "taps", `${fake} scripted clicks and no real taps in 30 seconds.`, true);
  } else if (fake >= 15 && fake > real * 4) {
    void raise(userId, "taps-soft", `${fake} scripted clicks against ${real} real taps in 30 seconds.`, false);
  }
  return NextResponse.json({ ok: true });
}
