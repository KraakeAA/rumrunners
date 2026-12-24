// Free chips: an offer from a casino owner. The owner puts money into a pool and sets how much each player may claim.
// A player claims once per round (first come first served, until the pool is empty). The free chips only work at that
// one casino (the game and the city) and are bet before the player's own cash. Winnings are paid as cash, exactly as if
// the player had bet cash. The bet itself goes into the casino's chips as usual.

export const FREE_MIN_RANK = 3; // same as forum drops, so new throwaway accounts can't drain a pool
export const FREE_MAX_AMOUNT = 1_000_000_000_000; // the most one player can claim in one go

export type FreeInfo = {
  on: boolean; // the offer is switched on and has an amount
  amount: number; // what each player can claim
  left: number; // how many claims the pool can still pay
  isOwner: boolean;
  balance: number; // this player's free chips at this casino
  claimed: boolean; // this player has already claimed in the current round
  // Only sent to the owner:
  pool?: number;
  claims?: number;
  claimedTotal?: number;
  switchedOn?: boolean;
};

// Added to a casino's data whenever it changes hands or is dropped: the offer is switched off and emptied, and the
// round goes up so the next owner's offer can be claimed by everyone again. The old owner's pool is refunded by the caller.
export const FREE_RESET = {
  freeOn: false,
  freePool: 0,
  freeAmount: 0,
  freeClaims: 0,
  freeClaimed: 0,
  freeRound: { increment: 1 }
};
