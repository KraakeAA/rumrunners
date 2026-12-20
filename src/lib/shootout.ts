// Shootouts. When someone fires on a player who is not in a crew, the shot does not land at once: both men get a
// two minute shootout. The man who was shot at picks, in advance or during the two minutes, to Run or to Return fire.
// If he picks nothing, his saved choice plays out when the time is up (or Run, if he has never saved one).
// Crew against crew is not touched: a crew member is still shot in one go, behind his layers (see api/whack).
//
// Nothing here needs a database change. The shootout is kept as rows in the Settings table, and it is settled whenever
// it is touched (a page load, the watcher, a shot, a train, the safe house), the same way the layers are.
import type { Player, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lockPlayerId } from "@/lib/lock";
import { cancelLedOc } from "@/lib/oc";
import { dropCasinosOf, sendWitnessStatements } from "@/lib/death";
import { crewOnDeath } from "@/lib/crew-layers";
import { levelFromXp } from "@/lib/game";
import { notifyPromotion } from "@/lib/promotion";
import { rankFor } from "@/lib/titles";
import { userTag } from "@/lib/mailtext";
import { cleanEquipped, equipmentStats } from "@/lib/store";
import { levelOf } from "@/lib/training";
import { bulletsToKill, regenHealth, rollLuck } from "@/lib/whack";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

export const SHOOTOUT_MS = 2 * 60_000;
export const FIRE_CHOICES = [50, 75, 90, 100] as const;

export type ShootPref = { mode: "run" | "fire"; pct: number };
export const DEFAULT_PREF: ShootPref = { mode: "run", pct: 50 };

export type Shootout = {
  shooterId: string;
  shooterName: string;
  defenderId: string;
  defenderName: string;
  pct: number; // the chance of killing him that the shooter paid for
  city: string;
  startedAt: number;
  endsAt: number;
};

const soKey = (defenderId: string) => `shootout-${defenderId}`;
const byKey = (shooterId: string) => `shootout-by-${shooterId}`;
const prefKey = (playerId: string) => `shootout-pref-${playerId}`;

export function parsePref(raw: string | null | undefined): ShootPref {
  try {
    const v = JSON.parse(raw ?? "") as Partial<ShootPref>;
    const mode = v.mode === "fire" ? "fire" : "run";
    const pct = FIRE_CHOICES.includes(Number(v.pct) as 50 | 75 | 90 | 100) ? Number(v.pct) : 50;
    return { mode, pct };
  } catch {
    return DEFAULT_PREF;
  }
}

function parseShootout(raw: string | null | undefined): Shootout | null {
  try {
    const v = JSON.parse(raw ?? "") as Partial<Shootout>;
    if (!v.shooterId || !v.defenderId || typeof v.endsAt !== "number") return null;
    return {
      shooterId: String(v.shooterId),
      shooterName: String(v.shooterName ?? "Someone"),
      defenderId: String(v.defenderId),
      defenderName: String(v.defenderName ?? "Someone"),
      pct: Number(v.pct) || 50,
      city: String(v.city ?? ""),
      startedAt: Number(v.startedAt) || 0,
      endsAt: v.endsAt
    };
  } catch {
    return null;
  }
}

export async function getPref(db: Db, playerId: string): Promise<ShootPref> {
  const row = await db.setting.findUnique({ where: { key: prefKey(playerId) } });
  return parsePref(row?.value);
}

export async function setPref(db: Db, playerId: string, pref: ShootPref) {
  const value = JSON.stringify(parsePref(JSON.stringify(pref)));
  await db.setting.upsert({ where: { key: prefKey(playerId) }, create: { key: prefKey(playerId), value }, update: { value } });
}

// The shootout this player is in, as the man shot at or the man who fired. Whether or not the time is up.
export async function shootoutOf(db: Db, playerId: string): Promise<{ so: Shootout; role: "defender" | "shooter" } | null> {
  const rows = await db.setting.findMany({ where: { key: { in: [soKey(playerId), byKey(playerId)] } } });
  const asDefender = rows.find((r) => r.key === soKey(playerId));
  if (asDefender) {
    const so = parseShootout(asDefender.value);
    if (so) return { so, role: "defender" };
  }
  const asShooter = rows.find((r) => r.key === byKey(playerId));
  if (asShooter) {
    const row = await db.setting.findUnique({ where: { key: soKey(asShooter.value) } });
    const so = parseShootout(row?.value);
    if (so && so.shooterId === playerId) return { so, role: "shooter" };
  }
  return null;
}

// Is he in a shootout that is still running? (One that has run out but not been settled yet does not lock anything.)
export async function inShootoutNow(db: Db, playerId: string, now = Date.now()): Promise<boolean> {
  const s = await shootoutOf(db, playerId);
  return !!s && s.so.endsAt > now;
}

