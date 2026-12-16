// What a car is good for. Pure rules, safe for server and browser.
// A player equips one car (Character > Cars). That car is the one they drive, fill with booze
// and take on organised crime jobs.
import { carModel, currentHeat, heatZone, type CarModel } from "@/lib/era";

// ---- Selling ----
// A car sells for this share of what it is worth, less its damage and how hot it is.
export const SELL_PERCENT = 50;

export function sellValue(model: CarModel, damage: number, heat: number): number {
  const d = Math.max(0, Math.min(100, damage));
  const h = Math.max(0, Math.min(100, heat));
  const hot = 1 - 0.4 * (h / 100); // a red-hot car loses up to 40%
  return Math.max(10, Math.floor(((model.price * SELL_PERCENT) / 100) * ((100 - d) / 100) * hot));
}

// ---- Driving ----
// Fuel is paid per journey. Quicker, thirstier cars cost more.
export function fuelCost(model: CarModel): number {
  return Math.max(5, Math.round(model.price * 0.01 + model.speed * 0.5));
}

// Chance (out of 100) that a drive knocks the car about, and how much damage if it does.
// Slow, battered cars break down more; a better car is kinder to itself.
export function crashChance(model: CarModel, damage: number): number {
  const base = 12 - (model.tier - 1) * 2; // 12, 10, 8, 6, 4
  return Math.min(40, base + Math.floor(damage / 5));
}
export const CRASH_DAMAGE_MIN = 3;
export const CRASH_DAMAGE_MAX = 10;

// ---- Organised crime ----
// The driver's car changes the chance their part goes right, and how big the vault is.
// Speed: a slow car gets caught. Damage and heat take some off. The police car's driver never fails, and the rest of the crew slip half as often.
export const DRIVER_ODDS_MIN = 70;
export const DRIVER_ODDS_MAX = 99;
const SPEED_LOW = 38;
const SPEED_HIGH = 130;

export function driverOdds(model: CarModel, damage: number, heat: number): number {
  if (model.police || model.birthday) return 100;
  const s = Math.max(0, Math.min(1, (model.speed - SPEED_LOW) / (SPEED_HIGH - SPEED_LOW)));
  const base = DRIVER_ODDS_MIN + s * (DRIVER_ODDS_MAX - DRIVER_ODDS_MIN);
  const hurt = Math.min(10, Math.max(0, damage) / 5); // up to 10 points for a wreck
  const hot = heatZone(heat) === "red" ? 5 : 0; // police are looking for it
  return Math.max(55, Math.min(99, Math.round(base - hurt - hot)));
}

// Boot size: a roomy boot carries more of the vault. A tiny boot takes some off (x0.9), the
// biggest boot adds half again (x1.5). The police car rolls like an average car, then pays 1.6 times.
export const DRIVER_VAULT_MIN = 0.9;
export const DRIVER_VAULT_MAX = 1.5;
export const POLICE_VAULT_BONUS = 1.6; // the police car's job pays 1.6 times the normal vault
// The birthday car's one job: nobody can slip, and the vault is exactly this (no lucky boost on top).
export const BIRTHDAY_VAULT = 3_000_000;
export const DRIVER_BOOT_FULL = 900; // crates for the biggest boost
export function driverVaultMultiplier(model: CarModel): number {
  if (model.police) return (DRIVER_VAULT_MIN + DRIVER_VAULT_MAX) / 2; // an average car's roll, then the bonus
  const b = Math.max(0, Math.min(1, model.boot / DRIVER_BOOT_FULL));
  return DRIVER_VAULT_MIN + b * (DRIVER_VAULT_MAX - DRIVER_VAULT_MIN);
}

// What the driver pays for fuel, false plates and bribes, by the class of car.
export const DRIVER_COST_BY_TIER: Record<number, number> = { 1: 12000, 2: 16000, 3: 22000, 4: 30000, 5: 40000 };
export function driverCost(model: CarModel): number {
  return DRIVER_COST_BY_TIER[model.tier] ?? 12000;
}

// With the police car driving, the rest of the crew are covered too: their chance of slipping is halved.
export function policeBackedOdds(odds: number): number {
  return Math.round(100 - (100 - odds) / 2);
}

// The vault bonus the car adds after the roll (only the police car has one).
export function driverVaultBonus(model: CarModel): number {
  return model.police ? POLICE_VAULT_BONUS : 1;
}

// Everything a screen needs to know about one car's driver stats.
export function carStats(
  key: string,
  damage: number,
  heatValue: number,
  heatAt: Date | string,
  now = Date.now()
) {
  const model = carModel(key);
  if (!model) return null;
  const heat = currentHeat(heatValue, heatAt, now);
  return {
    model,
    heat,
    sell: sellValue(model, damage, heat),
    fuel: fuelCost(model),
    odds: driverOdds(model, damage, heat),
    vault: driverVaultMultiplier(model) * driverVaultBonus(model)
  };
}
