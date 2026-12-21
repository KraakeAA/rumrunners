// Watches HOW a player acts, not just what they do, to spot scripts and macros. Server only.
// A person taps unevenly and sleeps. A script clicks to a clock and never stops. Signs checked:
//  - Rhythm: 80 actions in 10 minutes whose gaps are almost identical (a timer firing). Puts the account in The Sewer.
//  - Fake taps: the page reports clicks that were not real finger or mouse events (see /api/pulse). Same.
//  - Timing: the same action repeated with an almost identical gap every time, to the thousandth of a second, which is
//    what a script waiting out a cooldown does. A person is early or late by a different amount each time. Puts the account in The Sewer.
//  - No page: lots of actions but no heartbeat from the game page (a raw script). Flag for an admin only.
// The timings are kept in memory only and are never stored.
import { prisma } from "@/lib/prisma";
import { staffLevel } from "@/lib/staff";
import { FIRST_SENTENCE_SECONDS, REPEAT_SENTENCE_SECONDS, SCRIPT_JAIL_REASON } from "@/lib/scripters";

const times = new Map<string, number[]>();
const byPath = new Map<string, number[]>();
const lastFlag = new Map<string, number>();
const lastPulse = new Map<string, number>();
// The last few minutes of watched actions (crimes, auto theft, gym) and whether each carried a good ticket.
const tickets = new Map<string, { t: number; ok: boolean; why: string }[]>();
const SIX_HOURS = 6 * 60 * 60_000;
const WEEK = 7 * 24 * 60 * 60_000;

function regular(ts: number[]): { n: number; mean: number; cv: number } {
  const gaps: number[] = [];
  for (let i = 1; i < ts.length; i++) gaps.push(ts[i] - ts[i - 1]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length);
  return { n: gaps.length, mean, cv: mean > 0 ? sd / mean : 1 };
}

// Records a flag. With sewer = true the player is also locked in The Sewer and must pass the two human checks.
export async function raise(userId: string, kind: string, detail: string, sewer: boolean) {
  const k = `${userId}:${kind}`;
  const now = Date.now();
  if (now - (lastFlag.get(k) ?? 0) < SIX_HOURS) return;
  lastFlag.set(k, now);
  try {
    const me = await prisma.player.findUnique({
      where: { userId },
      select: { id: true, username: true, isNpc: true, user: { select: { isAdmin: true, staffRole: true } } }
    });
    if (!me || me.isNpc) return;
    // Staff are never locked up by the watcher; they are only noted.
    const staff = staffLevel(me.user) > 0;
    if (!sewer || staff) {
      await prisma.securityFlag.create({ data: { userId, username: me.username, kind, detail: staff && sewer ? `${detail} (staff, not jailed)` : detail } });
      return;
    }
    const before = await prisma.securityFlag.count({
      where: { userId, jailUntil: { not: null }, createdAt: { gt: new Date(now - WEEK) } }
    });
    const offence = before + 1;
    const seconds = offence === 1 ? FIRST_SENTENCE_SECONDS : REPEAT_SENTENCE_SECONDS;
    const until = new Date(now + seconds * 1000);
    await prisma.$transaction([
      prisma.player.update({
        where: { id: me.id },
        data: { jailUntil: until, jailReason: SCRIPT_JAIL_REASON, jailSecurity: 5, selfBustUsed: true }
      }),
      prisma.user.update({ where: { id: userId }, data: { humanCheckAt: new Date() } }),
      prisma.securityFlag.create({
        data: { userId, username: me.username, kind, detail: `${detail} Offence ${offence} in 7 days.`, jailUntil: until, offence }
      })
    ]);
    // A third offence in a week is serious: tell the admins separately.
    if (offence >= 3) {
      await prisma.securityFlag.create({ data: { userId, username: me.username, kind: "repeat-scripter", detail: `Caught ${offence} times in 7 days. Consider a ban.` } });
    }
  } catch (e) {
    console.error("Bot watch could not save a flag:", e);
  }
}

// The game page sends a heartbeat now and then (see /api/pulse). A real player always has one.
export function notePulse(userId: string): void {
  lastPulse.set(userId, Date.now());
  if (lastPulse.size > 20000) {
    const cut = Date.now() - 30 * 60_000;
    for (const [k, v] of lastPulse) if (v < cut) lastPulse.delete(k);
  }
}