// The test run. Every player gets one fake shootout, once, the first time they load the game after this goes live: a made-up
// gunman, the full screen takeover, a "you're dead", and then a reveal that it was a test. Nothing on the account changes.
// It is kept as one Setting row per player holding the time it started, so a reload in the middle picks it up again and
// it never comes back afterwards. Set SHOOTOUT_DEMO=off on the server to switch it off.
export const DEMO_MS = 45_000;

export async function demoFor(db: Db, playerId: string, now = Date.now()): Promise<{ msLeft: number } | null> {
  if (process.env.SHOOTOUT_DEMO === "off") return null;
  const key = `shootout-demo-${playerId}`;
  let row = await db.setting.findUnique({ where: { key } });
  if (!row) {
    try {
      row = await db.setting.create({ data: { key, value: String(now) } });
      await db.message.create({
        data: {
          toId: playerId,
          fromName: "The Evening Standard",
          subject: "That was a test",
          body: "If you were just caught in a shootout, that was a test of a new feature. Nobody fired on you, nobody was hurt, and nothing on your account has changed. From now on, if someone with no crew is shot at, they and the shooter get two minutes: run, fight back, or choose in advance on the Whack page what happens if you're not around."
        }
      });
    } catch {
      // Two tabs at once: the other one got there first. Use its start time.
      row = await db.setting.findUnique({ where: { key } });
      if (!row) return null;
    }
  }
  const left = (Number(row.value) || 0) + DEMO_MS - now;
  return left > 0 ? { msLeft: left } : null;
}

// How likely the man shot at is to slip away: his Agility helps, and so does the shooter being the lower rank.
export function escapeChance(agilityLevel: number, shooterRank: number, defenderRank: number): number {
  const raw = 0.35 + 0.015 * Math.max(0, Math.min(30, agilityLevel)) + 0.03 * (defenderRank - shooterRank);
  return Math.max(0.15, Math.min(0.85, raw));
}

// Opens a shootout. The caller has already taken the bullets and checked that neither man is in one.
export async function openShootout(
  tx: Tx,
  shooter: Pick<Player, "id" | "username">,
  defender: Pick<Player, "id" | "username" | "currentCity">,
  pct: number,
  now = new Date()
) {
  const so: Shootout = {
    shooterId: shooter.id,
    shooterName: shooter.username,
    defenderId: defender.id,
    defenderName: defender.username,
    pct,
    city: defender.currentCity,
    startedAt: now.getTime(),
    endsAt: now.getTime() + SHOOTOUT_MS
  };
  const value = JSON.stringify(so);
  await tx.setting.upsert({ where: { key: soKey(defender.id) }, create: { key: soKey(defender.id), value }, update: { value } });
  await tx.setting.upsert({ where: { key: byKey(shooter.id) }, create: { key: byKey(shooter.id), value: defender.id }, update: { value: defender.id } });
  await tx.message.create({
    data: {
      toId: defender.id,
      fromName: "The Evening Standard",
      subject: "Someone is shooting at you!",
      body: `${userTag(shooter.username)} has found you in ${defender.currentCity} and opened fire. You have 2 minutes: run, or return fire. If you do nothing, your saved choice plays out. You can change it on the Whack page.`
    }
  });
  return so;
}

async function clearShootout(tx: Tx, so: Shootout) {
  await tx.setting.deleteMany({ where: { key: { in: [soKey(so.defenderId), byKey(so.shooterId)] } } });
}

async function armourOf(tx: Tx, p: Player) {
  const key = cleanEquipped(p.equipped).protection;
  const level = equipmentStats(cleanEquipped(p.equipped)).protection;
  const row = key ? await tx.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: p.id, itemType: key } } }) : null;
  const condition = row ? row.condition : 0;
  return { row, level, condition, now: condition > 0 ? level : 0 };
}

// A volley that did not kill: it hurts him, protection soaks some of it, and never more than 90% of his health goes.
async function hurt(tx: Tx, p: Player, pct: number, now: Date) {
  const healed = regenHealth(p.health, p.healthAt, now.getTime());
  const armour = await armourOf(tx, p);
  const damage = Math.round(healed.health * Math.min(0.9, (pct / 100) * rollLuck()));
  const worn = armour.level > 0 ? armour.condition : 0;
  const soaked = Math.min(worn, damage);
  const left = Math.max(1, healed.health - (damage - soaked));
  await tx.player.update({ where: { id: p.id }, data: { health: left, healthAt: now, lastShotAt: now } });
  if (armour.row && soaked > 0) await tx.inventoryItem.update({ where: { id: armour.row.id }, data: { condition: worn - soaked } });
  return { hit: healed.health - left, left, soaked };
}

