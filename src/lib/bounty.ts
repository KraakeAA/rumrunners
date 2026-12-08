// Bounties on the Hitlist. Adding a target costs the bounty plus a 5% fee that is destroyed.
export const BOUNTY_FEE = 0.05;
export const BOUNTY_MIN = 10;
export const REASON_MAX = 150;
// Hiding who paid costs £15,000 for every rank level the target has (rank 13 = £195,000). Destroyed, like the fee.
export const ANON_FEE_PER_RANK = 15_000;

export function anonymousFee(targetRankLevel: number): number {
  return ANON_FEE_PER_RANK * Math.max(1, Math.floor(targetRankLevel));
}

// How wanted a man looks on the board, worked out from the total on his head, the way wealth status works from cash.
// Each level has its own wanted picture: public/images/hitlist/wanted-1.webp up to wanted-6.webp.
export const WANTED_LEVELS: { min: number; name: string }[] = [
  { min: 0, name: "Wanted" },
  { min: 1_000_000, name: "Dangerous" },
  { min: 10_000_000, name: "Notorious" },
  { min: 30_000_000, name: "Most Wanted" },
  { min: 100_000_000, name: "Public Enemy" }
];
// Level 6 is for one man only: whoever has the most on his head, as long as it is at least this much.
export const ENEMY_ONE_MIN = 100_000_000;
export const ENEMY_ONE_NAME = "Public Enemy No. 1";

export function wantedLevel(total: number, isTop = false): { level: number; name: string } {
  if (isTop && total >= ENEMY_ONE_MIN) return { level: 6, name: ENEMY_ONE_NAME };
  let level = 1;
  WANTED_LEVELS.forEach((w, i) => {
    if (total >= w.min) level = i + 1;
  });
  return { level, name: WANTED_LEVELS[level - 1].name };
}

export function bountyFee(amount: number): number {
  return Math.max(1, Math.ceil(amount * BOUNTY_FEE));
}
