import { prisma } from "@/lib/prisma";
import { CITIES } from "@/lib/venues";

// Police raids. Every so often the police flood one city for an hour.
// While a raid is on in your city, crimes pay 50% more but you are twice as likely to be caught and jailed.
// The raid starts by itself the first time anyone looks after the quiet spell is over, so there is no timer to run.
// The state is kept in the Setting table under one key, as JSON.

export const RAID_MS = 15 * 60 * 1000; // a raid lasts 15 minutes
const GAP_MIN_MS = 4 * 60 * 60 * 1000; // then a quiet spell of 4 to 10 hours before the next
const GAP_MAX_MS = 10 * 60 * 60 * 1000;
export const RAID_PAY = 1.5; // crimes pay 50% more
// Normally 35% of failed crimes end in jail (CAUGHT_SHARE in src/lib/game.ts). In a raid that doubles to 70%.
export const RAID_CAUGHT_SHARE = 0.7;

const KEY = "policeRaid";

export type Raid = { city: string; startsAt: string; endsAt: string };
type State = Raid & { nextAt: string };

function parse(value: string | null | undefined): State | null {
  if (!value) return null;
  try {
    const s = JSON.parse(value) as Partial<State>;
    if (typeof s.city !== "string" || typeof s.endsAt !== "string" || typeof s.nextAt !== "string") return null;
    return { city: s.city, startsAt: String(s.startsAt ?? s.endsAt), endsAt: s.endsAt, nextAt: s.nextAt };
  } catch {
    return null;
  }
}

function gap() {
  return GAP_MIN_MS + Math.floor(Math.random() * (GAP_MAX_MS - GAP_MIN_MS));
}

// Writes the new state only if nobody else changed it first, so two players can't start two raids at once.
async function swap(old: string | null, next: State): Promise<boolean> {
  const value = JSON.stringify(next);
  if (old === null) {
    try {
      await prisma.setting.create({ data: { key: KEY, value } });
      return true;
    } catch {
      return false; // someone else made it first
    }
  }
  const done = await prisma.setting.updateMany({ where: { key: KEY, value: old }, data: { value } });
  return done.count === 1;
}

function raidOf(s: State | null, now: number): Raid | null {
  if (!s) return null;
  const start = new Date(s.startsAt).getTime();
  const end = new Date(s.endsAt).getTime();
  return start <= now && now < end ? { city: s.city, startsAt: s.startsAt, endsAt: s.endsAt } : null;
}

// The raid going on now, or null. Starts a new one if the quiet spell is over.
export async function currentRaid(now = Date.now()): Promise<Raid | null> {
  try {
    const row = await prisma.setting.findUnique({ where: { key: KEY } });
    const state = parse(row?.value);
    const live = raidOf(state, now);
    if (live) return live;
    // The very first time, wait a little before the first raid rather than starting one straight away.
    if (!state) {
      const first: State = { city: "", startsAt: new Date(now).toISOString(), endsAt: new Date(now).toISOString(), nextAt: new Date(now + gap()).toISOString() };
      await swap(row ? row.value : null, first);
      return null;
    }
    if (now < new Date(state.nextAt).getTime()) return null;

    // Time for a new raid, in a different city from the last one.
    const choices = CITIES.filter((c) => c !== state.city);
    const city = choices[Math.floor(Math.random() * choices.length)] ?? CITIES[0];
    const next: State = {
      city,
      startsAt: new Date(now).toISOString(),
      endsAt: new Date(now + RAID_MS).toISOString(),
      nextAt: new Date(now + RAID_MS + gap()).toISOString()
    };
    if (await swap(row!.value, next)) return raidOf(next, now);
    // Someone else changed it a moment ago: use theirs.
    const again = await prisma.setting.findUnique({ where: { key: KEY } });
    return raidOf(parse(again?.value), now);
  } catch (error) {
    console.error("Police raid check failed:", error);
    return null;
  }
}

// The head administrator starting a raid by hand (in a chosen city, or a random one), or ending the one going on.
export async function setRaid(city: string | null, now = Date.now()): Promise<Raid | null> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  const state: State = city
    ? {
        city,
        startsAt: new Date(now).toISOString(),
        endsAt: new Date(now + RAID_MS).toISOString(),
        nextAt: new Date(now + RAID_MS + gap()).toISOString()
      }
    : {
        city: parse(row?.value)?.city ?? "",
        startsAt: new Date(now).toISOString(),
        endsAt: new Date(now).toISOString(),
        nextAt: new Date(now + gap()).toISOString()
      };
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(state) }, update: { value: JSON.stringify(state) } });
  return city ? raidOf(state, now) : null;
}
