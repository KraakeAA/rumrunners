// Bonds: the way gold is sold. A bond is bought with real money and kept on the e-mail account for as long as
// the player likes (it never expires and can't be traded). Using it, once, turns it into gold for the current
// round. That gold is wiped at the next reset; unused bonds are not. Pure data, shared by server and browser.
export type BondTier = { tier: number; gold: number; price: string; pence: number };

export const BONDS: BondTier[] = [
    { tier: 1, gold: 15, price: "£1.99", pence: 199 },
  { tier: 2, gold: 45, price: "£4.99", pence: 499 },
  { tier: 3, gold: 100, price: "£9.99", pence: 999 },
  { tier: 4, gold: 220, price: "£19.99", pence: 1999 },
  { tier: 5, gold: 600, price: "£49.99", pence: 4999 },
  { tier: 6, gold: 1300, price: "£99.99", pence: 9999 },
  { tier: 7, gold: 2000, price: "£149.99", pence: 14999 },
  { tier: 8, gold: 3500, price: "£249.99", pence: 24999 },
  { tier: 9, gold: 7500, price: "£499.99", pence: 49999 }
];

export const bondOf = (tier: number): BondTier | undefined => BONDS.find((b) => b.tier === tier);

// When round gold is wiped next. Change this line each round so the Bonds page tells the truth.
export const ROUND_RESETS = "28 Dec, 2pm";
