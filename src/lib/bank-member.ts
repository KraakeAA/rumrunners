// Bank membership: perks for keeping a lot of money in the bank. Five tiers, set by the money in the bank (not cash).
//  - A tier's perks switch on once you have earned a day's interest with the money there (see earnTier).
//  - If the bank drops below the tier you hold, you have 24 hours to put it back or the perks are lost.
// Kept as one row in the Settings table per player (key bank-member-<playerId>), so no database change is needed.

export type MemberTier = {
  name: string;
  min: number; // money in the bank
  jail: number; // share taken off every jail sentence
  travel: number; // share taken off trains and drives
  crime: number; // points added to a crime's success chance
  gym: number; // extra share of gym XP
  hall?: boolean; // shown in the Bank hall of fame
  perks: string; // the line shown on the Perks screen
};

export const MEMBER_TIERS: MemberTier[] = [
  { name: "Bronze", min: 1_000_000, jail: 0.05, travel: 0, crime: 0, gym: 0, perks: "Jail sentences 5% shorter" },
  { name: "Silver", min: 10_000_000, jail: 0.1, travel: 0.1, crime: 0, gym: 0.05, perks: "Jail 10% shorter · trains and drives 10% quicker · 5% more from the gym" },
  { name: "Gold", min: 30_000_000, jail: 0.15, travel: 0.15, crime: 2, gym: 0.05, perks: "Jail 15% shorter · trains and drives 15% quicker · +2 crime success · gym 5%" },
  { name: "Platinum", min: 100_000_000, jail: 0.2, travel: 0.2, crime: 3, gym: 0.1, perks: "Jail 20% shorter · trains and drives 20% quicker · +3 crime success · gym 10%" },
  { name: "Diamond", min: 300_000_000, jail: 0.25, travel: 0.25, crime: 5, gym: 0.1, hall: true, perks: "Jail 25% shorter · trains and drives 25% quicker · +5 crime success · gym 10% · Bank hall of fame" }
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

export type MemberState = { t: number; w: number }; // tier held, and when the 24 hours run out (0 = not running)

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
    const t = Math.floor(Number(o?.t));
    const w = Math.floor(Number(o?.w));
    return { t: t >= 1 && t <= MEMBER_TIERS.length ? t : 0, w: Number.isFinite(w) && w > 0 ? w : 0 };
  } catch {
    return { t: 0, w: 0 };
  }
}

async function save(db: Db, playerId: string, s: MemberState) {
  if (s.t < 1) {
    await db.setting.delete({ where: { key: memberKey(playerId) } }).catch(() => undefined);
    return;
  }
  const value = JSON.stringify(s);
  await db.setting.upsert({ where: { key: memberKey(playerId) }, create: { key: memberKey(playerId), value }, update: { value } });
}

// Where the membership stands now. Starts, clears or ends the 24 hours as the bank balance says.
export async function memberState(db: Db, playerId: string, now = Date.now(), bankNow?: number): Promise<MemberState> {
  const row = await db.setting.findUnique({ where: { key: memberKey(playerId) } });
  if (!row) return { t: 0, w: 0 };
  const was = parseMember(row.value);
  if (was.t < 1) return { t: 0, w: 0 };
  let bank = bankNow;
  if (bank === undefined) {
    const p = await db.player.findUnique({ where: { id: playerId }, select: { bank: true } });
    bank = Number(p?.bank ?? 0);
  }
  const s = { ...was };
  if (bank >= MEMBER_TIERS[s.t - 1].min) {
    s.w = 0; // the money is back (or never left)
  } else if (!s.w) {
    s.w = now + GRACE_MS; // it has dropped: 24 hours to put it back
  } else if (now >= s.w) {
    s.t = tierFor(bank); // too late: down to what the bank now covers, or nothing
    s.w = 0;
  }
  if (s.t !== was.t || s.w !== was.w) await save(db, playerId, s);
  return s;
}

// The tier whose perks are working for this player right now (0 = none). Cheap for a man with no membership.
export async function memberLevel(db: Db, playerId: string, now = Date.now()): Promise<number> {
  try {
    return (await memberState(db, playerId, now)).t;
  } catch {
    return 0;
  }
}

// Called when a day's interest has just been paid: the balance that sat in the bank for that day earns its tier.
export async function earnTier(db: Db, playerId: string, heldBank: number, now = Date.now()): Promise<void> {
  const earned = tierFor(heldBank);
  if (earned < 1) return;
  const row = await db.setting.findUnique({ where: { key: memberKey(playerId) } });
  const was = row ? parseMember(row.value) : { t: 0, w: 0 };
  if (earned > was.t) await save(db, playerId, { t: earned, w: 0 });
  else if (was.w && heldBank >= MEMBER_TIERS[was.t - 1].min) await save(db, playerId, { t: was.t, w: 0 });
  void now;
}

// Names of the Diamond members, richest first, for the Bank hall of fame.
export async function hallOfFame(db: { setting: { findMany: (a: any) => Promise<any[]> }; player: { findMany: (a: any) => Promise<any[]> } }, now = Date.now()): Promise<string[]> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const rows = await db.setting.findMany({ where: { key: { startsWith: "bank-member-" } } });
  const ids: string[] = [];
  for (const r of rows) {
    const s = parseMember(r.value);
    if (s.t === MEMBER_TIERS.length && (!s.w || s.w > now)) ids.push(String(r.key).slice("bank-member-".length));
  }
  if (ids.length === 0) return [];
  const players = await db.player.findMany({
    where: { id: { in: ids }, incognito: false, health: { gt: 0 } },
    select: { username: true, bank: true },
    orderBy: { bank: "desc" },
    take: 10
  });
  return players.map((p) => String(p.username));
}
