import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CITIES } from "@/lib/venues";
import { CRIMES, ENERGY_UNIT, levelFromXp } from "@/lib/game";
import { rankForLevel } from "@/lib/ranks";
import { bustChance, sentenceFor } from "@/lib/jail";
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
  "Bramble", "Saxby", "kipper_j", "Holloway", "Ezzo",
  "Lockjaw", "Tilly_B", "Grimshaw", "RedLion7", "Mortlake"
];
// Taking a name off this list removes that account from the game on the next update (see npcTick).

// How each one looks to other players: the flag by their name, the quote and status bar on their profile, a picture
// (the game's own artwork) and a Messages total, so no two look alike. Put on when the account is made, and once on
// any older one that has no flag yet. A name missing here just gets none of it.
type NpcLook = { flag: string; quote: string; status?: string; picture?: string; messages: number };
const NPC_LOOKS: Record<string, NpcLook> = {
  "Harlow": { flag: "gb-eng", quote: "[b]Harlow Family[/b]\nWe don't recruit. You get noticed.\n\nPay your debts and we'll get on fine.", picture: "/images/characters/thompson-leather-coat.webp", messages: 214 },
  "Vexton": { flag: "nl", quote: "dutch player, english not perfect sorry 😅\nhappy to do OCs, just mail me", picture: "/images/cars/mercedes_ssk.webp", messages: 88 },
  "mr_dunn": { flag: "gb-sct", quote: "Glasgow born n bred. If ye shoot me I WILL come back for ye.", status: "back on tonight after 8", messages: 341 },
  "Kestrel9": { flag: "ca", quote: "Canadian. Night shift so I'm on at weird times.\nAlways looking for a driver for OCs.", picture: "/images/cars/ss1.webp", messages: 57 },
  "BlueMarlin": { flag: "au", quote: "[center][i]Slow and steady.[/i][/center]\nNot here to fight, here to get rich. Leave me be and I'll leave you be.", picture: "/images/rum.webp", messages: 120 },
  "Tobz": { flag: "gb-eng", quote: "lol", messages: 433 },
  "Ravenscar": { flag: "gb-eng", quote: "Ravenscar. Played every one of these games going.\nOld school rules: no bullying lowbies, no snitching, pay what you owe.", status: "Recruiting for a crew, mail me", picture: "/images/characters/webley-plain.webp", messages: 512 },
  "Dukes": { flag: "us", quote: "NYC. been playing these games since 2006 lol\nrespect the grind", picture: "/images/cars/duesenberg_sj.webp", messages: 76 },
  "ZeroCool_": { flag: "de", quote: "hack the planet\n\n(not really, I just steal cars)", messages: 29 },
  "Fenwick": { flag: "gb-eng", quote: "[b]Fenwick & Sons Ltd.[/b]\nBooze runs London to Glasgow, discreet and on time.\nRates on request.", picture: "/images/scene/limousine.webp", messages: 198 },
  "oakley88": { flag: "gb-wls", quote: "welsh girl doing crimes, dont send me weird mail ty", picture: "/images/woodbine.webp", messages: 302 },
  "Marnie": { flag: "ie", quote: "Dublin. Here for the craic and the casino.\nRoulette has taken more off me than any gunman ever has.", picture: "/images/casino/roulette-arch.webp", messages: 245 },
  "Skylark": { flag: "nz", quote: "kiwi 🥝 on when you lot are asleep", messages: 64 },
  "Brixton_Boy": { flag: "gb-eng", quote: "South London till I die.\nBrixton > everywhere else\n\nIf you want beef I'm in London.", status: "dont test me", picture: "/images/cities/london.webp", messages: 389 },
  "Quill": { flag: "gb-eng", quote: "[i]\"The pen is mightier than the sword, but a Tommy gun beats both.\"[/i]", picture: "/images/items/thompson-submachine-gun.webp", messages: 47 },
  "Hartley": { flag: "gb-eng", quote: "Manchester lad. Bullet factory one day hopefully.\nAdd me if you need a hand with OCs.", picture: "/images/cities/manchester.webp", messages: 160 },
  "NoodleKing": { flag: "gb", quote: "i just like the busting lmao\n1000 busts club soon", messages: 271 },
  "Coldwater": { flag: "us", quote: "Quiet player. I read more than I type.\nYou won't see me coming.", picture: "/images/characters/colt-plated-jacket.webp", messages: 18 },
  "dazza_k": { flag: "gb-eng", quote: "dazza here, 34, from leeds. proper addicted to this game ngl. if your in my crew and dont pay tax your out", messages: 467 },
  "Ironside": { flag: "gb-sct", quote: "[center][b]IRONSIDE[/b][/center]\nGuv'nor material. Just watch.\n\nKill me and my crew will have yours.", status: "Glasgow is mine", picture: "/images/characters/greener-vest.webp", messages: 233 },
  "Pelham": { flag: "gb-eng", quote: "Retired from proper gaming, this is my wind-down game. Friendly, mail me if you're new and need help.", picture: "/images/cars/rolls_phantom_ii.webp", messages: 154 },
  "Wrenn": { flag: "se", quote: "Swedish. Good at blackjack, bad at everything else.", picture: "/images/casino/blackjack-table-navy.webp", messages: 91 },
  "S1lverfox": { flag: "gb-eng", quote: "old fox, new tricks\n\nhighest bidder gets my bullets", picture: "/images/items/guard-dog.webp", messages: 199 },
  "Tamsin": { flag: "gb-eng", quote: "Cornwall 🌊\nPlaying on my lunch breaks. Don't take it personal if I go quiet.", picture: "/images/champagne.webp", messages: 112 },
  "Boyce": { flag: "gb-nir", quote: "Belfast. Here for the long haul.\nI never forget a name.", messages: 36 },
  "Gravel": { flag: "za", quote: "South African, living in London now. Into the booze trade, mail me for runs.", picture: "/images/crimes/dockside_run.webp", messages: 68 },
  "MoonDog": { flag: "us", quote: "🐺 howl at the moon 🐺\nchill player, mostly casino and races", picture: "/images/cars/ford_v8.webp", messages: 140 },
  "Callum_R": { flag: "gb-sct", quote: "Callum, Edinburgh. Uni student so I'm on a lot lol.\nAnyone want to do OCs hit me up", messages: 205 },
  "Ashgrove": { flag: "gb-eng", quote: "[i]Keep your friends close and your enemies on the Hitlist.[/i]", picture: "/images/havana.webp", messages: 81 },
  "Yorkie": { flag: "gb-eng", quote: "Proud Yorkshireman. Tea, pudding and organised crime.\nEy up.", picture: "/images/cars/austin_seven.webp", messages: 297 },
  "Lemmy2": { flag: "gb-eng", quote: "Lemmy was taken so here we are.\nRock n roll, crime and cheap whisky.", picture: "/images/scotch.webp", messages: 154 },
  "Drover": { flag: "au", quote: "Aussie. Driver for hire, any OC, any city. Fair cut.", picture: "/images/cars/bentley_blower.webp", messages: 73 },
  "Sable": { flag: "fr", quote: "French. I play slow but I play smart.\nBonne chance.", picture: "/images/characters/browning-leather-coat.webp", messages: 39 },
  "Thorne_": { flag: "gb-eng", quote: "Thorne was taken. Typical.\n\nDon't mail me asking for money, the answer is no.", status: "AFK till friday", messages: 186 },
  "bigmikey": { flag: "us", quote: "BIG MIKEY IN THE HOUSE\nsend gold (jk... unless?)", messages: 522 },
  "Juno": { flag: "pl", quote: "Polish girl in Birmingham. Quiet, but don't confuse quiet with soft.", picture: "/images/cities/birmingham.webp", messages: 104 },
  "Crispin": { flag: "gb-eng", quote: "[b]Crispin[/b], of the Kensington Crispins.\nOne does not rob shops. One robs [i]banks[/i].", picture: "/images/crimes/bank_job.webp", messages: 61 },
  "Ratchet": { flag: "gb-wls", quote: "Mechanic irl so obviously I nick cars.\nNeed a plate swapped? Mail me.", picture: "/images/cars/morris_commercial_van.webp", messages: 147 },
  "Wolfie": { flag: "gb-eng", quote: "Liverpool born\nYNWA\nOCs every few hours if anyone wants in", picture: "/images/cities/liverpool.webp", messages: 318 },
  "Elm_Street": { flag: "us", quote: "one, two, Elm Street's coming for you\n\nhorror fan, crime player", messages: 42 },
  "Bramble": { flag: "gb-eng", quote: "New-ish. Still learning the ropes, be nice 🙂", messages: 9 },
  "Saxby": { flag: "gb-eng", quote: "Saxby. Bookie by day, bootlegger by night.\nAll bets settled in cash.", picture: "/images/bookmaking.webp", messages: 133 },
  "kipper_j": { flag: "gb-eng", quote: "kipper. from grimsby. dont ask about the name", messages: 77 },
  "Holloway": { flag: "gb-eng", quote: "Did my time in the cells (the game ones, relax).\nNever again. Mostly.", picture: "/images/characters/lee-enfield-vest.webp", messages: 166 },
  "Ezzo": { flag: "it", quote: "Italiano 🇮🇹\nFamily first. Always.", picture: "/images/cars/alfa_8c.webp", messages: 95 },
  "Lockjaw": { flag: "gb-eng", quote: "I don't talk much. Ask around.", picture: "/images/characters/unarmed-plain.webp", messages: 12 },
  "Tilly_B": { flag: "gb-eng", quote: "Tilly 🌸\nbusting, casino and gossip in chat. what more do you need", status: "on most evenings 💕", messages: 401 },
  "Grimshaw": { flag: "gb-eng", quote: "Grimshaw. Bolton.\nIf I owe you, I'll pay. If you owe me, I'll find you.", picture: "/images/characters/thompson-plated-jacket.webp", messages: 228 },
  "RedLion7": { flag: "gb-eng", quote: "Named after my local. Drinks are on me if I win the lottery (I never win the lottery).", picture: "/images/stout.webp", messages: 186 },
  "Mortlake": { flag: "gb-eng", quote: "[center]Mortlake[/center]\nSouth West London. Running rackets and minding my own business.", picture: "/images/crimes/train_robbery.webp", messages: 74 }
};

function lookOf(name: string) {
  const look = NPC_LOOKS[name];
  if (!look) return {};
  return {
    country: look.flag,
    profileQuote: look.quote,
    profileStatus: look.status ?? null,
    statusExpiresAt: null,
    profilePictureUrl: look.picture ?? null,
    chatSent: look.messages
  };
}

// Once per server start: any computer player with no flag yet gets their look.
let dressed = false;
async function dressNpcs() {
  if (dressed) return;
  dressed = true;
  const bare = await prisma.player.findMany({ where: { isNpc: true, country: null }, select: { id: true, username: true } });
  for (const b of bare) {
    if (!NPC_LOOKS[b.username]) continue;
    await prisma.player.update({ where: { id: b.id }, data: lookOf(b.username) });
  }
}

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
