import { createHmac } from "crypto";

// A small signed "ticket" that the open game page fetches and sends with the actions a scripter would want to repeat
// (crimes, major crimes, auto theft, the gym). It proves the call came from a game page that was loaded, not from a
// program calling the server directly. The middleware checks it (src/middleware.ts). Tied to one account, lasts an hour.
// Right now it only WATCHES: nothing is ever blocked for a missing ticket (see lib/botwatch.ts).
const secret = process.env.SESSION_SECRET || "development-only-secret-change-this-now";

export const TOKEN_LIFE_MS = 60 * 60_000;

export function makeActionToken(userId: string): string {
  const at = Date.now();
  const sig = createHmac("sha256", secret).update(`rr-act:${userId}:${at}`).digest("base64url");
  return `${at}.${sig}`;
}
