// Bank membership: perks for keeping a lot of money in the bank. Five tiers, set by the money in the bank (not cash).
//  - You become a member the moment the bank holds the money; the perks switch on 24 hours later.
//  - If the bank drops below the tier you hold, the perks stop at once; you have 24 hours to put the money back (perks return straight away) or you fall to the tier the bank covers.
// Kept as one row in the Settings table per player (key bank-member-<playerId>), so no database change is needed.

export type MemberTier = {
  name: string;
  min: number; // money in the bank
  jail: number; // share taken off every jail sentence
  travel: number; // share taken off trains and drives
  crime: number; // points added to a crime's success chance
  gym: number; // extra share of gym XP
  perks: string; // the line shown on the Perks screen
};

export const MEMBER_TIERS: MemberTier[] = [
  { name: "Bronze", min: 1_000_000, jail: 0.05, travel: 0, crime: 0, gym: 0, perks: "Jail sentences 5% shorter" },
  { name: "Silver", min: 10_000_000, jail: 0.1, travel: 0.1, crime: 0, gym: 0.05, perks: "Jail 10% shorter · trains and drives 10% quicker · 5% more from the gym" },
  { name: "Gold", min: 30_000_000, jail: 0.15, travel: 0.15, crime: 2, gym: 0.05, perks: "Jail 15% shorter · trains and drives 15% quicker · +2 crime success · gym 5%" },
  { name: "Platinum", min: 100_000_000, jail: 0.2, travel: 0.2, crime: 3, gym: 0.1, perks: "Jail 20% shorter · trains and drives 20% quicker · +3 crime success · gym 10%" },
  { name: "Diamond", min: 300_000_000, jail: 0.25, travel: 0.25, crime: 5, gym: 0.1, perks: "Jail 25% shorter · trains and drives 25% quicker · +5 crime success · gym 10%" }
];

export const GRACE_MS = 24 * 60 * 60 * 1000;
export const memberKey = (playerId: string) => `bank-member-${playerId}`;

// Highest tier (1 to 5) this much money in the bank reaches, or 0.
export function tierFor(bank: number): number {
  let t = 0;
  for (let i = 0; i < MEMBER_TIERS.length; i++) if (bank >= MEMBER_TIERS[i].min) t = i + 1;
  return t;
}

// The perks of a tier level (0 = none).
export function perksOf(level: number): MemberTier | null {
  return level >= 1 && level <= MEMBER_TIERS.length ? MEMBER_TIERS[level - 1] : null;
}

// t: the tier you are a member of (set the moment the bank holds the money).
// p: the tier whose perks are working. a: when t's perks switch on (0 = already on), 24 hours after joining or moving up.
// w: when the 24 hours to put money back runs out (0 = not running).
export type MemberState = { t: number; p: number; a: number; w: number };
const NONE: MemberState = { t: 0, p: 0, a: 0, w: 0 };

type Db = {
  setting: {
    findUnique: (args: any) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    upsert: (args: any) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    delete: (args: any) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  player: { findUnique: (args: any) => Promise<any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
};

export function parseMember(value: string | null | undefined): MemberState {
  try {
    const o = JSON.parse(String(value ?? ""));
    const tier = (x: unknown) => {
      const n = Math.floor(Number(x));
      return n >= 1 && n <= MEMBER_TIERS.length ? n : 0;
    };
    const ms = (x: unknown) => {
      const n = Math.floor(Number(x));
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    const t = tier(o?.t);
    return t ? { t, p: tier(o?.p), a: ms(o?.a), w: ms(o?.w) } : { ...NONE };
  } catch {
    return { ...NONE };
  }
}

// The tier whose perks are working at this moment.
export function perkLevel(s: MemberState, now = Date.now()): number {
  return s.a && now < s.a ? s.p : s.t;
}

async function save(db: Db, playerId: string, s: MemberState) {
  if (s.t < 1) {
    await db.setting.delete({ where: { key: memberKey(playerId) } }).catch(() => undefined);
    return;
  }
  const value = JSON.stringify(s);
  await db.setting.upsert({ where: { key: memberKey(playerId) }, create: { key: memberKey(playerId), value }, update: { value } });
}

// Where the membership stands now. Pass the bank balance to let it start or raise a membership (a deposit, or the bank screen);
// without it only a member's row is looked at. Starts, clears or ends the 24 hours to put money back as the balance says.
export async function memberState(db: Db, playerId: string, now = Date.now(), bankNow?: number): Promise<MemberState> {
  const row = await db.setting.findUnique({ where: { key: memberKey(playerId) } });
  if (!row && bankNow === undefined) return { ...NONE };
  const was = row ? parseMember(row.value) : { ...NONE };
  let bank = bankNow;
  if (bank === undefined) {
    const p = await db.player.findUnique({ where: { id: playerId }, select: { bank: true } });
    bank = Number(p?.bank ?? 0);
  }
  const s = { ...was };
  const covers = tierFor(bank);
  // Perks that were waiting have come on.
  if (s.a && now >= s.a) {
    s.p = s.t;
    s.a = 0;
  }
  if (covers > s.t) {
    // A new or higher membership starts at once; its perks follow 24 hours later (the old perks keep working until then).
    s.p = s.t > 0 ? s.p : 0;
    s.t = covers;
    s.a = now + GRACE_MS;
    s.w = 0;
  } else if (s.t > 0 && bank >= MEMBER_TIERS[s.t - 1].min) {
    s.w = 0; // the money is back (or never left)
  } else if (s.t > 0) {
    if (!s.w) s.w = now + GRACE_MS; // it has dropped: 24 hours to put it back
    else if (now >= s.w) {
      s.t = covers; // too late: down to what the bank now covers, or nothing
      s.p = Math.min(s.p, s.t);
      s.a = 0;
      s.w = 0;
    }
  }
  if (s.t !== was.t || s.p !== was.p || s.a !== was.a || s.w !== was.w) await save(db, playerId, s);
  return s;
}

// The tier whose perks are working for this player right now (0 = none). Cheap for a man with no membership.
// Perks only work while the bank actually holds the tier's money: drop below it and they stop at once.
// (The 24 hours only protects the membership, so putting the money back brings the perks straight back.)
export async function memberLevel(db: Db, playerId: string, now = Date.now()): Promise<number> {
  try {
    const level = perkLevel(await memberState(db, playerId, now), now);
    if (level < 1) return 0;
    const p = await db.player.findUnique({ where: { id: playerId }, select: { bank: true } });
    return Math.min(level, tierFor(Number(p?.bank ?? 0)));
  } catch {
    return 0;
  }
}
