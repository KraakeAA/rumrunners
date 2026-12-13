import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CITIES } from "@/lib/venues";
import { CRIMES, ENERGY_UNIT, levelFromXp } from "@/lib/game";
import { rankForLevel } from "@/lib/ranks";
import { sentenceFor } from "@/lib/jail";
import { userTag } from "@/lib/mailtext";

// Computer-run filler accounts. They are ordinary players in every list, profile and fight,
// but nobody can sign in to them: their password is random and thrown away.
// They are created and kept ticking over by maybeRunNpcs(), which the presence ping calls, so there is
// nothing extra to host. Set NPCS_OFF=true on the server to stop them being created or moved.

export const NPC_NAMES = [
  "Harlow", "Vexton", "mr_dunn", "Kestrel9", "BlueMarlin",
  "Tobz", "Ravenscar", "Dukes", "ZeroCool_", "Fenwick",
  "oakley88", "Marnie", "Skylark", "Brixton_Boy", "Quill",
  "Hartley", "NoodleKing", "Coldwater", "dazza_k", "Ironside",
  "Pelham", "Wrenn", "S1lverfox", "Tamsin", "Boyce",
  "Gravel", "MoonDog", "Callum_R", "Ashgrove", "Yorkie",
  "Lemmy2", "Drover", "Sable", "Thorne_", "bigmikey",
  "Juno", "Crispin", "Ratchet", "Wolfie", "Elm_Street",
  "Hobbs", "Kipper", "Nyx", "Stoker", "Marlowe",
  "Fallow", "Cobb", "Tilly_B", "Ozzy", "Rook"
];

// The highest rank they climb to, so real players stay ahead of them.
const MAX_NPC_LEVEL = 7;
// The update runs at most this often. Players' pages ping every 30 seconds, so it lands about every 30 s.
const TICK_MS = 25_000;
// All the chances below were set for one update every 3 minutes; this scales them to the real interval.
// Each NPC has their own check timer, a different random length each time, so they act at different moments
// instead of all together. The chances are scaled to the real time since that NPC was last checked.
const CHECK_MIN_MS = 20_000;
const CHECK_MAX_MS = 100_000;
const nextCheck = new Map<string, number>();
const lastCheck = new Map<string, number>();
const REVIVE_AFTER_MS = 2 * 60_000;
// About this many are online at once. It drifts a few either way through the day, highest in the evening.
const ONLINE_TARGET = 36;
const ONLINE_SWING = 3;

let lastTick = 0;
let running = false;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// Each one climbs at its own speed, between half and one and a half times the average.
function paceOf(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 1000;
  return 0.5 + h / 1000;
}

function hashOf(text: string, salt: number) {
  let h = salt;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) % 1_000_003;
  return h;
}

// Who is "logged in" right now. Each one has its own cycle of 100 to 240 minutes, so they drift in and out at different times.
// At any moment exactly the target number are online (about 50, a few more in the evening and a few fewer in the small hours,
// British time), and it is the ones nearest the start of their cycle. Worked out from the clock, so nothing needs storing.
function onlineNow(names: string[], at: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", hour12: false, timeZone: "Europe/London" })
      .formatToParts(at)
      .reduce((n, p) => (p.type === "hour" ? n + Number(p.value) % 24 : p.type === "minute" ? n + Number(p.value) / 60 : n), 0)
  );
  const target = Math.min(names.length, Math.round(ONLINE_TARGET + ONLINE_SWING * Math.cos(((hour - 20.5) / 24) * 2 * Math.PI)));
  const minutes = Math.floor(at.getTime() / 60_000);
  const scored = names.map((name) => {
    const period = 100 + (hashOf(name, 7) % 141);
    const offset = hashOf(name, 13) % period;
    return { name, score: ((minutes + offset) % period) / period };
  });
  scored.sort((x, y) => x.score - y.score);
  return new Set(scored.slice(0, target).map((x) => x.name));
}

// Called from the presence ping. At most one tick every 30 seconds, and only while someone is playing.
export function maybeRunNpcs() {
  if (process.env.NPCS_OFF === "true") return;
  const now = Date.now();
  if (running || now - lastTick < TICK_MS) return;
  lastTick = now;
  running = true;
  npcTick()
    .catch((e) => console.error("NPC tick failed:", e))
    .finally(() => {
      running = false;
    });
}

