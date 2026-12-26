// The Safe House (a Racket Pass Gold reward). Pure rules, safe for server and browser.
//
// - A 12-hour time bank every UK day. The clock runs while you are inside and you are put out when it runs dry.
// - While inside, detectives can't find you and nobody can shoot you. Doing anything in the game (a crime, travel,
//   a trade...) wakes you up and you leave.
// - Going in costs £2,000 for every rank level (half that with the tier 10 upgrade).
// - You can't go in while a detective you hired is still hunting someone, for 30 minutes after you shoot someone, for
//   30 minutes after you last came out, while you are the boss, council or an enforcer of a crew whose layers are up,
//   or (in a crew) while anyone in your crew was shot in the last 2 hours.
import { ukDay } from "@/lib/racketpass";

export const SAFE_DAILY_MS = 12 * 60 * 60 * 1000;
export const SAFE_FEE_PER_RANK = 2_000;
export const SAFE_CREW_LOCK_MS = 2 * 60 * 60 * 1000;
export const SAFE_FIRED_LOCK_MS = 30 * 60 * 1000;
export const SAFE_REENTRY_MS = 30 * 60 * 1000; // the wait after coming out before you can go back in
export const SAFE_MIN_MS = 60 * 1000; // less than a minute left in the bank: not worth going in

export type SafeFields = {
  safeEnteredAt: Date | null;
  safeUntil: Date | null;
  safeDay: string | null;
  safeUsedMs: number;
  safeLastIn: Date | null;
  safeLastOut: Date | null;
};

export function safeFee(rankLevel: number, half: boolean): number {
  const fee = SAFE_FEE_PER_RANK * Math.max(1, Math.floor(rankLevel));
  return half ? Math.round(fee / 2) : fee;
}

// Inside right now?
export function inSafeHouse(p: Pick<SafeFields, "safeEnteredAt" | "safeUntil">, now = Date.now()): boolean {
  return Boolean(p.safeEnteredAt && p.safeUntil && p.safeUntil.getTime() > now);
}

// A stay whose time ran out is closed off: its time goes into the day's use. Returns the fields to save, or null
// if nothing needs saving.
export function settleExpired(p: SafeFields, now = Date.now()): Partial<SafeFields> | null {
  if (!p.safeEnteredAt || !p.safeUntil || p.safeUntil.getTime() > now) return null;
  const used = Math.max(0, p.safeUntil.getTime() - p.safeEnteredAt.getTime());
  return {
    safeUsedMs: Math.min(SAFE_DAILY_MS, (p.safeUsedMs ?? 0) + used),
    safeEnteredAt: null,
    safeUntil: null,
    safeLastIn: p.safeEnteredAt,
    safeLastOut: p.safeUntil
  };
}

// Leaving now (or being woken up). Returns the fields to save.
export function leaveFields(p: SafeFields, now = Date.now()): Partial<SafeFields> {
  if (!p.safeEnteredAt) return {};
  const out = Math.min(now, p.safeUntil?.getTime() ?? now);
  const used = Math.max(0, out - p.safeEnteredAt.getTime());
  return {
    safeUsedMs: Math.min(SAFE_DAILY_MS, (p.safeUsedMs ?? 0) + used),
    safeEnteredAt: null,
    safeUntil: null,
    safeLastIn: p.safeEnteredAt,
    safeLastOut: new Date(out)
  };
}

// Time left in today's bank (when outside), or left of this stay (when inside), in ms.
export function bankLeft(p: SafeFields, now = Date.now()): number {
  if (inSafeHouse(p, now)) return Math.max(0, (p.safeUntil as Date).getTime() - now);
  const today = ukDay(now);
  const settled = settleExpired(p, now);
  const usedMs = settled?.safeUsedMs ?? p.safeUsedMs ?? 0;
  const used = p.safeDay === today ? usedMs : 0;
  return Math.max(0, SAFE_DAILY_MS - used);
}

// The stay a moment in time fell in: the one going on, or the last one. Used to hold a detective off until you came out.
export function stayCovering(p: SafeFields, at: number, now = Date.now()): { in: number; out: number } | null {
  if (p.safeEnteredAt && p.safeUntil) {
    const a = p.safeEnteredAt.getTime();
    const b = Math.min(p.safeUntil.getTime(), Math.max(now, a));
    const out = p.safeUntil.getTime() > now ? Number.POSITIVE_INFINITY : b;
    if (at >= a && at < (out === Number.POSITIVE_INFINITY ? Number.POSITIVE_INFINITY : out)) return { in: a, out };
  }
  if (p.safeLastIn && p.safeLastOut) {
    const a = p.safeLastIn.getTime();
    const b = p.safeLastOut.getTime();
    if (at >= a && at < b) return { in: a, out: b };
  }
  return null;
}

export function hm(ms: number): string {
  const m = Math.max(0, Math.ceil(ms / 60_000));
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}
