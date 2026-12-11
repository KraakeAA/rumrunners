// The game takes 10% of any money that moves from one player to another
// (sending cash, Escrow, the Marketplace). The fee is destroyed, which keeps money scarce.
// Buying from the game, banking and the casinos carry no fee.
export const TRANSFER_FEE = 0.1;

// What the receiver gets, and what the fee was, for an amount one player sends another.
export function splitTransfer(amount: number): { received: number; fee: number } {
  const fee = Math.floor(amount * TRANSFER_FEE);
  return { received: amount - fee, fee };
}

// Listing something at the Auction House costs 1% of the price (at least £50), paid up front and not
// refunded if the listing is taken down or the lot doesn't sell. The 10% sale tax is separate.
export const LISTING_FEE = 0.01;
export const MIN_LISTING_FEE = 50;
export function listingFee(price: number): number {
  return Math.max(MIN_LISTING_FEE, Math.ceil(price * LISTING_FEE));
}

// Cash or gold. A seller chooses which when listing, and the whole sale (the price, every bid, the fee) is in it.
// Gold has no 10% sale tax (it is scarce enough), only the 1% listing fee, which is at least 1 gold.
export type Currency = "cash" | "gold";
export const asCurrency = (v: unknown): Currency => (v === "gold" ? "gold" : "cash");
export const maxPriceIn = (c: Currency) => (c === "gold" ? 1_000_000 : 1_000_000_000_000_000);
export const listingFeeIn = (c: Currency, price: number) => (c === "gold" ? Math.max(1, Math.ceil(price * LISTING_FEE)) : listingFee(price));
export const saleSplit = (c: Currency, price: number) => (c === "gold" ? { received: price, fee: 0 } : splitTransfer(price));
export const amountIn = (c: Currency, n: number) => (c === "gold" ? `${n.toLocaleString("en-GB")} gold` : `£${n.toLocaleString("en-GB")}`);
