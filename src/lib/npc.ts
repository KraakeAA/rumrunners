import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CITIES } from "@/lib/venues";
import { levelFromXp } from "@/lib/game";
import { rankForLevel } from "@/lib/ranks";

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
  "Hobbs", "Kipper", "Nyx", "Stoker", "Marlowe"
];

// The highest rank they climb to, so real players stay ahead of them.
const MAX_NPC_LEVEL = 7;
const TICK_MS = 3 * 60_000;
const REVIVE_AFTER_MS = 2 * 60_000;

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

// Called from the presence ping. At most one tick every few minutes, and only while someone is playing.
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
    select: { id: true, username: true, experience: true, rankLevel: true, health: true, diedAt: true }
  });

  const have = new Set(npcs.map((n) => n.username));
  const missing = NPC_NAMES.filter((n) => !have.has(n));
  if (missing.length > 0) {
    await createMissing(missing);
    return;
  }

  // Everyone alive shows as online.
  await prisma.player.updateMany({ where: { isNpc: true, health: { gt: 0 } }, data: { updatedAt: now } });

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

    // Slow progress: most ticks nothing happens.
    if (Math.random() > 0.3 * paceOf(n.username)) continue;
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
        ocsDone: { increment: Math.random() < 0.04 ? 1 : 0 },
        ...(Math.random() < 0.05 ? { currentCity: pick(CITIES) } : {})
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
