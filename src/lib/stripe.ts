// Talking to Stripe without the Stripe package: Stripe's API takes plain form posts, and its webhooks are
// signed with an HMAC we can check with Node's own crypto. Server only.
//
// Railway variables needed:
//   STRIPE_SECRET_KEY      sk_test_... while testing, sk_live_... for real sales
//   STRIPE_WEBHOOK_SECRET  whsec_... from the webhook you add in the Stripe dashboard
//   APP_URL                optional, the site address (defaults to https://www.rumrunners.uk)
import { createHmac, timingSafeEqual } from "crypto";

export const APP_URL = (process.env.APP_URL || "https://www.rumrunners.uk").replace(/\/+$/, "");

// Real-money sales are open only once the secret key is set on Railway.
export function stripeReady(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

// POST to the Stripe API. Nested fields are written the way Stripe expects, e.g. "metadata[gold]".
export async function stripePost<T = Record<string, unknown>>(path: string, fields: Record<string, string | number>): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_NOT_SET");
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) body.append(k, String(v));
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!r.ok) throw new Error(`STRIPE:${j.error?.message ?? r.status}`);
  return j;
}

// Checks the Stripe-Signature header against the raw request body. Refuses anything older than 5 minutes.
export function stripeSignatureOk(raw: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!header || !secret) return false;
  let t = 0;
  const sigs: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=", 2);
    if (k === "t") t = Number(v);
    else if (k === "v1" && v) sigs.push(v);
  }
  if (!t || sigs.length === 0 || Math.abs(nowSec - t) > 300) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`, "utf8").digest("hex"), "utf8");
  return sigs.some((s) => {
    const got = Buffer.from(s, "utf8");
    return got.length === want.length && timingSafeEqual(got, want);
  });
}
