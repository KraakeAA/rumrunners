import type { Prisma } from "@prisma/client";

// Crew perks: bought once from the crew bank, each lasts 7 days. Buying one that is still running adds 7 more days.
// Kept as one row in the Settings table per crew and perk (the time it ends), so no database change is needed.

type Db = Pick<Prisma.TransactionClient, "setting">;

export const PERK_MS = 7 * 24 * 60 * 60 * 1000;
export const QUICKDRAW_MS = 30_000; // a shootout a crew member opens against a man with no crew lasts this long

export type PerkKey = "quickdraw" | "detectives" | "breakout" | "crimes" | "cars" | "stretch" | "rail" | "gym" | "crates" | "finds" | "takes";

export const PERKS: { key: PerkKey; name: string; price: number; text: string }[] = [
  { key: "quickdraw", name: "Quick draw", price: 25_000_000, text: "When a crew member shoots a man with no crew, the shootout lasts 30 seconds instead of 2 minutes, so he isn't tied up while others hit your crew." },
  { key: "detectives", name: "Fast detectives", price: 10_000_000, text: "Detectives hired by any crew member find their man 25% faster." },
  { key: "breakout", name: "Breakout crew", price: 10_000_000, text: "+10 points on your chance to bust someone out of jail." },
  { key: "crimes", name: "Better crimes", price: 15_000_000, text: "+5 points on every crime's success chance." },
  { key: "cars", name: "Car thieves", price: 10_000_000, text: "+10 points on your chance to steal a car." },
  { key: "stretch", name: "Short stretch", price: 8_000_000, text: "Every jail sentence is 25% shorter." },
  { key: "rail", name: "Rail pass", price: 5_000_000, text: "Trains and drives take 25% less time." },
  { key: "gym", name: "Gym deal", price: 8_000_000, text: "10% more from every gym session." },
  { key: "crates", name: "Smugglers' rates", price: 12_000_000, text: "Booze crates sell for 5% more." },
  { key: "finds", name: "Lookouts", price: 8_000_000, text: "Items found on crimes turn up 25% more often." },
  { key: "takes", name: "Bigger takes", price: 15_000_000, text: "Crimes pay 10% more cash." }
];

export const perkKey = (crewId: string, key: PerkKey) => `crew-perk-${crewId}-${key}`;

// When the perk ends, in ms since 1970, or 0 if it isn't running.
export async function perkUntil(db: Db, crewId: string, key: PerkKey, now = Date.now()): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: perkKey(crewId, key) } });
  const t = Number(row?.value);
  return Number.isFinite(t) && t > now ? t : 0;
}

// Does this crew have the perk running? (A man with no crew never does.)
export async function hasPerk(db: Db, crewId: string | null | undefined, key: PerkKey, now = Date.now()): Promise<boolean> {
  if (!crewId) return false;
  return (await perkUntil(db, crewId, key, now)) > 0;
}