// A kill, with everything a kill does elsewhere (see api/whack): the crew is told, bounties are paid, witnesses speak.
async function kill(tx: Tx, killer: Player, victim: Player, now: Date) {
  await tx.player.update({
    where: { id: victim.id },
    data: { health: 0, healthAt: null, diedAt: now, killedBy: killer.username, lastShotAt: now }
  });
  await cancelLedOc(tx, victim.id, victim.username);
  await dropCasinosOf(tx, victim.id);
  const crewFate = await crewOnDeath(tx, { id: victim.id, username: victim.username, crewId: victim.crewId }, now);
  await sendWitnessStatements(tx, {
    city: victim.currentCity,
        victimId: victim.id,
    victimName: victim.username,
    killer: { id: killer.id, username: killer.username }
  });
  await tx.hunt.updateMany({ where: { targetId: victim.id, status: { in: ["searching", "found"] } }, data: { status: "lost" } });
  await tx.hunt.updateMany({ where: { hunterId: victim.id, status: { in: ["searching", "found"] } }, data: { status: "cancelled" } });
  const newXp = killer.experience + 100;
  const newLevel = Math.max(killer.rankLevel, levelFromXp(newXp));
  await tx.player.update({
    where: { id: killer.id },
    data: { kills: { increment: 1 }, experience: newXp, rankLevel: newLevel, rank: await rankFor(tx, killer.id, newLevel) }
  });
  await notifyPromotion(tx, killer.id, killer.rankLevel, newLevel);
  const prizes = await tx.bounty.findMany({ where: { targetId: victim.id, status: "active" } });
  const reward = prizes.reduce((n, b) => n + b.amount, 0);
  if (reward > 0) {
    await tx.bounty.updateMany({ where: { targetId: victim.id, status: "active" }, data: { status: "paid", claimedBy: killer.username, resolvedAt: now } });
    await tx.player.update({ where: { id: killer.id }, data: { money: { increment: reward } } });
    await tx.message.create({
      data: {
        toId: killer.id,
        fromName: "The Hitlist",
        subject: "Bounty collected",
        body: `You killed ${victim.username} and collected the £${reward.toLocaleString("en-GB")} bounty on his head. It has been added to your cash.`
      }
    });
  }
  return { crewFate, reward };
}

const mail = (tx: Tx, toId: string, subject: string, body: string) =>
  tx.message.create({ data: { toId, fromName: "The Evening Standard", subject, body } });

