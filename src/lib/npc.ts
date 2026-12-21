import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CITIES } from "@/lib/venues";
import { CRIMES, ENERGY_UNIT, levelFromXp } from "@/lib/game";
import { rankForLevel } from "@/lib/ranks";
import { bustChance, sentenceFor } from "@/lib/jail";
import { userTag } from "@/lib/mailtext";
import { STORY_NAMES } from "@/lib/storynames";
import { SCRIPT_JAIL_REASON } from "@/lib/scripters";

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
  "Bramble", "Saxby", "kipper_j", "Holloway", "Ezzo",
  "Lockjaw", "Tilly_B", "Grimshaw", "RedLion7", "Mortlake"
];
// Taking a name off this list removes that account from the game on the next update (see npcTick).

// How each one looks to other players: the flag by their name, the quote and status bar on their profile, a picture
// (most from public/images/players, a few from the game's own art) and a Messages total, so no two look alike.
// Like real players, some have a long quote, some one line and some nothing at all; some have no picture.
// Put on when the account is made, and again each time the server starts. A name missing here just gets none of it.
type NpcLook = { flag: string; quote?: string; status?: string; picture?: string; messages: number };
const NPC_LOOKS: Record<string, NpcLook> = {
  "Harlow": { flag: "gb-eng", quote: "[center][b]THE HARLOW FAMILY[/b][/center]\n\nWe don't take applications. If you're good enough, we'll find you.\n\n[b]Rules[/b]\n1. Pay what you owe\n2. Don't shoot lowbies\n3. Don't touch our casinos\n\nBreak rule 3 and you'll find out what happens.", picture: "/images/players/tommy-red.webp", messages: 214 },
  "Vexton": { flag: "nl", picture: "/images/players/meme-stonks.webp", messages: 88 },
  "mr_dunn": { flag: "gb-sct", quote: "if ye kill me ye better hope i dont come back", status: "back on tonight after 8", messages: 341 },
  "Kestrel9": { flag: "ca", quote: "night shift gang 🦉", picture: "/images/players/meme-4am.webp", messages: 57 },
  "BlueMarlin": { flag: "au", messages: 120 },
  "Tobz": { flag: "gb-eng", picture: "/images/players/meme-bruh.webp", messages: 433 },
  "Ravenscar": { flag: "gb-eng", quote: "Been playing these sort of games since the old days. Seen them all come and go.\n\nThings I've learned:\n- the bank is your friend\n- nobody in chat is your friend\n- never leave cash on you overnight\n\nRecruiting for a small crew, active players only. Mail me your rank and what you're good at. Timewasters will be ignored.", status: "Recruiting, mail me", picture: "/images/players/noir-lamp.webp", messages: 512 },
  "Dukes": { flag: "us", quote: "NYC 🗽\nhere for a good time not a long time", picture: "/images/players/cash.webp", messages: 76 },
  "ZeroCool_": { flag: "de", messages: 29 },
  "Fenwick": { flag: "gb-eng", quote: "[b]Fenwick Imports[/b]\nWhisky, rum, gin. Any city.\nMail me for prices, I undercut everyone.", picture: "/images/players/whisky.webp", messages: 198 },
  "oakley88": { flag: "gb-wls", quote: "dont send me weird mail 🙄\n\nadd me if u wanna do OCs tho", picture: "/images/players/meme-villain.webp", messages: 302 },
  "Marnie": { flag: "ie", quote: "Dublin girl 🍀\nRoulette has robbed me more times than any player has.\nStill going back tomorrow tho.", picture: "/images/players/meme-roulette.webp", messages: 245 },
  "Skylark": { flag: "nz", messages: 64 },
  "Brixton_Boy": { flag: "gb-eng", quote: "SOUTH LONDON\n\nyou know where to find me", status: "dont test me", picture: "/images/players/skyline.webp", messages: 389 },
  "Quill": { flag: "gb-eng", quote: "Started as Scum and worked my way up without buying a single bit of gold. Just saying it's possible.\n\nIf you're new: do your crimes, bank your money, and don't trust anyone offering to \"double\" your cash. Good luck.", messages: 47 },
  "Hartley": { flag: "gb-eng", quote: "manc 🐝", picture: "/images/cities/manchester.webp", messages: 160 },
  "NoodleKing": { flag: "gb", quote: "i just bust people out of jail all day and honestly its the best part of the game\n\n1000 busts by xmas", picture: "/images/players/meme-bust.webp", messages: 271 },
  "Coldwater": { flag: "us", quote: ".", picture: "/images/players/bullet-glass.webp", messages: 18 },
  "dazza_k": { flag: "gb-eng", quote: "dazza here 34 from leeds\nproper addicted to this game ngl\nif ur in my crew and dont pay tax ur out simple as\nalso if anyone knows how to get the train job working let me know", messages: 467 },
  "Ironside": { flag: "gb-sct", quote: "[center][b]IRONSIDE[/b][/center]\n\nGlasgow runs on my say so.\nKill me and my crew will have yours.", status: "Glasgow is mine", picture: "/images/players/skull-hat.webp", messages: 233 },
  "Pelham": { flag: "gb-eng", quote: "Hello! Older player here (52, don't laugh). Played the old crime games back in the 2000s so this one feels like home.\n\nIf you're new and stuck on anything, drop me a letter and I'll help where I can. I won't ask for anything back.\n\nNo, I won't give you money though 😄", picture: "/images/cars/rolls_phantom_ii.webp", messages: 154 },
  "Wrenn": { flag: "se", picture: "/images/players/aces.webp", messages: 91 },
  "S1lverfox": { flag: "gb-eng", quote: "selling bullets cheap, mail me", picture: "/images/players/meme-pay.webp", messages: 199 },
  "Tamsin": { flag: "gb-eng", quote: "🌊 cornwall 🌊", status: "on lunch breaks mostly", messages: 112 },
  "Boyce": { flag: "gb-nir", messages: 36 },
  "Gravel": { flag: "za", quote: "Into the booze trade. Mail me if you want runs done.", picture: "/images/players/docks.webp", messages: 68 },
  "MoonDog": { flag: "us", quote: "🐺", picture: "/images/players/moon-car.webp", messages: 140 },
  "Callum_R": { flag: "gb-sct", quote: "uni student so im on way too much\nanyone want to do OCs hmu", picture: "/images/players/meme-oc.webp", messages: 205 },
  "Ashgrove": { flag: "gb-eng", picture: "/images/players/chess-king.webp", messages: 81 },
  "Yorkie": { flag: "gb-eng", quote: "ey up 👋", messages: 297 },
  "Lemmy2": { flag: "gb-eng", quote: "Lemmy was taken. So was Lemmy1.\n\nCheap whisky, loud music, quiet crimes.", picture: "/images/players/cigar.webp", messages: 154 },
  "Drover": { flag: "au", quote: "driver for hire. any OC, any city, fair cut.\ndont ask me to do anything before 9am your time, im in australia", picture: "/images/cars/bentley_blower.webp", messages: 73 },
  "Sable": { flag: "fr", picture: "/images/players/rose.webp", messages: 39 },
  "Thorne_": { flag: "gb-eng", quote: "Don't mail me asking for money. The answer is no.\nDon't mail me asking for gold. The answer is also no.\nDon't mail me asking why. You know why.", status: "AFK till friday", messages: 186 },
  "bigmikey": { flag: "us", quote: "BIG MIKEY IN THE HOUSE 🔥🔥🔥\nsend gold (jk... unless?)", picture: "/images/players/meme-ggez.webp", messages: 522 },
  "Juno": { flag: "pl", quote: "quiet ≠ soft", picture: "/images/players/knuckles.webp", messages: 104 },
  "Crispin": { flag: "gb-eng", quote: "[i]One does not rob shops. One robs banks.[/i]", messages: 61 },
  "Ratchet": { flag: "gb-wls", quote: "mechanic irl so obviously i nick cars 🔧\nneed a plate swapped? mail me", picture: "/images/cars/morris_commercial_van.webp", messages: 147 },
  "Wolfie": { flag: "gb-eng", quote: "YNWA 🔴", messages: 318 },
  "Elm_Street": { flag: "us", picture: "/images/players/meme-afk.webp", messages: 42 },
  "Bramble": { flag: "gb-eng", quote: "new here, be nice 🙂", messages: 9 },
  "Saxby": { flag: "gb-eng", quote: "Bookie. All bets settled in cash, no IOUs.\nOdds on request.", picture: "/images/players/snake-eyes.webp", messages: 133 },
  "kipper_j": { flag: "gb-eng", quote: "dont ask about the name", messages: 77 },
  "Holloway": { flag: "gb-eng", quote: "Spent more time in the cells this week than out of them.\n\nShout out to everyone who's busted me out, I owe you all a pint. Not you Tobz, you left me in there for 40 minutes.", picture: "/images/players/meme-born.webp", messages: 166 },
  "Ezzo": { flag: "it", quote: "Famiglia 🇮🇹", picture: "/images/cars/alfa_8c.webp", messages: 95 },
  "Lockjaw": { flag: "gb-eng", picture: "/images/players/wanted.webp", messages: 12 },
  "Tilly_B": { flag: "gb-eng", quote: "Tilly 🌸\nbusting, casino and gossip in chat\nadd me 💕", status: "on most evenings 💕", messages: 401 },
  "Grimshaw": { flag: "gb-eng", quote: "If I owe you, I'll pay.\nIf you owe me, I'll find you.", picture: "/images/players/monogram-g.webp", messages: 228 },
  "RedLion7": { flag: "gb-eng", quote: "named after my local 🍺 drinks on me if i ever win the lottery (i never win the lottery)", picture: "/images/stout.webp", messages: 186 },
  "Mortlake": { flag: "gb-eng", quote: "[b]Mortlake[/b]\n\nSouth West London. Running rackets, minding my own business.\n\nThings that will get you shot:\n• hitting my crew\n• hitting me\n• lowballing me on the auction house\n\nEverything else, we're fine.", picture: "/images/players/monogram-m.webp", messages: 74 }
};

