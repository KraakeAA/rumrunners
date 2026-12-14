// Works out which country a player is connecting from, for the flag on their profile. Server only.
// It is checked at most once a day per player, while they are online (see api/presence).
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/ratelimit";
import { cleanCountry } from "@/lib/countries";

const DAY_MS = 24 * 60 * 60 * 1000;

// Addresses that belong to a home or office network, not the internet: no country can be found for them.
function isPrivate(ip: string): boolean {
  return (
    ip === "unknown" ||
    ip === "::1" ||
    ip.startsWith("127.") ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    ip.startsWith("fc") ||
    ip.startsWith("fd") ||
    ip.startsWith("fe80")
  );
}

// Some hosts (Cloudflare, Vercel, CloudFront and others) already say which country the visitor is in.
function fromHeaders(req: Request): string | null {
  for (const h of ["cf-ipcountry", "x-vercel-ip-country", "cloudfront-viewer-country", "x-country-code", "x-geo-country"]) {
    const code = cleanCountry(req.headers.get(h));
    if (code) return code;
  }
  return null;
}

// Otherwise ask country.is, a free lookup that needs no key. Gives up after 3 seconds.
async function fromLookup(ip: string): Promise<string | null> {
  if (isPrivate(ip)) return null;
  try {
    const r = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(3000), cache: "no-store" });
    if (!r.ok) return null;
    const d = (await r.json().catch(() => null)) as { country?: string } | null;
    return cleanCountry(d?.country);
  } catch {
    return null;
  }
}

// Updates the player's country if it hasn't been checked in the last day. Never throws.
export async function refreshCountry(req: Request, playerId: string, checkedAt: Date | null): Promise<void> {
  if (checkedAt && Date.now() - checkedAt.getTime() < DAY_MS) return;
  try {
    const country = fromHeaders(req) ?? (await fromLookup(clientIp(req)));
    // Mark it checked even when nothing was found, so a failed lookup is not tried again on every heartbeat.
    await prisma.player.update({
      where: { id: playerId },
      data: { countryAt: new Date(), ...(country ? { country } : {}) }
    });
  } catch (error) {
    console.error("Country lookup failed:", error);
  }
}
