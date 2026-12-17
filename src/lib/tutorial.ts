// The starter guide: a short list of first jobs that walks a new player round the game, each with a small reward.
// Every step is checked from what the player has really done (their counters), so it can't be skipped by tapping.
// Shown to players up to rank 4 who haven't finished or hidden it. Pure data: safe for server and browser.
import type { SupplyKey } from "@/lib/supplies";

export const TUTORIAL_MAX_RANK = 4;

export type TutorialReward =
  | { kind: "cash"; amount: number }
  | { kind: "bullets"; amount: number }
  | { kind: "gold"; amount: number }
  | { kind: "item"; key: SupplyKey; amount: number };

// What the server reads to tick the steps off.
export type TutorialFacts = {
  crimes: number;
  daily: number;
  gym: number;
  bank: number;
  boozeBought: number;
  travelled: boolean;
  boozeSold: number;
  chatSent: number;
  rankLevel: number;
};

export type TutorialStep = {
  key: string;
  title: string;
  hint: string; // what Sal says about it
  href: string; // the page to go to
  icon: string;
  done: (f: TutorialFacts) => boolean;
  rewards: TutorialReward[];
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    key: "crime",
    title: "Pull off your first crime",
    hint: "Every villain starts small. Pick a job on the Crimes page and have a go.",
    href: "/crimes",
    icon: "🕵️",
    done: (f) => f.crimes >= 1,
    rewards: [{ kind: "cash", amount: 2_500 }]
  },
  {
    key: "daily",
    title: "Collect your daily reward",
    hint: "Turn up every day and it pays. Day 7 opens the Strongbox.",
    href: "/dailyrewards",
    icon: "📅",
    done: (f) => f.daily >= 1,
    rewards: [{ kind: "bullets", amount: 50 }]
  },
  {
    key: "gym",
    title: "Train at the Gymnasium",
    hint: "A strong arm wins fights. One session will do for now.",
    href: "/gymnasium",
    icon: "🥊",
    done: (f) => f.gym > 0,
    rewards: [{ kind: "item", key: "coffee", amount: 1 }]
  },
  {
    key: "bank",
    title: "Put some cash in the bank",
    hint: "Cash in your pocket can be taken. Money in the Local Bank is safe and earns interest.",
    href: "/localbank",
    icon: "🏦",
    done: (f) => f.bank > 0,
    rewards: [{ kind: "cash", amount: 5_000 }]
  },
  {
    key: "buy",
    title: "Buy a crate of booze",
    hint: "This is where the money is. Buy cheap in one city and sell dear in another.",
    href: "/bootlegging",
    icon: "🍾",
    done: (f) => f.boozeBought >= 1,
    rewards: [{ kind: "cash", amount: 5_000 }]
  },
  {
    key: "travel",
    title: "Take a trip to another city",
    hint: "Catch the train or drive. Every city pays different prices.",
    href: "/travel",
    icon: "🚂",
    done: (f) => f.travelled,
    rewards: [{ kind: "item", key: "ticket", amount: 1 }]
  },
  {
    key: "sell",
    title: "Sell your booze",
    hint: "Sell where you didn't buy it. Haggle if you dare.",
    href: "/bootlegging",
    icon: "💷",
    done: (f) => f.boozeSold >= 1,
    rewards: [{ kind: "cash", amount: 10_000 }]
  },
  {
    key: "chat",
    title: "Say hello in Chat",
    hint: "Every firm needs friends. Introduce yourself to the city.",
    href: "/chat",
    icon: "💬",
    done: (f) => f.chatSent >= 1,
    rewards: [{ kind: "item", key: "lootbox", amount: 1 }]
  },
  {
    key: "rank",
    title: "Reach rank 2",
    hint: "Keep pulling jobs and you'll move up. Then the city really opens up.",
    href: "/crimes",
    icon: "⭐",
    done: (f) => f.rankLevel >= 2,
    rewards: [
      { kind: "gold", amount: 5 },
      { kind: "cash", amount: 25_000 }
    ]
  }
];

export function tutorialLabel(r: TutorialReward): string {
  if (r.kind === "cash") return `£${r.amount.toLocaleString("en-GB")}`;
  if (r.kind === "bullets") return `${r.amount} bullets`;
  if (r.kind === "gold") return `${r.amount} gold`;
  const names: Partial<Record<SupplyKey, string>> = { coffee: "Coffee", lootbox: "Loot Box", ticket: "Railway Pass", beer: "Beer" };
  const n = names[r.key] ?? r.key;
  return r.amount > 1 ? `${n} ×${r.amount}` : n;
}