async function createMissing(names: string[]) {
  const taken = await prisma.player.findMany({ where: { username: { in: names } }, select: { username: true } });
  const past = await prisma.pastLife.findMany({ where: { username: { in: names } }, select: { username: true } });
  const skip = new Set([...taken, ...past].map((x) => x.username));
  const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 4);

  for (const name of names) {
    if (skip.has(name)) continue;
    const joined = new Date(Date.now() - rand(1, 9) * 24 * 3600_000);
    try {
      await prisma.user.create({
        data: {
          email: `${name.toLowerCase()}@npc.invalid`,
          passwordHash,
          createdAt: joined,
          player: {
            create: {
              username: name,
              isNpc: true,
              createdAt: joined,
              bornAt: joined,
              experience: Math.floor(rand(0, 120)),
              money: Math.round(rand(500, 6000)),
              currentCity: pick(CITIES)
            }
          }
        }
      });
    } catch (e) {
      // Two servers starting at once can both try; the second just loses.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
}

async function npcTick() {
  const now = new Date();
  const npcs = await prisma.player.findMany({
    where: { isNpc: true },
    select: { id: true, username: true, experience: true, rankLevel: true, health: true, diedAt: true, jailUntil: true, bustWins: true, bustFails: true }
  });

  // Any computer-run account that is no longer on the list is removed, as a staff removal would do it.
  const retired = await prisma.player.findMany({ where: { isNpc: true, username: { notIn: NPC_NAMES } }, select: { id: true, userId: true }, take: 25 });
  for (const r of retired) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.hunt.updateMany({ where: { targetId: r.id, status: { in: ["searching", "found"] } }, data: { status: "lost" } });
        await tx.bounty.updateMany({ where: { targetId: r.id, status: "active" }, data: { status: "cancelled", resolvedAt: new Date() } });
        await tx.user.delete({ where: { id: r.userId } });
      });
    } catch (e) {
      console.error("NPC removal failed:", e);
    }
  }
  if (retired.length > 0) return;

  const have = new Set(npcs.map((n) => n.username));
  const missing = NPC_NAMES.filter((n) => !have.has(n));
  if (missing.length > 0) {
    await createMissing(missing);
    return;
  }

  // Only those who are "logged in" right now get their last-seen time refreshed; the rest slip offline after five minutes.
  const online = onlineNow(NPC_NAMES, now);
  // One that was not here a moment ago has just "signed in": that is the time Users Online counts from.
  await prisma.player.updateMany({
    where: {
      isNpc: true,
      health: { gt: 0 },
      username: { in: [...online] },
      OR: [{ onlineSince: null }, { updatedAt: { lt: new Date(now.getTime() - 5 * 60 * 1000) } }]
    },
    data: { onlineSince: now }
  });
  // Those who are "logged in" count as active, so they show as Online, not Idle.
  await prisma.player.updateMany({
    where: { isNpc: true, health: { gt: 0 }, username: { in: [...online] } },
    data: { updatedAt: now, lastActive: now }
  });

  // Everyone locked up right now: someone out on the street may try to break them out.
  const inside = await prisma.player.findMany({
    where: { jailUntil: { gt: now }, health: { gt: 0 } },
    select: { id: true, username: true, jailSecurity: true, bustNotices: true, isNpc: true }
  });

  for (const n of npcs) {
    // Shot dead: a couple of minutes later they start again from the bottom, like a player who rebirths.
    if (n.health <= 0) {
      if (n.diedAt && now.getTime() - n.diedAt.getTime() > REVIVE_AFTER_MS) {
        await prisma.inventoryItem.deleteMany({ where: { playerId: n.id } });
        await prisma.player.update({
          where: { id: n.id },
          data: {
            rank: "Scum",
            rankLevel: 1,
            experience: Math.floor(rand(0, 60)),
            money: Math.round(rand(500, 3000)),
            bank: 0,
            health: 100,
            healthAt: null,
            diedAt: null,
            killedBy: null,
            equipped: Prisma.DbNull,
            protection: 0,
            protectionHealth: 100,
            kills: 0,
            bornAt: now,
            shieldUntil: null,
            jailUntil: null,
            currentCity: pick(CITIES)
          }
        });
      }
      continue;
    }

    if (!online.has(n.username)) continue;

    // Their own timer: not due yet, so nothing happens for this one this time.
    const nowMs = now.getTime();
    const due = nextCheck.get(n.username);
    if (due === undefined) {
      nextCheck.set(n.username, nowMs + rand(0, CHECK_MAX_MS));
      lastCheck.set(n.username, nowMs);
      continue;
    }
    if (nowMs < due) continue;
    // Time since this NPC was last checked, as a share of the 3 minutes all the chances were set for.
    const per = Math.min(2 * CHECK_MAX_MS, nowMs - (lastCheck.get(n.username) ?? nowMs - TICK_MS)) / (3 * 60_000);
    lastCheck.set(n.username, nowMs);
    nextCheck.set(n.username, nowMs + rand(CHECK_MIN_MS, CHECK_MAX_MS));

    // Behind bars: nothing else happens until they are out (or a player busts them out).
    if (n.jailUntil && n.jailUntil.getTime() > now.getTime()) continue;

    // Now and then one tries to bust a prisoner out. Same odds as a player with no training; a failure puts them inside.
    if (inside.length > 0 && Math.random() < 0.06 * per) {
      const i = Math.floor(Math.random() * inside.length);
      const target = inside[i];
      // Real players are only picked now and then, so the NPCs mostly free each other.
      if (target.id !== n.id && (target.isNpc || Math.random() < 0.4)) {
        const chance = Math.min(0.7, Math.max(0.2, 0.7 - (target.jailSecurity - 1) * 0.12));
        if (Math.random() < chance) {
                    const freed = await prisma.player.updateMany({
            where: { id: target.id, jailUntil: { gt: now } },
            data: { jailUntil: null, jailReason: null }
          });
          if (freed.count > 0) {
            inside.splice(i, 1);
            await prisma.player.update({
              where: { id: n.id },
              data: { experience: { increment: 4 + target.jailSecurity * 4 }, bustWins: { increment: 1 } }
            });
            if (target.bustNotices && !target.isNpc) {
              await prisma.message.create({
                data: {
                  toId: target.id,
                  fromName: "The Underworld",
                  subject: "You were busted out of prison",
                  body: `${userTag(n.username)} busted you out of prison. You're a free man again.`
                }
              });
            }
          }
        } else {
          await prisma.player.update({
            where: { id: n.id },
            data: {
              bustFails: { increment: 1 },
              jailUntil: new Date(now.getTime() + sentenceFor(target.jailSecurity, n.rankLevel).seconds * 1000),
              jailReason: `Caught trying to bust out ${target.username}`,
              jailSecurity: target.jailSecurity,
              selfBustUsed: false
            }
          });
        }
        continue;
      }
    }

    // Now and then one gets caught on a job they could really do at their rank, and gets the same sentence a player would:
    // the job's size and their rank set the time and the prison security (see sentenceFor in src/lib/jail.ts).
    if (Math.random() < 0.25 * per) {
      const crime = pick(CRIMES.filter((c) => c.minRankLevel <= n.rankLevel));
      const sentence = sentenceFor(crime.energyCost / ENERGY_UNIT, n.rankLevel);
      await prisma.player.update({
        where: { id: n.id },
        data: {
          jailUntil: new Date(now.getTime() + sentence.seconds * 1000),
          jailReason: `Caught during ${crime.name}`,
          jailSecurity: sentence.security,
          selfBustUsed: false
        }
      });
      continue;
    }

    // Slow progress: most ticks nothing happens.
    if (Math.random() > 0.3 * paceOf(n.username) * per) continue;
    const gain = 1 + Math.floor(Math.random() * 6);
    const capped = n.rankLevel >= MAX_NPC_LEVEL;
    const experience = capped ? n.experience : n.experience + gain;
    const level = capped ? n.rankLevel : Math.min(MAX_NPC_LEVEL, Math.max(n.rankLevel, levelFromXp(experience)));
    await prisma.player.update({
      where: { id: n.id },
      data: {
        experience,
        rankLevel: level,
        rank: rankForLevel(level),
        money: { increment: Math.round(gain * rand(60, 160)) },
        theftWins: { increment: Math.random() < 0.6 ? 1 : 0 },
        theftFails: { increment: Math.random() < 0.25 ? 1 : 0 },
        // They do organised crimes with each other, so the count creeps up now and then.
        ocsDone: { increment: Math.random() < 0.04 * per ? 1 : 0 },
        ...(Math.random() < 0.05 * per ? { currentCity: pick(CITIES) } : {})
      }
    });
  }
}

const REPLIES = [
  "hey, how's it going?",
  "hi mate, sorry I'm a bit busy at the minute",
  "cheers for the message",
  "ok cool",
  "fair enough",
  "haha ok",
  "sorry, not sure about that one",
  "maybe, I'll have a think",
  "not at the minute, thanks though"
];

// A player wrote to an NPC. Usually it writes back a minute or two later with a short, generic answer.
// Anyone mentioning an OC gets no reply at all. The reply is stored with a future time and only shows once that time arrives.
export async function npcMaybeReply(npcName: string, toId: string, theirText: string) {
  if (/\boc\b|organi[sz]ed crime/i.test(theirText)) return;
  if (Math.random() > 0.8) return;
  const first = theirText.split("\n")[0];

  await prisma.message.create({
    data: {
      toId,
      fromName: npcName,
      subject: "Re: " + (first.length > 30 ? first.slice(0, 30) + "…" : first),
      body: pick(REPLIES),
      createdAt: new Date(Date.now() + rand(40, 180) * 1000)
    }
  });
}
