// Border heat. Pure rules, safe for server and browser.
// Crossing a city border with booze (by car) or with cigarettes and cigars (by train) puts you on the
// police's books at BORDER_HEAT_START. It cools in steps of BORDER_HEAT_STEP every BORDER_HEAT_STEP_MINUTES,
// so it is gone after an hour (6 steps of 15 from 90). Take the train while hot with cigarettes on you and
// your heat is the percentage chance the police seize them all. The car and the train have separate waits;
// this is what makes a quick drive-then-train chain a gamble.
export const BORDER_HEAT_START = 90;
export const BORDER_HEAT_STEP = 15;
export const BORDER_HEAT_STEP_MINUTES = 10;

// Heat now, after cooling. `at` is when the heat was last set.
export function borderHeatNow(heat: number, at: Date | string | null | undefined, now = Date.now()): number {
  if (!heat || heat <= 0 || !at) return 0;
  const steps = Math.floor(Math.max(0, now - new Date(at).getTime()) / (BORDER_HEAT_STEP_MINUTES * 60_000));
  return Math.max(0, heat - steps * BORDER_HEAT_STEP);
}

// Caught at the station: your cases are seized and you spend this long in a cell. You can't pay gold to get
// out of this one (other players can still break you out).
export const STATION_JAIL_SECONDS = 600;
export const STATION_JAIL_SECURITY = 3;
export const STATION_JAIL_REASON = "Caught smuggling at the station";

// Do the police find your cigarettes? Your heat is the chance, out of 100.
export function seizedAtStation(heat: number, roll = Math.random()): boolean {
  return heat > 0 && roll * 100 < heat;
}

// Minutes until the heat is gone (0 if already cool).
export function borderHeatMinutesLeft(heat: number, at: Date | string | null | undefined, now = Date.now()): number {
  const h = borderHeatNow(heat, at, now);
  if (h <= 0 || !at) return 0;
  const stepsLeft = Math.ceil(h / BORDER_HEAT_STEP);
  const intoStep = ((Math.max(0, now - new Date(at).getTime()) / 60_000) % BORDER_HEAT_STEP_MINUTES);
  return Math.max(1, Math.ceil((stepsLeft - 1) * BORDER_HEAT_STEP_MINUTES + (BORDER_HEAT_STEP_MINUTES - intoStep)));
}
