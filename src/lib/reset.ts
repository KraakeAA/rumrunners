// Forgotten password: plugs the real database, bcrypt and the e-mail service into the rules in reset-core.ts.
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/verify";
import { RESET_LINK_MINUTES, applyReset, requestReset, type ResetDb, type ResetMailer } from "@/lib/reset-core";

const db: ResetDb = {
  // Players can give a username or an e-mail address, the same as on the login screen.
  async findUserByLogin(login) {
    const u = await prisma.user.findFirst({
      where: login.includes("@")
        ? { email: { equals: login, mode: "insensitive" } }
        : { player: { is: { username: { equals: login, mode: "insensitive" } } } },
      select: { id: true, email: true, resetSentAt: true, player: { select: { username: true } } }
    });
    return u ? { id: u.id, email: u.email, resetSentAt: u.resetSentAt, username: u.player?.username ?? "there" } : null;
  },
  async saveToken(userId, tokenHash, at) {
    await prisma.user.update({ where: { id: userId }, data: { resetToken: tokenHash, resetSentAt: at } });
  },
  async findByToken(tokenHash) {
    return prisma.user.findUnique({ where: { resetToken: tokenHash }, select: { id: true, resetSentAt: true } });
  },
  async finishReset(userId, tokenHash, passwordHash) {
    // The token is cleared in the same step, so a link only ever works once.
    const r = await prisma.user.updateMany({
      where: { id: userId, resetToken: tokenHash },
      data: { passwordHash, resetToken: null, sessionVersion: { increment: 1 } }
    });
    return r.count === 1;
  }
};

const mailer: ResetMailer = (to, username, token) => {
  const link = `${SITE_URL}/reset-password?token=${token}`;
  return sendEmail(
    to,
    "Reset your password - Rumrunners",
    resetHtml(username, link),
    `Hello ${username},\n\nSomeone asked to reset the password for your Rumrunners account (username: ${username}). Open this link to choose a new one (it works once, for ${RESET_LINK_MINUTES} minutes):\n${link}\n\nIf this was not you, ignore this e-mail and your password will stay as it is.\n\nRumrunners · Britain, 1933 · rumrunners.uk`
  );
};

export const sendPasswordReset = (login: string) => requestReset(db, mailer, login);
export const resetPassword = (token: string, password: string, confirm: string) =>
  applyReset(db, (p) => bcrypt.hash(p, 12), token, password, confirm);

function resetHtml(name: string, link: string): string {
  const safe = name.replace(/[^a-zA-Z0-9_]/g, "");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Reset your password</title></head>
<body style="margin:0;padding:0;background:#ece4cf;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#ece4cf;">Choose a new password. The link works once, for ${RESET_LINK_MINUTES} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece4cf;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#f7efdb;border:1px solid #b0904a;border-radius:10px;overflow:hidden;">
<tr><td align="center" style="background:#1d2823;padding:26px 20px 22px;border-bottom:3px solid #b0904a;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:11px;letter-spacing:3px;color:#c9a95a;">BRITAIN &middot; 1933</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:bold;color:#f7efdb;margin-top:6px;">Rumrunners</div>
</td></tr>
<tr><td style="padding:30px 28px 8px;font-family:Georgia,'Times New Roman',serif;color:#2b2416;font-size:16px;line-height:1.55;">
<div style="font-size:22px;font-weight:bold;color:#4d3d1c;margin-bottom:14px;">Forgotten your password, ${safe}?</div>
Someone asked to reset the password for your account. Your username is <b>${safe}</b>. Tap the button to choose a new password.
</td></tr>
<tr><td align="center" style="padding:20px 28px 10px;">
<a href="${link}" style="display:inline-block;background:#8a7038;background-image:linear-gradient(#8a7038,#4d3d1c);color:#f7efdb;font-family:Georgia,'Times New Roman',serif;font-size:16px;font-weight:bold;text-decoration:none;padding:14px 34px;border-radius:26px;border:1px solid #b0904a;">Choose a new password</a>
</td></tr>
<tr><td style="padding:14px 28px 4px;font-family:Georgia,'Times New Roman',serif;color:#5a4f38;font-size:13px;line-height:1.5;">
This link works <b>once</b> and expires in <b>${RESET_LINK_MINUTES} minutes</b>. If it has run out, ask for a new one on the Lost Password page.
</td></tr>
<tr><td style="padding:14px 28px 6px;font-family:Arial,Helvetica,sans-serif;color:#7a6d52;font-size:12px;line-height:1.5;">
Button not working? Copy this address into your browser:<br><span style="word-break:break-all;color:#4d3d1c;">${link}</span>
</td></tr>
<tr><td style="padding:18px 28px 26px;">
<div style="border-top:1px solid #d9cba5;padding-top:14px;font-family:Arial,Helvetica,sans-serif;color:#7a6d52;font-size:12px;line-height:1.5;">
Didn&rsquo;t ask for this? You can safely ignore this e-mail. Your password stays exactly as it is.<br><br>
Rumrunners &middot; <a href="${SITE_URL}" style="color:#4d3d1c;">rumrunners.uk</a>
</div></td></tr>
</table></td></tr></table></body></html>`;
}
