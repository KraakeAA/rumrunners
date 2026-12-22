import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

// Runs before every /api call. It does three cheap jobs:
//  1. Refuses state-changing calls that come from another website (a cross-site forgery).
//  2. Caps how fast one player (or one address, if signed out) can call the game, so a script can't hammer it.
//  3. Tells the route what kind of call it is (x-rr-m), which the bot watcher in lib/botwatch.ts uses.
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

// The actions a scripter would repeat. The game page sends a signed ticket with each (see lib/actiontoken.ts).
// For now it is only watched: the result goes to the route in x-rr-tok and nothing is refused here.
const TOKEN_PATHS = ["/api/game/crime", "/api/game/crime/major", "/api/game/autotheft", "/api/gym"];
const TOKEN_LIFE_MS = 60 * 60_000;
let hmacKey: CryptoKey | null = null;
function b64url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function tokenState(raw: string | null, userId: string): Promise<"ok" | "missing" | "bad" | "old"> {
  if (!raw) return "missing";
  const dot = raw.indexOf(".");
  if (dot < 1) return "bad";
  const at = Number(raw.slice(0, dot));
  const sig = raw.slice(dot + 1);
  if (!Number.isFinite(at)) return "bad";
  try {
    if (!hmacKey) hmacKey = await crypto.subtle.importKey("raw", key as unknown as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = b64url(await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(`rr-act:${userId}:${at}`) as unknown as BufferSource));
    if (mac.length !== sig.length) return "bad";
    let diff = 0;
    for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ sig.charCodeAt(i);
    if (diff !== 0) return "bad";
  } catch {
    return "bad";
  }
  const age = Date.now() - at;
  if (age > TOKEN_LIFE_MS || age < -60_000) return "old";
  return "ok";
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

  // The route reads this to know the call type. It is set here, so a caller can't fake it.
  const headers = new Headers(req.headers);
  // Poker tables and the heartbeat call on a timer by design, so they are not judged for robotic rhythm.
  const timed = path.startsWith("/api/poker") || path === "/api/presence" || path === "/api/timers" || path === "/api/pulse" || path === "/api/chat/extras";
  headers.set("x-rr-m", writes && !timed ? "W" : "R");
  headers.set("x-rr-p", path);
  // Always cleared first, so a caller can't send their own. Only set for signed-in calls to the watched actions.
  headers.delete("x-rr-tok");
  if (writes && who.startsWith("u:") && TOKEN_PATHS.includes(path)) {
    headers.set("x-rr-tok", await tokenState(req.headers.get("x-rr-t"), who.slice(2)));
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/api/:path*"] };
