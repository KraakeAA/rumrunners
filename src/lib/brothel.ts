// The Brothel's hostesses. Each one sells one favour for gold, then needs a rest before she can be booked again.
// Pure data, shared by the server and the browser.
// Running effects are stored as BrothelVisit rows with these keys; readyAt is when the effect ends.
export const HALF_TIMERS_KEY = "buff-halftimers"; // crimes and auto theft waits at half length
export const GYM_HALF_KEY = "buff-gymhalf"; // gym sessions cost half the energy
export const JAIL_HALF_KEY = "buff-jailhalf"; // sentences from crimes and auto theft at half length
export const BUFF_MS = 60 * 60 * 1000; // each of those lasts an hour
// Time taken off the organised crime wait each time. The "ocshave" row remembers the total for the latest job.
export const OC_SHAVE_KEY = "ocshave";
export const OC_SHAVE_MS = 2 * 60 * 60 * 1000;

// Violet refills the energy tank, so her price follows the size of the tank, which grows with rank.
// Index 0 is Rank 1; every rank from 13 up pays the top price.
const VIOLET_PRICES = [5, 5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 85, 100];
export function violetPrice(rankLevel: number): number {
  return VIOLET_PRICES[Math.min(VIOLET_PRICES.length, Math.max(1, Math.floor(rankLevel || 1))) - 1];
}

// What a hostess costs this player right now.
export function hostessPrice(h: { key: string; gold: number }, rankLevel: number): number {
  return h.key === "violet" ? violetPrice(rankLevel) : h.gold;
}

export type HostessKey = "violet" | "maisie" | "dolly" | "vera";

export type Hostess = {
  key: HostessKey;
  name: string;
  title: string;
  blurb: string;
  line: string; // what she says in her speech bubble
  perk: string; // what you get
  gold: number; // price in gold
  cooldownMin: number; // minutes before she can be booked again
  button: string;
};

export const HOSTESSES: Hostess[] = [
  {
    key: "dolly",
    name: "Dolly",
    title: "The Life of the Party",
    blurb: "A little wild, always up for a good time. With Dolly around, nothing seems to take long.",
    line: "Rough day, sweetheart? Let's make it go faster.",
    perk: "Crime and auto theft waits at half length for 1 hour",
    gold: 20,
    cooldownMin: 720,
    button: "Let's have some fun"
  },
  {
    key: "maisie",
    name: "Maisie",
    title: "The Gentle One",
    blurb: "Soft hands and a quiet voice. She sends a gentleman back to the gym feeling like he could lift the world.",
    line: "You look worn through, love. Let me get you strong again.",
    perk: "Gym sessions cost half the energy for 1 hour",
    gold: 20,
    cooldownMin: 720,
    button: "Be looked after"
  },
  {
    key: "vera",
    name: "Vera",
    title: "The Clever One",
    blurb: "Sharp-witted and well connected. She knows a few officers who owe her a favour.",
    line: "Sit down, darling. I know men at the station who look the other way.",
    perk: "Jail time from crimes and auto theft at half length for 1 hour",
    gold: 20,
    cooldownMin: 720,
    button: "Make a date"
  },
  {
    key: "violet",
    name: "Violet",
    title: "The Finest Company",
    blurb: "Elegant, experienced and always accommodating. She sends a gentleman home refreshed.",
    line: "A gentleman of taste, I see. Do come and sit with me.",
    perk: "Energy filled to the top",
    gold: 20,
    cooldownMin: 720,
    button: "Enjoy her company"
  }
];
