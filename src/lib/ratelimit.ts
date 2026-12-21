// A small in-memory limiter: "no more than `max` tries per `windowMs` for this key".
// It is kept in the server's memory, so it resets when the server restarts, which is fine for
// slowing down password guessing and sign-up floods.
const hits = new Map<string, number[]>();

export function tooMany(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return false;
}

// The player's address. The first value in x-forwarded-for is whatever the sender typed, so a script can fake it.
// The proxy in front of us adds the real address at the END of the list, so we read from the end. TRUSTED_PROXY_HOPS
// (default 1) is how many proxies sit in front of the game; raise it if every address looks like a Railway one.
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((x) => x.trim()).filter(Boolean);
    const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
    const pick = parts[Math.max(0, parts.length - hops)];
    if (pick) return pick;
  }
  return (req.headers.get("x-real-ip") ?? "unknown").trim();
}