function lookOf(name: string) {
  const look = NPC_LOOKS[name];
  if (!look) return {};
  return {
    country: look.flag,
    profileQuote: look.quote ?? null,
    profileStatus: look.status ?? null,
    statusExpiresAt: null,
    profilePictureUrl: look.picture ?? null,
    chatSent: look.messages
  };
}

// Once per server start, every computer player is given their look from the list above, so a change here shows straight away.
let dressed = false;
async function dressNpcs() {
  if (dressed) return;
  dressed = true;
  const bare = await prisma.player.findMany({ where: { isNpc: true }, select: { id: true, username: true } });
  for (const b of bare) {
    if (!NPC_LOOKS[b.username]) continue;
    await prisma.player.update({ where: { id: b.id }, data: lookOf(b.username) });
  }
}

// The highest rank any of them climbs to, so real players stay ahead of them. Each has their own lower stop too (capOf).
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

function hashOf(text: string, salt: number) {
  let h = salt;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) % 1_000_003;
  return h;
}

// Each one climbs at its own speed: a fifth barely move, about a third are slow, a third steady and a fifth quick.
function paceOf(name: string) {
  const h = hashOf(name, 29) % 100;
  if (h < 20) return 0.15;
  if (h < 50) return 0.4;
  if (h < 80) return 0.8;
  return 1.3;
}

