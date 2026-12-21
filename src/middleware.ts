import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

// Runs before every /api call. It does three cheap jobs:
//  1. Refuses state-changing calls that come from another website (a cross-site forgery).
//  2. Caps how fast one player (or one address, if signed out) can call the game, so a script can't hammer it.
//  3. Tells the route what kind of call it is (x-rr-m) and which address it is (x-rr-p), which the bot watcher in lib/botwatch.ts uses.
// The counters live in this server's memory. That is enough for one server, and it is as fast as it can be.

const secret = process.env.SESSION_SECRET;
const key = new TextEncoder().encode(secret || "development-only-secret-change-this-now");

const hits = new Map<string, number[]>();
function over(k: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(k, recent);
    return true;
  }
  recent.push(now);
  hits.set(k, recent);
  if (hits.size > 20000) {
    for (const [kk, v] of hits) if (now - v[v.length - 1] > 10 * 60_000) hits.delete(kk);
  }
  return false;
}

function ipOf(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((x) => x.trim()).filter(Boolean);
    const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
    const pick = parts[Math.max(0, parts.length - hops)];
    if (pick) return pick;
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

function sameSite(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");
  if (!origin) {
    // Browsers always say where a cross-site call came from. No origin and "same-origin"/"none" is fine.
    return !fetchSite || fetchSite === "same-origin" || fetchSite === "none" || fetchSite === "same-site";
  }
  let host = "";
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const mine = [req.headers.get("x-forwarded-host"), req.headers.get("host")].filter(Boolean) as string[];
  if (mine.some((m) => m.split(",")[0].trim().toLowerCase() === host.toLowerCase())) return true;
  const extra = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return extra.includes(origin.toLowerCase()) || extra.includes(host.toLowerCase());
}

const tooFast = () =>
  NextResponse.json({ error: "Slow down. You are doing that too fast." }, { status: 429, headers: { "Retry-After": "5" } });

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const method = req.method.toUpperCase();
  const writes = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";

  // Stripe calls us from its own servers and proves itself with a signature instead.
  if (path === "/api/stripe/webhook") return NextResponse.next();

  if (writes && !sameSite(req)) {
    return NextResponse.json({ error: "That request was blocked." }, { status: 403 });
  }

  // Who is calling: the signed-in player if the cookie checks out, otherwise the address.
  let who = "ip:" + ipOf(req);
  const token = req.cookies.get("rr_session")?.value;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, key);
      if (typeof payload.userId === "string") who = "u:" + payload.userId;
    } catch {
      /* a bad cookie counts as signed out */
    }
  }
  const ip = ipOf(req);

  if (writes) {
    // A person can tap fast, but not 25 times in 5 seconds, or 1500 times in 10 minutes.
    if (over(`w5:${who}`, 25, 5_000) || over(`w600:${who}`, 1500, 600_000)) return tooFast();
    // Sign-in, sign-up and password forms: tight, per address.
    if (path.startsWith("/api/auth/") && over(`auth:${ip}`, 40, 60_000)) return tooFast();
    // Signed out callers get far less room.
    if (who.startsWith("ip:") && over(`anon:${ip}`, 60, 60_000)) return tooFast();
  } else if (over(`r60:${who}`, 900, 60_000)) {
    return tooFast();
  }

  // The route reads these to know the call type and address. They are set here, so a caller can't fake them.
  const headers = new Headers(req.headers);
  // Poker tables and the heartbeat call on a timer by design, so they are not judged for robotic rhythm.
  const timed = path.startsWith("/api/poker") || path === "/api/presence" || path === "/api/timers" || path === "/api/pulse";
  headers.set("x-rr-m", writes && !timed ? "W" : "R");
  headers.set("x-rr-p", path);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/api/:path*"] };
