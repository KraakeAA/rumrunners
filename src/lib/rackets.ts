// Rackets: businesses a player leans on for money by the hour. Each one uses up some of the player's
// Criminal Influence while it runs. Takings build up hour by hour, up to 72 hours' worth, until collected.

export type RacketDef = {
  key: string;
  name: string;
  note: string;
  // Pounds an hour.
  rate: number;
  // How much Criminal Influence it uses while running.
  influence: number;
  // Rank level needed to start it.
  minRank: number;
};

export const RACKETS: RacketDef[] = [
  { key: "numbers", name: "Numbers Racket", note: "A couple of runners take bets on the numbers in the back streets.", rate: 75, influence: 1, minRank: 3 },
  { key: "milkround", name: "Milk Round Racket", note: "Every doorstep on the round pays a little so the milk keeps arriving.", rate: 160, influence: 2, minRank: 4 },
  { key: "shopkeepers", name: "Shopkeeper Protection", note: "Local traders pay to keep their windows in one piece.", rate: 270, influence: 3, minRank: 6 },
  { key: "loansharking", name: "Loan Sharking", note: "Lend to the desperate and collect more than you lent.", rate: 400, influence: 4, minRank: 8 },
  { key: "bookmaking", name: "Illegal Bookmaking", note: "Take bets away from the track where the law can't count them.", rate: 660, influence: 6, minRank: 10 },
  { key: "dockslevy", name: "Dock Levy", note: "Nothing leaves the docks until the right palms are greased.", rate: 960, influence: 8, minRank: 12 }
];

// A racket pays 5% more for every rank you are above the rank it opens at, up to 50% more.
export const RACKET_RANK_BONUS = 0.05;
export const RACKET_RANK_BONUS_MAX = 0.5;

// Pounds an hour this racket pays a player of this rank.
export function racketRate(def: RacketDef, rankLevel: number): number {
  const above = Math.max(0, Math.floor(Number(rankLevel) || 1) - def.minRank);
  return Math.round(def.rate * (1 + Math.min(RACKET_RANK_BONUS_MAX, above * RACKET_RANK_BONUS)));
}

export const RACKET_CAP_HOURS = 72;
const HOUR_MS = 3_600_000;

// Criminal Influence a player has to spend, by rank: 2 up to rank 3, then more with every rank, reaching 20 at the top (rank 13).
// The better rackets cost more of it, so a player has to choose which to run.
export function influenceCapacity(rankLevel: number) {
  const level = Math.max(1, Math.min(13, Math.floor(Number(rankLevel) || 1)));
  return level <= 3 ? 2 : Math.round(2 + (level - 3) * 1.8);
}

// Whole hours of takings waiting, never more than the cap.
export function racketHours(lastCollectAt: Date, now = new Date()) {
  return Math.min(RACKET_CAP_HOURS, Math.max(0, Math.floor((now.getTime() - lastCollectAt.getTime()) / HOUR_MS)));
}

export function racketProfit(rate: number, lastCollectAt: Date, now = new Date()) {
  return racketHours(lastCollectAt, now) * rate;
}

// Where the collection clock moves to after a pay-out. Past the cap it restarts from now; otherwise
// only the paid hours are used up, so a part-hour carries over.
export function nextCollectAt(lastCollectAt: Date, now = new Date()) {
  const hours = racketHours(lastCollectAt, now);
  if (hours >= RACKET_CAP_HOURS) return now;
  return new Date(lastCollectAt.getTime() + hours * HOUR_MS);
}