// And each stops at its own rank, somewhere from level 3 to MAX_NPC_LEVEL, so they don't all end up level.
function capOf(name: string) {
  return Math.min(MAX_NPC_LEVEL, 3 + (hashOf(name, 41) % 5));
}

// Some of those "logged in" have wandered off: the game is open but they are not touching it, so they show as Idle.
// Each has their own habit (from hardly ever to about half the time), and it changes every 10 to 30 minutes.
function idleNow(name: string, at: Date) {
  const share = 5 + (hashOf(name, 17) % 46);
  const block = 10 + (hashOf(name, 19) % 21);
  const slot = Math.floor(at.getTime() / 60_000 / block);
  return hashOf(`${name}:${slot}`, 23) % 100 < share;
}

// Who is "logged in" right now. Each one has its own cycle of 100 to 240 minutes, so they drift in and out at different times.
// At any moment exactly the target number are online (about 36, a few more in the evening and a few fewer in the small hours,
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
              currentCity: pick(CITIES),
              ...lookOf(name)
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
  // Story characters from the Missions (src/lib/storynames.ts) are left out of everything here.
  const npcs = await prisma.player.findMany({
    where: { isNpc: true, username: { notIn: STORY_NAMES } },
    select: { id: true, username: true, experience: true, rankLevel: true, health: true, diedAt: true, jailUntil: true, bustWins: true, bustFails: true }
  });

  // Any computer-run account that is no longer on the list is removed, as a staff removal would do it.
  const retired = await prisma.player.findMany({ where: { isNpc: true, username: { notIn: [...NPC_NAMES, ...STORY_NAMES] } }, select: { id: true, userId: true }, take: 25 });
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
  await dressNpcs();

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
  // Those who are "logged in" and busy count as active, so they show as Online. The idle ones only keep the game open,
  // so after five quiet minutes they show as Idle.
  const busy = [...online].filter((name) => !idleNow(name, now));
  const idle = [...online].filter((name) => idleNow(name, now));
  await prisma.player.updateMany({
    where: { isNpc: true, health: { gt: 0 }, username: { in: busy } },
    data: { updatedAt: now, lastActive: now }
  });
  if (idle.length > 0) {
    await prisma.player.updateMany({
      where: { isNpc: true, health: { gt: 0 }, username: { in: idle } },
      data: { updatedAt: now }
    });
  }

  // Everyone locked up right now: someone out on the street may try to break them out.
  const inside = await prisma.player.findMany({
    // Nobody in The Sewer is on the list: the street can't bust out a suspected scripter.
    where: { jailUntil: { gt: now }, health: { gt: 0 }, username: { notIn: STORY_NAMES }, OR: [{ jailReason: null }, { jailReason: { not: SCRIPT_JAIL_REASON } }] },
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

    // Offline or idle: they do nothing.
    if (!online.has(n.username) || idleNow(n.username, now)) continue;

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

    // Now and then one tries to bust a prisoner out. Same odds as an untrained player of their rank; a failure puts them inside.
    if (inside.length > 0 && Math.random() < 0.06 * per) {
      const i = Math.floor(Math.random() * inside.length);
      const target = inside[i];
      // Real players are only picked now and then, so the NPCs mostly free each other.
      if (target.id !== n.id && (target.isNpc || Math.random() < 0.4)) {
        const chance = bustChance(n.rankLevel, 0, target.jailSecurity);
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
    const cap = capOf(n.username);
    const capped = n.rankLevel >= cap;
    const experience = capped ? n.experience : n.experience + gain;
    const level = capped ? n.rankLevel : Math.min(cap, Math.max(n.rankLevel, levelFromXp(experience)));
    await prisma.player.update({
      where: { id: n.id },
      data: {
        experience,
        rankLevel: level,
        rank: rankForLevel(level),
        money: { increment: Math.round(gain * rand(60, 160)) },
        theftWins: { increment: Math.random() < 0.6 ? 1 : 0 },
        theftFails: { increment: Math.random() < 0.25 ? 1 : 0 },
        ...(Math.random() < 0.05 * per ? { currentCity: pick(CITIES) } : {})
      }
    });
  }
}

// Computer players no longer write back to letters. A letter sent to one just sits in its mailbox, unanswered.
// (Kept as a function that does nothing, so the mail page that calls it needs no change.)
export async function npcMaybeReply(_npcName: string, _toId: string, _theirText: string): Promise<void> {
  return;
}
