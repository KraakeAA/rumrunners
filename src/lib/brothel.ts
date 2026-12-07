// The Brothel's hostesses. Each one sells one favour for gold, then needs a rest before she can be booked again.
// Pure data, shared by the server and the browser.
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
    blurb: "A little wild, always up for a good time. She knows how to make your troubles disappear.",
    line: "Rough day, sweetheart? Come and sit by me.",
    perk: "-20 heat on every car you own",
    gold: 5,
    cooldownMin: 5,
    button: "Let's have some fun"
  },
  {
    key: "maisie",
    name: "Maisie",
    title: "The Gentle One",
    blurb: "Soft hands and a quiet voice. A gentleman leaves her parlour feeling mended.",
    line: "You look worn through, love. Let me put you right.",
    perk: "Full health",
    gold: 12,
    cooldownMin: 30,
    button: "Be looked after"
  },
  {
    key: "vera",
    name: "Vera",
    title: "The Clever One",
    blurb: "Sharp-witted and well connected. She has a friend at every police station in town.",
    line: "Sit down, darling. I know people who make troubles go away.",
    perk: "Halves the time left on your sentence",
    gold: 20,
    cooldownMin: 60,
    button: "Make a date"
  },
  {
    key: "violet",
    name: "Violet",
    title: "The Finest Company",
    blurb: "Elegant, experienced and always accommodating. She sends a gentleman home refreshed.",
    line: "A gentleman of taste, I see. Do come and sit with me.",
    perk: "Energy filled to the top",
    gold: 30,
    cooldownMin: 3,
    button: "Enjoy her company"
  }
];
