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
  const base = 12 - (model.tier - 1) * 2; // 12, 10, 8, 6
  return Math.min(40, base + Math.floor(damage / 5));
}
export const CRASH_DAMAGE_MIN = 3;
export const CRASH_DAMAGE_MAX = 10;

// ---- Organised crime ----
// The driver's car changes the chance their part goes right, and how big the vault is.
// Speed: a slow car gets caught. Damage and heat take a little off.
export const DRIVER_ODDS_MIN = 85;
export const DRIVER_ODDS_MAX = 99;
const SPEED_LOW = 38;
const SPEED_HIGH = 100;

export function driverOdds(model: CarModel, damage: number, heat: number): number {
  const s = Math.max(0, Math.min(1, (model.speed - SPEED_LOW) / (SPEED_HIGH - SPEED_LOW)));
  const base = DRIVER_ODDS_MIN + s * (DRIVER_ODDS_MAX - DRIVER_ODDS_MIN);
  const hurt = Math.min(5, Math.max(0, damage) / 10); // up to 5 points for a wreck
  const hot = heatZone(heat) === "red" ? 2 : 0; // police are looking for it
  return Math.max(70, Math.min(99, Math.round(base - hurt - hot)));
}

// Boot size: a roomy boot carries more of the vault. Between 0.95 and 1.2, the same range as the old kit.
export const DRIVER_VAULT_MIN = 0.95;
export const DRIVER_VAULT_MAX = 1.2;
export const DRIVER_BOOT_FULL = 900; // crates for the biggest boost
export function driverVaultMultiplier(model: CarModel): number {
  const b = Math.max(0, Math.min(1, model.boot / DRIVER_BOOT_FULL));
  return DRIVER_VAULT_MIN + b * (DRIVER_VAULT_MAX - DRIVER_VAULT_MIN);
}

// What the driver pays for fuel, false plates and bribes, by the class of car.
export const DRIVER_COST_BY_TIER: Record<number, number> = { 1: 12000, 2: 16000, 3: 22000, 4: 30000 };
export function driverCost(model: CarModel): number {
  return DRIVER_COST_BY_TIER[model.tier] ?? 12000;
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
    vault: driverVaultMultiplier(model)
  };
}