// Plays the shootout out: now (the man shot at asked for it) or at the end of the two minutes.
export async function resolveShootout(defenderId: string, why: "timeout" | "now"): Promise<void> {
  const first = parseShootout((await prisma.setting.findUnique({ where: { key: soKey(defenderId) } }))?.value);
  if (!first) return;
  await prisma.$transaction(async (tx) => {
    // Lock both men, always in the same order, so two things at once can't tangle.
    for (const id of [first.shooterId, first.defenderId].sort()) await lockPlayerId(tx, id);
    const so = parseShootout((await tx.setting.findUnique({ where: { key: soKey(defenderId) } }))?.value);
    if (!so) return;
    const now = new Date();
    if (why === "timeout" && now.getTime() < so.endsAt) return;

    const S = await tx.player.findUnique({ where: { id: so.shooterId } });
    const D = await tx.player.findUnique({ where: { id: so.defenderId } });
    await clearShootout(tx, so);
    if (!S || !D || D.health <= 0) return;
    if (S.health <= 0) {
      await mail(tx, D.id, "The shooter is gone", `${userTag(so.shooterName)} is dead, so the shootout is over. You are safe.`);
      return;
    }

    const pref = await getPref(tx, D.id);
    const ks = Math.min(95, so.pct) / 100;
    const sName = userTag(S.username);
    const dName = userTag(D.username);
    const roll = Math.random;

    // The man shot at: run, or return fire. Return fire needs a gun and the bullets, or he runs instead.
    let mode: "run" | "fire" = pref.mode;
    let fireCost = 0;
    let fp = 0;
    let note = "";
    if (mode === "fire") {
      fp = equipmentStats(cleanEquipped(D.equipped), levelOf(D.strengthPts)).firepower;
      const sArmour = await armourOf(tx, S);
      const sHealth = regenHealth(S.health, S.healthAt, now.getTime()).health;
      fireCost = Math.max(1, Math.ceil((bulletsToKill(D.rankLevel, S.rankLevel, fp, sArmour.now, sHealth) * pref.pct) / 50));
      if (fp <= 0 || D.bullets < fireCost) {
        mode = "run";
        note = fp <= 0 ? " You had no gun in your hand to return fire, so you ran." : " You hadn't the bullets to return fire, so you ran.";
      }
    }

    if (mode === "run") {
      const e = escapeChance(levelOf(D.agilityPts), S.rankLevel, D.rankLevel);
      if (roll() < e) {
        const healed = regenHealth(D.health, D.healthAt, now.getTime());
        const left = Math.max(1, healed.health - (10 + Math.floor(roll() * 16)));
        await tx.player.update({ where: { id: D.id }, data: { health: left, healthAt: now, lastShotAt: now } });
        await mail(tx, D.id, "You got away", `${sName} opened fire in ${so.city}, but you ran and got clear. You lost ${healed.health - left}% health. Your health is ${left}%.${note}`);
        await mail(tx, S.id, "He got away", `${dName} ran, and you lost him in ${so.city}. The detective has gone, so you will have to hire again.`);
        return;
      }
      if (roll() < ks) {
        const k = await kill(tx, S, D, now);
        await mail(tx, D.id, "You were shot dead", `You ran, but ${sName} caught you in ${so.city} and shot you dead.${note}`);
        await mail(tx, S.id, "He is dead", `${dName} tried to run, but you caught him in ${so.city} and shot him dead.${k.crewFate === "vanished" ? " He was the boss: his crew is finished." : ""}${k.reward > 0 ? ` The bounties on him paid £${k.reward.toLocaleString("en-GB")}.` : ""}`);
        return;
      }
      const h = await hurt(tx, D, so.pct, now);
      await mail(tx, D.id, "You were hit but lived", `You ran, but ${sName} clipped you in ${so.city}. You lost ${h.hit}% health. Your health is ${h.left}%.${note}`);
      await mail(tx, S.id, "He survived", `You hit ${dName} as he ran, but he lived. The detective has gone, so you will have to hire again.`);
      return;
    }

    // Return fire: both men shoot. If both hit, a coin decides who goes down (never two dead).
    const spent = await tx.player.updateMany({ where: { id: D.id, bullets: { gte: fireCost } }, data: { bullets: { decrement: fireCost } } });
    if (spent.count !== 1) {
      await mail(tx, D.id, "You hadn't the bullets", `You hadn't the bullets to return fire, and ${sName} got away with it.`);
      return;
    }
    await tx.player.update({ where: { id: D.id }, data: { lastFiredAt: now } });
    const kd = Math.min(95, pref.pct) / 100;
    const sHit = roll() < ks;
    const dHit = roll() < kd;
    const sWins = sHit && (!dHit || roll() < 0.5);
    const dWins = dHit && !sWins;

    if (sWins) {
      const k = await kill(tx, S, D, now);
      await mail(tx, D.id, "You were shot dead", `You fired back, but ${sName} was quicker and shot you dead in ${so.city}.`);
      await mail(tx, S.id, "He is dead", `${dName} fired back, but you shot him dead in ${so.city}.${k.crewFate === "vanished" ? " He was the boss: his crew is finished." : ""}${k.reward > 0 ? ` The bounties on him paid £${k.reward.toLocaleString("en-GB")}.` : ""}`);
      return;
    }
    if (dWins) {
      const k = await kill(tx, D, S, now);
      await mail(tx, D.id, "You shot him dead", `${sName} opened fire on you in ${so.city}, but you fired back and shot him dead.${k.crewFate === "vanished" ? " He was a boss: his crew is finished." : ""}${k.reward > 0 ? ` The bounties on him paid £${k.reward.toLocaleString("en-GB")}.` : ""}`);
      await mail(tx, S.id, "You were shot dead", `You opened fire on ${dName} in ${so.city}, but he fired back and shot you dead. Even a crew's walls don't stop that.`);
      return;
    }
    const hd = await hurt(tx, D, so.pct, now);
    const hs = await hurt(tx, S, pref.pct, now);
    await mail(tx, D.id, "A stand-off", `You and ${sName} traded fire in ${so.city}. Neither of you went down. You lost ${hd.hit}% health and have ${hd.left}%.`);
    await mail(tx, S.id, "A stand-off", `You and ${dName} traded fire in ${so.city}. Neither of you went down. You lost ${hs.hit}% health and have ${hs.left}%. The detective has gone, so you will have to hire again.`);
  });
}

// Plays out a shootout whose time is up, if this player is in one. Safe to call any time; never throws.
export async function settleShootouts(playerId: string): Promise<void> {
  try {
    const s = await shootoutOf(prisma, playerId);
    if (!s || Date.now() < s.so.endsAt) return;
    await resolveShootout(s.so.defenderId, "timeout");
  } catch (error) {
    console.error("Shootout settle failed:", error);
  }
}
