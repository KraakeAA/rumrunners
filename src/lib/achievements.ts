// Achievements. Each one is earned when a counter reaches a number. Earned ones are saved on the player for good
// (see achievements-server.ts), so a rebirth that resets the counters doesn't take them away.

export type Tier = "bronze" | "silver" | "gold";

export type AchStats = {
  crimes: number;
  theft: number;
  ocsDone: number;
  ocsLed: number;
  forum: number;
  messages: number;
  strength: number;
  stamina: number;
  agility: number;
  kills: number;
  booze: number;
  busts: number;
  racketeer: number;
  mademan: number;
  streak: number;
  crew: number;
};

export type Ach = { key: string; img: string; name: string; desc: string; stat: keyof AchStats; need: number; tier: Tier };

// The picture of each family: public/images/badges/<file>.webp (a plain emblem; the ring colour is drawn by the game).
export const BADGE_FILE: Record<string, string> = {
  crimes: "1-crimes",
  autotheft: "2-autotheft",
  organised: "3-organised",
  forum: "4-forum",
  messages: "5-messages",
  strength: "6-strength",
  stamina: "7-stamina",
  agility: "8-agility",
  kills: "9-kills",
  bootlegging: "10-bootlegging",
  busts: "11-busts",
  racketeer: "12-racketeer",
  mademan: "13-mademan",
  streak: "14-streak",
  crew: "15-crew"
};

export const TIER_COLOR: Record<Tier, string> = { bronze: "#b0753a", silver: "#c9ced6", gold: "#e4c04d" };
const TIERS: Tier[] = ["bronze", "silver", "gold"];
export const TIER_RANK: Record<Tier, number> = { bronze: 1, silver: 2, gold: 3 };

function fam(img: string, stat: keyof AchStats, needs: number[], names: string[], desc: (n: number) => string): Ach[] {
  return needs.map((need, i) => ({ key: `${img}_${i + 1}`, img, name: names[i], desc: desc(need), stat, need, tier: TIERS[i] }));
}
const one = (img: string, stat: keyof AchStats, name: string, desc: string, tier: Tier = "gold"): Ach => ({ key: `${img}_1`, img, name, desc, stat, need: 1, tier });
const n = (x: number) => x.toLocaleString("en-GB");

export const ACHIEVEMENTS: Ach[] = [
  ...fam("crimes", "crimes", [100, 1000, 10000], ["Petty Thief", "Career Crook", "Criminal Mastermind"], (x) => `Pull off ${n(x)} crimes`),
  ...fam("autotheft", "theft", [50, 500, 5000], ["Joyrider", "Car Thief", "Chop Shop King"], (x) => `Steal ${n(x)} cars`),
  ...fam("organised", "ocsDone", [10, 50, 250], ["Crew Hand", "Heist Regular", "Heist Veteran"], (x) => `Complete ${n(x)} organised crimes`),
  ...fam("organised", "ocsLed", [5, 25, 100], ["Ringleader", "The Planner", "The Architect"], (x) => `Lead ${n(x)} organised crimes`).map((a) => ({ ...a, key: a.key.replace("organised_", "organisedled_") })),
  ...fam("forum", "forum", [10, 100, 1000], ["Forum Newcomer", "Forum Regular", "Forum Legend"], (x) => `Write ${n(x)} forum topics and replies`),
  ...fam("messages", "messages", [100, 1000, 10000], ["Chatterbox", "Gossip", "Voice of the City"], (x) => `Send ${n(x)} messages`),
  ...fam("strength", "strength", [5, 15, 30], ["Tough Lad", "Bruiser", "Iron Fist"], (x) => `Reach Strength level ${x}`),
  ...fam("stamina", "stamina", [5, 15, 30], ["Second Wind", "Long Hauler", "Iron Lungs"], (x) => `Reach Stamina level ${x}`),
  ...fam("agility", "agility", [5, 15, 30], ["Light Feet", "Nimble", "Ghost"], (x) => `Reach Agility level ${x}`),
  ...fam("kills", "kills", [1, 25, 100], ["First Blood", "Hitman", "Executioner"], (x) => (x === 1 ? "Kill a player" : `Kill ${n(x)} players`)),
  ...fam("bootlegging", "booze", [100, 1000, 10000], ["Cellar Hand", "Bootlegger", "Rum King"], (x) => `Sell ${n(x)} crates of booze`),
  ...fam("busts", "busts", [10, 100, 500], ["Lock Picker", "Jailbreaker", "The Great Escape"], (x) => `Break ${n(x)} players out of jail`),
  one("racketeer", "racketeer", "Racketeer", "Earn the Racketeer pass title"),
  one("mademan", "mademan", "Made Man", "Earn the Made Man pass title"),
  ...fam("streak", "streak", [7, 30, 100], ["Regular", "Dedicated", "Devoted"], (x) => `Collect your daily reward ${n(x)} days in a row`),
  one("crew", "crew", "In the Family", "Join a crew", "bronze")
];

export const ACH_BY_KEY: Record<string, Ach> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.key, a]));

// What the screens need to draw one badge.
export type AchView = { key: string; name: string; desc: string; file: string; tier: Tier };
export const viewOf = (a: Ach): AchView => ({ key: a.key, name: a.name, desc: a.desc, file: BADGE_FILE[a.img], tier: a.tier });

export const earnedFrom = (s: AchStats) => ACHIEVEMENTS.filter((a) => s[a.stat] >= a.need).map((a) => a.key);

// Up to 5 shown when they haven't picked: the best one of each kind, best tier first.
export function defaultPicks(earned: string[]): string[] {
  const best = new Map<string, Ach>();
  for (const k of earned) {
    const a = ACH_BY_KEY[k];
    if (!a) continue;
    const cur = best.get(a.img);
    if (!cur || TIER_RANK[a.tier] > TIER_RANK[cur.tier] || (TIER_RANK[a.tier] === TIER_RANK[cur.tier] && a.need > cur.need)) best.set(a.img, a);
  }
  return [...best.values()].sort((x, y) => TIER_RANK[y.tier] - TIER_RANK[x.tier]).slice(0, 5).map((a) => a.key);
}

// The 5 (or fewer) to show: their picks that they have really earned, else the defaults.
export function shownBadges(earned: string[], picks: string[]): AchView[] {
  const ok = picks.filter((k, i) => ACH_BY_KEY[k] && earned.includes(k) && picks.indexOf(k) === i).slice(0, 5);
  return (ok.length ? ok : defaultPicks(earned)).map((k) => viewOf(ACH_BY_KEY[k]));
}
