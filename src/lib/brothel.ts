// The Brothel's hostesses. Each one sells one favour for gold, then needs a rest before she can be booked again.
// Pure data, shared by the server and the browser.
// Running effects are stored as BrothelVisit rows with these keys; readyAt is when the effect ends.
export const HALF_TIMERS_KEY = "buff-halftimers"; // crimes and auto theft waits at half length
export const GYM_HALF_KEY = "buff-gymhalf"; // gym sessions cost half the energy
export const BUFF_MS = 60 * 60 * 1000; // each of those lasts an hour
// Time taken off the organised crime wait each time. The "ocshave" row remembers the total for the latest job.
export const OC_SHAVE_KEY = "ocshave";
export const OC_SHAVE_MS = 2 * 60 * 60 * 1000;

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
    blurb: "Sharp-witted and well connected. She knows people who can bring the next big job forward.",
    line: "Sit down, darling. I know people who make things happen sooner.",
    perk: "-2 hours off your organised crime wait",
    gold: 20,
    cooldownMin: 120,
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
    cooldownMin: 3,
    button: "Enjoy her company"
  }
];
