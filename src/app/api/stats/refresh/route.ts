// The outside hourly ping (from a free service such as cron-job.org). It makes sure this hour's game statistics
// have been counted, even when nobody is online and the server's own clock isn't running.
// The link needs the secret from the STATS_PING_KEY setting on the host: /api/stats/refresh?key=THE_SECRET
import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { refreshStatsIfDue } from "@/lib/gamestats";

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function GET(req: Request) {
  const secret = process.env.STATS_PING_KEY ?? "";
  if (secret.length < 16) return NextResponse.json({ error: "The hourly ping is not set up." }, { status: 503 });
  const given = new URL(req.url).searchParams.get("key") ?? "";
  if (!same(given, secret)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  try {
    await refreshStatsIfDue(true);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Hourly ping failed:", error);
    return NextResponse.json({ error: "The statistics could not be updated." }, { status: 500 });
  }
}