// Called once for every action (a call that changes something) by a signed-in player.
export function noteAction(userId: string, path = "", tok = ""): void {
  const now = Date.now();

  const ts = times.get(userId) ?? [];
  // Some routes look up the signed-in player twice for one tap. Count that as one action.
  if (ts.length > 0 && now - ts[ts.length - 1] < 200) return;
  ts.push(now);
  while (ts.length > 0 && now - ts[0] > 10 * 60_000) ts.shift();
  if (ts.length > 400) ts.splice(0, ts.length - 400);
  times.set(userId, ts);

  if (ts.length >= 80) {
    const r = regular(ts);
    if (r.cv < 0.12 && r.mean < 6000) {
      void raise(userId, "rhythm", `${r.n + 1} actions in 10 minutes, one every ${(r.mean / 1000).toFixed(2)}s, with almost no variation (${r.cv.toFixed(3)}).`, true);
    }
  }

  // Plenty of actions but no sign of the game page being open. Skipped for the first minutes after a restart.
  if (ts.length >= 60 && process.uptime() > 240 && now - (lastPulse.get(userId) ?? 0) > 3 * 60_000) {
    void raise(userId, "no-page", `${ts.length} actions in 10 minutes but no heartbeat from the game page. Possibly a script calling the server directly (or a blocker stopping the page's heartbeat).`, false);
  }

  // Ticket check (watch only, nothing is blocked). The game page sends a signed ticket with crimes, auto theft and the gym.
  // Nearly all of them missing or wrong means the calls are not coming from a loaded game page.
  if (tok) {
    const list = tickets.get(userId) ?? [];
    list.push({ t: now, ok: tok === "ok", why: tok });
    while (list.length > 0 && now - list[0].t > 10 * 60_000) list.shift();
    if (list.length > 200) list.splice(0, list.length - 200);
    tickets.set(userId, list);
    if (list.length >= 20) {
      const bad = list.filter((x) => !x.ok);
      if (bad.length / list.length >= 0.9) {
        const pageOpen = now - (lastPulse.get(userId) ?? 0) <= 3 * 60_000;
        void raise(
          userId,
          "no-token",
          `${bad.length} of ${list.length} crime, auto theft or gym actions in 10 minutes had no valid ticket from the game page. ${
            pageOpen
              ? "The game page IS open and sending its heartbeat, so this may be a page that has not refreshed since the update, or a blocker. Check before acting."
              : "There is also no heartbeat from the game page, which fits a script calling the server directly."
          }`,
          false
        );
      }
    }
  }

  // Timing: look at the gaps between the same kind of action (same address), when each gap is long enough to be a cooldown.
  if (path) {
    const key = `${userId}:${path}`;
    const list = byPath.get(key) ?? [];
    if (list.length > 0 && now - list[list.length - 1] > 3 * 60 * 60_000) list.length = 0; // a long break starts over
    list.push(now);
    if (list.length > 31) list.shift();
    byPath.set(key, list);
    if (list.length >= 31) {
      const gaps: number[] = [];
      for (let k = 1; k < list.length; k++) gaps.push(list[k] - list[k - 1]);
      const mean = gaps.reduce((a, c) => a + c, 0) / gaps.length;
      const sd = Math.sqrt(gaps.reduce((a, c) => a + (c - mean) ** 2, 0) / gaps.length);
      const spread = Math.max(...gaps) - Math.min(...gaps);
      if (Math.min(...gaps) >= 4000 && sd < 70 && spread < 400) {
        void raise(userId, "timing", `${path}: 30 repeats in a row, each ${(mean / 1000).toFixed(2)}s after the last, never more than ${Math.round(spread)}ms apart in timing. A person cannot be that exact.`, true);
      }
    }
  }

  if (times.size > 20000) {
    for (const [k, v] of times) if (now - v[v.length - 1] > 10 * 60_000) times.delete(k);
    for (const [k, v] of tickets) if (v.length === 0 || now - v[v.length - 1].t > 10 * 60_000) tickets.delete(k);
    for (const [k, v] of byPath) if (now - v[v.length - 1] > 3 * 60 * 60_000) byPath.delete(k);
  }
}

// Forget the timing history once a player has passed the check, so old clicks can't flag them again straight away.
export function clearWatch(userId: string): void {
  times.delete(userId);
  tickets.delete(userId);
  for (const k of byPath.keys()) if (k.startsWith(`${userId}:`)) byPath.delete(k);
  // They are free again, so if they start scripting again they can be caught again straight away (a repeat offence).
  for (const k of lastFlag.keys()) if (k.startsWith(`${userId}:`)) lastFlag.delete(k);
}
