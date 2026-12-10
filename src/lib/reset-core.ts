// The rules of the forgotten-password flow, kept free of the database and the e-mail service so they can be tested on their own.
// lib/reset.ts plugs the real database, bcrypt and Resend into these.
import { createHash, randomBytes } from "crypto";

export const RESET_LINK_MINUTES = 60; // a reset link lasts one hour
export const RESET_COOLDOWN_SECONDS = 120; // one reset e-mail per account every 2 minutes
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("hex");

type ResetUser = { id: string; email: string; resetSentAt: Date | null; username: string };

// The two things the flow needs from the database.
export type ResetDb = {
  findUserByLogin(login: string): Promise<ResetUser | null>;
  saveToken(userId: string, tokenHash: string, at: Date): Promise<void>;
  findByToken(tokenHash: string): Promise<{ id: string; resetSentAt: Date | null } | null>;
  // Sets the new password and clears the token, only if that same token is still there. True if it did.
  finishReset(userId: string, tokenHash: string, passwordHash: string): Promise<boolean>;
};

export type ResetMailer = (to: string, username: string, token: string) => Promise<boolean>;

// Asks for a reset e-mail. It never says whether the account exists, so nobody can use it to find out who plays.
// Returns "sent", "skipped" (no such account, or one was sent a moment ago) or "failed" (the mail service refused it).
export async function requestReset(db: ResetDb, mail: ResetMailer, loginRaw: string, now = new Date()): Promise<"sent" | "skipped" | "failed"> {
  const login = loginRaw.trim();
  if (!login || login.length > 254) return "skipped";
  const user = await db.findUserByLogin(login);
  if (!user) return "skipped";
  if (user.resetSentAt && now.getTime() - user.resetSentAt.getTime() < RESET_COOLDOWN_SECONDS * 1000) return "skipped";

  const token = newToken();
  await db.saveToken(user.id, hashToken(token), now);
  const ok = await mail(user.email, user.username, token);
  return ok ? "sent" : "failed";
}

export type ResetResult = "ok" | "invalid" | "expired" | "short" | "long" | "mismatch";

// Uses a link: checks it, then sets the new password. A link works once.
export async function applyReset(
  db: ResetDb,
  hashPassword: (p: string) => Promise<string>,
  token: string,
  password: string,
  confirm: string,
  now = new Date()
): Promise<ResetResult> {
  if (!/^[a-f0-9]{64}$/.test(token)) return "invalid";
  if (password !== confirm) return "mismatch";
  if (password.length < PASSWORD_MIN) return "short";
  if (password.length > PASSWORD_MAX) return "long";

  const th = hashToken(token);
  const user = await db.findByToken(th);
  if (!user || !user.resetSentAt) return "invalid";
  if (now.getTime() - user.resetSentAt.getTime() > RESET_LINK_MINUTES * 60_000) return "expired";

  const done = await db.finishReset(user.id, th, await hashPassword(password));
  return done ? "ok" : "invalid";
}
