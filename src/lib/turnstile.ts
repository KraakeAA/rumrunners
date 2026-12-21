// Cloudflare Turnstile: a free, mostly invisible "are you a person" check. Server only.
// It switches itself on when TURNSTILE_SECRET_KEY (and NEXT_PUBLIC_TURNSTILE_SITE_KEY) are set in Railway.
// With no keys set it does nothing, so the game keeps working until you add them.
export const turnstileOn = () => !!process.env.TURNSTILE_SECRET_KEY;

export async function verifyTurnstile(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (typeof token !== "string" || token.length < 10 || token.length > 4096) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip && ip !== "unknown") body.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(6000)
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    // If Cloudflare can't be reached, let real players in rather than lock everyone out.
    return true;
  }
}
