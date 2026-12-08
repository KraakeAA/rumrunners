import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";

export const VERIFY_MESSAGE = "Verify your e-mail address first. Open the Account tab in your profile to get the link.";
export const SITE_URL = (process.env.APP_URL || "https://rumrunners.uk").replace(/\/$/, "");
export const VERIFY_LINK_HOURS = 24;
export const VERIFY_RESEND_SECONDS = 60;

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

// Makes a fresh link, stores its hash and e-mails it. Returns an error message, or null if it went.
export async function sendVerification(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerifiedAt: true, emailVerifySentAt: true, player: { select: { username: true } } }
  });
  if (!user) return "Account not found.";
  if (user.emailVerifiedAt) return "Your e-mail is already verified.";

  const since = user.emailVerifySentAt ? (Date.now() - user.emailVerifySentAt.getTime()) / 1000 : Infinity;
  if (since < VERIFY_RESEND_SECONDS) {
    return `Wait ${Math.ceil(VERIFY_RESEND_SECONDS - since)} seconds before asking for another e-mail.`;
  }

  const token = randomBytes(32).toString("hex");
  await prisma.user.update({
    where: { id: userId },
    data: { emailVerifyToken: hash(token), emailVerifySentAt: new Date() }
  });

  const link = `${SITE_URL}/verify-email?token=${token}`;
  const name = user.player?.username ?? "there";
  const ok = await sendEmail(
    user.email,
    "Confirm your e-mail address - Rumrunners",
    emailHtml(name, link),
    `Hello ${name},\n\nWelcome to Rumrunners. Confirm your e-mail address by opening this link (it works once, for ${VERIFY_LINK_HOURS} hours):\n${link}\n\nIf you did not create a Rumrunners account, ignore this e-mail and nothing will happen.\n\nRumrunners · Britain, 1933 · rumrunners.uk`
  );
  return ok ? null : "Could not send the e-mail just now. Try again in a minute.";
}

// Checks a link token. "ok" verified the account; "expired" and "invalid" did not.
export async function confirmToken(token: string): Promise<"ok" | "expired" | "invalid"> {
  if (!/^[a-f0-9]{64}$/.test(token)) return "invalid";
  const user = await prisma.user.findUnique({
    where: { emailVerifyToken: hash(token) },
    select: { id: true, emailVerifySentAt: true }
  });
  if (!user?.emailVerifySentAt) return "invalid";
  if (Date.now() - user.emailVerifySentAt.getTime() > VERIFY_LINK_HOURS * 3_600_000) return "expired";
  // The token is cleared in the same step, so a link only ever works once.
  const done = await prisma.user.updateMany({
    where: { id: user.id, emailVerifyToken: hash(token) },
    data: { emailVerifiedAt: new Date(), emailVerifyToken: null }
  });
  return done.count === 1 ? "ok" : "invalid";
}

function emailHtml(name: string, link: string): string {
  const safe = name.replace(/[^a-zA-Z0-9_]/g, "");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Confirm your e-mail</title></head>
<body style="margin:0;padding:0;background:#ece4cf;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#ece4cf;">Confirm your e-mail to start your life of crime. The link works once, for ${VERIFY_LINK_HOURS} hours.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece4cf;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#f7efdb;border:1px solid #b0904a;border-radius:10px;overflow:hidden;">
<tr><td align="center" style="background:#1d2823;padding:26px 20px 22px;border-bottom:3px solid #b0904a;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:11px;letter-spacing:3px;color:#c9a95a;">BRITAIN &middot; 1933</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:bold;color:#f7efdb;margin-top:6px;">Rumrunners</div>
</td></tr>
<tr><td style="padding:30px 28px 8px;font-family:Georgia,'Times New Roman',serif;color:#2b2416;font-size:16px;line-height:1.55;">
<div style="font-size:22px;font-weight:bold;color:#4d3d1c;margin-bottom:14px;">Welcome, ${safe}.</div>
Before you can post on the forum and take part in the wider game, we need to confirm this is your e-mail address. It takes one tap.
</td></tr>
<tr><td align="center" style="padding:20px 28px 10px;">
<a href="${link}" style="display:inline-block;background:#8a7038;background-image:linear-gradient(#8a7038,#4d3d1c);color:#f7efdb;font-family:Georgia,'Times New Roman',serif;font-size:16px;font-weight:bold;text-decoration:none;padding:14px 34px;border-radius:26px;border:1px solid #b0904a;">Confirm my e-mail</a>
</td></tr>
<tr><td style="padding:14px 28px 4px;font-family:Georgia,'Times New Roman',serif;color:#5a4f38;font-size:13px;line-height:1.5;">
This link works <b>once</b> and expires in <b>${VERIFY_LINK_HOURS} hours</b>. If it has run out, open the Account tab in the game and ask for a new one.
</td></tr>
<tr><td style="padding:14px 28px 6px;font-family:Arial,Helvetica,sans-serif;color:#7a6d52;font-size:12px;line-height:1.5;">
Button not working? Copy this address into your browser:<br><span style="word-break:break-all;color:#4d3d1c;">${link}</span>
</td></tr>
<tr><td style="padding:18px 28px 26px;">
<div style="border-top:1px solid #d9cba5;padding-top:14px;font-family:Arial,Helvetica,sans-serif;color:#7a6d52;font-size:12px;line-height:1.5;">
Didn&rsquo;t create a Rumrunners account? You can safely ignore this e-mail. Nothing will happen and no account will be verified.<br><br>
Rumrunners &middot; <a href="${SITE_URL}" style="color:#4d3d1c;">rumrunners.uk</a>
</div></td></tr>
</table></td></tr></table></body></html>`;
}
