import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { noteAction } from "@/lib/botwatch";
import { SCRIPT_JAIL_REASON } from "@/lib/scripters";

// Casino and betting calls. They count for rate limits and the Sewer, but not for the robot-rhythm checks.
const GAMBLING = ["/api/game/slots", "/api/game/roulette", "/api/game/blackjack", "/api/game/keno", "/api/game/plinko", "/api/game/racetrack", "/api/sportsbook", "/api/venues/casino"];

const secret = process.env.SESSION_SECRET;

if (!secret || secret.length < 32) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be at least 32 characters.");
  }
}

const key = new TextEncoder().encode(
  secret || "development-only-secret-change-this-now"
);

export async function createSession(userId: string) {
  // The sign-in carries the account's "version". If the password changes or the player signs out everywhere, the
  // version goes up and every older sign-in stops working.
  const acc = await prisma.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } });
  const token = await new SignJWT({ userId, sv: acc?.sessionVersion ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(key);

  const jar = await cookies();

  jar.set("rr_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });
}

export async function getSessionUserId(): Promise<string | null> {
  const token = (await cookies()).get("rr_session")?.value;

  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, key);

    if (typeof payload.userId !== "string") return null;

    // A banned account counts as signed out. A temporary ban that has run out is lifted here.
    const account = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { banned: true, banUntil: true, sessionVersion: true, humanCheckAt: true, player: { select: { jailUntil: true, jailReason: true } } }
    });
    if (!account) return null;
    // A sign-in made before the last password change or "sign out everywhere" no longer counts.
    if ((typeof payload.sv === "number" ? payload.sv : 0) !== account.sessionVersion) return null;
    if (account.banned) {
      if (account.banUntil && account.banUntil.getTime() <= Date.now()) {
        await prisma.user.update({
          where: { id: payload.userId },
          data: { banned: false, banReason: null, bannedAt: null, banUntil: null, banCategory: null, bannedBy: null }
        });
      } else {
        return null;
      }
    }

    // Is this a call that changes something? (The middleware marks it, so a caller can't fake it.)
    let write = false;
    let where = "";
    let tok = "";
    try {
      const h = await headers();
      write = h.get("x-rr-m") === "W";
      where = h.get("x-rr-p") ?? "";
      tok = h.get("x-rr-tok") ?? "";
    } catch {
      /* not inside a request */
    }
    if (write) {
      // Someone the game suspects of using a script must pass the human check first (see /api/human).
      if (account.humanCheckAt) return null;
      // And while they are serving time in The Sewer they can do nothing at all: no crimes, no gambling, nothing.
      const pj = account.player;
      if (pj && pj.jailReason === SCRIPT_JAIL_REASON && pj.jailUntil && pj.jailUntil.getTime() > Date.now()) return null;
      // Gambling is not judged for robotic rhythm (people spin and deal quickly and steadily), but the Sewer and the human check above still stop it.
      if (!GAMBLING.some((g) => where === g || where.startsWith(g + "/"))) noteAction(payload.userId, where, tok);
    }

    return payload.userId;
  } catch {
    return null;
  }
}

// The signed-in account even if it is banned, so a banned player can be shown their ban screen.
export async function getRawSessionUserId(): Promise<string | null> {
  const token = (await cookies()).get("rr_session")?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    return typeof payload.userId === "string" ? payload.userId : null;
  } catch {
    return null;
  }
}

// When the current sign-in was made (the moment of the last login), or null if there is none.
export async function getSessionStart(): Promise<Date | null> {
  const token = (await cookies()).get("rr_session")?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    return typeof payload.iat === "number" ? new Date(payload.iat * 1000) : null;
  } catch {
    return null;
  }
}

export async function destroySession() {
  (await cookies()).delete("rr_session");
}

// Cancels every sign-in this account has, on every device. Used when the password changes.
export async function revokeSessions(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
}
