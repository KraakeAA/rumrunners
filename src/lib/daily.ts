// The daily login calendar: seven days of rewards, collected once a day (UK days). Miss a day and the run
// starts again at day 1; after day 7 it goes round again. Pure data and sums, safe for server and browser.
// The database row is DailyLogin (prisma/schema.prisma); the route is src/app/api/daily/route.ts.
import type { SupplyKey } from "@/lib/supplies";

export type DailyReward =
  | { kind: "cash"; amount: number }
  | { kind: "bullets"; amount: number }
  | { kind: "gold"; amount: number }
  | { kind: "item"; key: SupplyKey; amount: number };

// What each day gives. Cash and bullets grow with rank so they stay worth having.
export function dailyRewards(day: number, rankLevel: number): DailyReward[] {
  const r = Math.max(1, Math.min(13, Math.floor(rankLevel) || 1));
  switch (day) {
    case 1:
      return [{ kind: "cash", amount: 5_000 * r }];
    case 2:
      return [{ kind: "bullets", amount: 100 * r }];
    case 3:
      return [{ kind: "item", key: "coffee", amount: 2 }];
    case 4:
      return [{ kind: "cash", amount: 15_000 * r }];
    case 5:
      return [{ kind: "item", key: "lootbox", amount: 1 }];
    case 6:
      return [{ kind: "bullets", amount: 250 * r }];
    default:
      // Day 7: the strongbox.
      return [
        { kind: "gold", amount: 5 },
        { kind: "cash", amount: 25_000 * r },
        { kind: "item", key: "lootbox", amount: 2 }
      ];
  }
}

export function dailyLabel(r: DailyReward): string {
  if (r.kind === "cash") return `£${r.amount.toLocaleString("en-GB")}`;
  if (r.kind === "bullets") return `${r.amount.toLocaleString("en-GB")} bullets`;
  if (r.kind === "gold") return `${r.amount} gold`;
  const names: Partial<Record<SupplyKey, string>> = { coffee: "Coffee", lootbox: "Loot Box", beer: "Beer", ticket: "Railway Pass" };
  const n = names[r.key] ?? r.key;
  return r.amount > 1 ? `${n} ×${r.amount}` : n;
}

// Where the run stands today, from the saved row. "next" is the day that can be collected today (or the one that
// was collected today, if done). A run that missed yesterday starts again at day 1.
export function dailyState(row: { day: number; lastDay: string } | null, today: string, yesterday: string) {
  if (!row || !row.lastDay) return { next: 1, collected: false, broken: false };
  if (row.lastDay === today) return { next: Math.max(1, row.day), collected: true, broken: false };
  if (row.lastDay === yesterday) return { next: (row.day % 7) + 1, collected: false, broken: false };
  return { next: 1, collected: false, broken: row.day > 0 };
}
