import { CRIMES, crimeChance, crimeEnergy, crimePayRange, gunCrimeBonus, maxEnergyFor, type CrimeDef } from "@/lib/game";
import { canWield, cleanEquipped, findByType } from "@/lib/store";

// The Major tab: one big job at the end of each tier of the Crimes page.
// It opens once you have mastered (100% chance) every crime in that tier.
// It costs a set amount of energy: a full tank at the rank where the tier's last crime unlocks.
// The pay is that energy times what the tier's last crime pays per energy, with a bonus on top.
export const MAJOR_TABS: { from: number; to: number }[] = [
  { from: 1, to: 3 },
  { from: 4, to: 6 },
  { from: 7, to: 11 },
  { from: 12, to: 13 }
];

export const MAJOR_BONUS = 1.7; // paid on top of the tier's best crime, per point of energy
export const MAJOR_CHANCE = 0.9; // a major job can still go wrong
// XP for pulling off each major job, by tier. A failed one gives the XP of a failed crime in that tier.
export const MAJOR_XP = [1000, 2000, 5000, 10000];

export type MajorDef = { tier: number; id: string; name: string; text: string };

export const MAJOR_CRIMES: MajorDef[] = [
  { tier: 0, id: "major_1", name: "The Pawnbroker's Vault", text: "Crack the back-room safe where every pawnbroker in the district keeps the good stuff." },
  { tier: 1, id: "major_2", name: "The Payroll Snatch", text: "Hit the works payroll on the day the wages come in. Armed guards, big envelopes." },
  { tier: 2, id: "major_3", name: "The Docklands Raid", text: "Empty a bonded warehouse on the quayside before the customs men turn up." },
  { tier: 3, id: "major_4", name: "The Great Gold Robbery", text: "The job they will talk about for fifty years. Everything you have goes into it." }
];

// The crimes in one tier, in game order.
export function tierCrimes(tier: number): CrimeDef[] {
  const t = MAJOR_TABS[tier];
  if (!t) return [];
  return CRIMES.filter((c) => c.minRankLevel >= t.from && c.minRankLevel <= t.to);
}

// The tier's last crime sets the pay per point of energy.
export function tierBase(tier: number): CrimeDef | null {
  const list = tierCrimes(tier);
  return list.length ? list[list.length - 1] : null;
}

// The boost the gun in hand gives every crime: the best gun equipped that the player is strong enough to hold.
// The same as the Crimes page works out, so the bars there and the Major tab always agree.
export function gunBonusOf(equipped: unknown, strength: number): number {
  let best = 0;
  for (const key of Object.values(cleanEquipped(equipped))) {
    const item = key ? findByType(key) : undefined;
    if (item && item.kind === "gun" && canWield(item, strength) && item.value > best) best = item.value;
  }
  return best > 0 ? gunCrimeBonus(best) : 0;
}

// A crime counts as done once its bar on the Crimes page shows 100% (practice plus the gun in hand).
export function crimeDone(c: CrimeDef, practiceByName: Map<string, number>, gunBonus = 0): boolean {
  return crimeChance(c, practiceByName.get(c.name) ?? 0, gunBonus) >= 1;
}

// Every crime in the tier is at 100%.
export function tierMastered(tier: number, practiceByName: Map<string, number>, gunBonus = 0): boolean {
  const list = tierCrimes(tier);
  return list.length > 0 && list.every((c) => crimeDone(c, practiceByName, gunBonus));
}

// What a major job pays for a given amount of energy at this rank (the middle of the range, before the random wobble).
export function majorPay(tier: number, rankLevel: number, staminaLevel: number, energy: number): number {
  const base = tierBase(tier);
  if (!base) return 0;
  const range = crimePayRange(base, rankLevel);
  const avg = (range.min + range.max) / 2;
  const cost = Math.max(1, crimeEnergy(base));
  return Math.max(0, Math.round((avg / cost) * Math.max(0, energy) * MAJOR_BONUS));
}

// The energy a major job costs: the full tank you have at the rank where the tier's last crime unlocks.
export function majorMinEnergy(tier: number, _staminaLevel?: number): number {
  const base = tierBase(tier);
  return base ? maxEnergyFor(base.minRankLevel) : 1;
}

// The wait between tries, by tier: 2 hours, 6 hours, 12 hours, 24 hours.
const MAJOR_COOLDOWN_HOURS = [2, 6, 12, 24];
export function majorCooldownSeconds(tier: number): number {
  return (MAJOR_COOLDOWN_HOURS[tier] ?? 2) * 3600;
}

// "2 hr", "24 hr"
export function majorCooldownText(tier: number): string {
  const mins = Math.round(majorCooldownSeconds(tier) / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}
