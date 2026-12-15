// The Gold Shop catalogue. Pure data, shared by the server and the browser.
export type GoldShopItem = { key: string; name: string; note: string; cost: number };

export const GOLD_SHOP: GoldShopItem[] = [
  { key: "health", name: "Full Health", note: "Instantly heal to full health.", cost: 15 },
  { key: "bullets", name: "50 Bullets", note: "Add 50 bullets to your current stock.", cost: 1 },
  { key: "jail", name: "Get Out of Jail", note: "Get yourself out of jail, no questions asked.", cost: 1 },
  { key: "oc", name: "Reset Organised Crime Timer", note: "Clear your organised crime wait. Only works once 6 hours or less are left.", cost: 60 },
  { key: "travel", name: "Reset Travel Timer", note: "Clear your railway wait so you can travel again straight away.", cost: 10 },
  { key: "travelheat", name: "Reset Travel and Border Heat", note: "Clear your car and railway waits and wipe your border heat, so the police stop watching you.", cost: 20 }
];

// What an item costs right now. While a test switch is on, its reset is free.
export function goldCost(item: GoldShopItem, freeOcReset: boolean, freeTravelReset: boolean): number {
  if (item.key === "oc" && freeOcReset) return 0;
  if ((item.key === "travel" || item.key === "travelheat") && freeTravelReset) return 0;
  return item.cost;
}

// Gold packs for the Purchase Gold tab, paid for through Stripe. pence is what Stripe charges (999 = £9.99).
export const GOLD_PACKS: { gold: number; price: string; pence: number }[] = [
  { gold: 5, price: "£0.99", pence: 99 },
  { gold: 40, price: "£4.99", pence: 499 },
  { gold: 90, price: "£9.99", pence: 999 },
  { gold: 200, price: "£19.99", pence: 1999 },
  { gold: 525, price: "£49.99", pence: 4999 },
  { gold: 1100, price: "£99.99", pence: 9999 },
  { gold: 2875, price: "£249.99", pence: 24999 },
  { gold: 6000, price: "£499.99", pence: 49999 },
  { gold: 13000, price: "£999.99", pence: 99999 }
];
