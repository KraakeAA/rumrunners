// The Gold Shop catalogue. Pure data, shared by the server and the browser.
export type GoldShopItem = { key: string; name: string; note: string; cost: number };

export const GOLD_SHOP: GoldShopItem[] = [
  { key: "health", name: "Full Health", note: "Instantly heal to full health.", cost: 15 },
  { key: "bullets", name: "50 Bullets", note: "Add 50 bullets to your current stock.", cost: 1 },
  { key: "jail", name: "Get Out of Jail", note: "Get yourself out of jail, no questions asked.", cost: 1 },
  { key: "oc", name: "Reset Organised Crime Timer", note: "Clear your organised crime wait. Only works once 6 hours or less are left.", cost: 60 }
];

// What an item costs right now. While the organised crime test switch is on, the reset is free.
export function goldCost(item: GoldShopItem, freeOcReset: boolean): number {
  return item.key === "oc" && freeOcReset ? 0 : item.cost;
}

// Gold packs for the Purchase Gold tab. Real-money purchases are not open yet.
export const GOLD_PACKS: { gold: number; price: string }[] = [
  { gold: 5, price: "£0.99" },
  { gold: 40, price: "£4.99" },
  { gold: 90, price: "£9.99" },
  { gold: 200, price: "£19.99" },
  { gold: 525, price: "£49.99" },
  { gold: 1100, price: "£99.99" },
  { gold: 2875, price: "£249.99" },
  { gold: 6000, price: "£499.99" },
  { gold: 13000, price: "£999.99" }
];
