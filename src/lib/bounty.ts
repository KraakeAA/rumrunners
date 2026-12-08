// Bounties on the Hitlist. Adding a target costs the bounty plus a 5% fee that is destroyed.
export const BOUNTY_FEE = 0.05;
export const BOUNTY_MIN = 10;
export const REASON_MAX = 150;
// Hiding who paid costs £15,000 for every rank level the target has (rank 13 = £195,000). Destroyed, like the fee.
export const ANON_FEE_PER_RANK = 15_000;

export function anonymousFee(targetRankLevel: number): number {
  return ANON_FEE_PER_RANK * Math.max(1, Math.floor(targetRankLevel));
}

export function bountyFee(amount: number): number {
  return Math.max(1, Math.ceil(amount * BOUNTY_FEE));
}
