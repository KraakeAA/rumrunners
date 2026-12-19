import { randomInt } from "crypto";
import { RACE_COLOURS } from "@/lib/racetrack";

export const KENO_PAYOUTS: Record<number, number> = {
  5: 5,
  6: 24,
  7: 142,
  8: 1000,
  9: 4500,
  10: 10000,
};

// How often each number of matches turns up, against a plain fair draw. 5 and 6 come up a bit more
// often and 7 and above a bit less (the rest take up the slack), so the game pays back about 94%.
const KENO_SHAPE: Record<number, number> = { 5: 1.4, 6: 1.4, 7: 0.5, 8: 0.5, 9: 0.5, 10: 0.5 };

function kenoChances(): number[] {
  const comb = (n: number, k: number) => {
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
  };
  const total = comb(80, 20);
  const fair = Array.from({ length: 11 }, (_, k) => (comb(10, k) * comb(70, 20 - k)) / total);
  const shaped = fair.map((p, k) => p * (KENO_SHAPE[k] ?? 1));
  const high = shaped.slice(5).reduce((a, b) => a + b, 0);
  const lowFair = fair.slice(0, 5).reduce((a, b) => a + b, 0);
  const scale = (1 - high) / lowFair;
  return shaped.map((p, k) => (k < 5 ? fair[k] * scale : p));
}
const KENO_CHANCES = kenoChances();

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function drawKeno(selected: number[]) {
  if (
    selected.length !== 10 ||
    new Set(selected).size !== 10 ||
    selected.some(
      (n) => !Number.isInteger(n) || n < 1 || n > 80
    )
  ) {
    throw new Error(
      "Choose exactly 10 different numbers from 1 to 80."
    );
  }

  // Pick how many numbers match first, then lay out 20 balls to show it.
  const roll = randomInt(1_000_000_000) / 1_000_000_000;
  let matches = 0;
  let acc = 0;
  for (let k = 0; k <= 10; k++) {
    acc += KENO_CHANCES[k];
    if (roll < acc) {
      matches = k;
      break;
    }
    matches = k;
  }

  const others = Array.from({ length: 80 }, (_, i) => i + 1).filter((n) => !selected.includes(n));
  const drawn = [...shuffled(selected).slice(0, matches), ...shuffled(others).slice(0, 20 - matches)].sort((a, b) => a - b);
  const multiplier = KENO_PAYOUTS[matches] ?? 0;

  return { drawn, matches, multiplier };
}

// Slots work like a real machine: the result is picked first from the table below, then three
// reels are laid out to show it. Chances are out of 1,000,000 and the machine pays back about 95% overall.
// The wins come in layers so a player is never left without something for long:
//   Common (a win about every 5 spins): two cherries 2x (1 in 6.4) · a 7 on the first reel only 5x (1 in 24)
//   Fairly easy: three cherries 20x (1 in 250)
//   Rare: three single 7s 500x (1 in 23,000, paid from the casino's chips)
//   Occasional: three oranges 50x (1 in 500) · BAR BAR BAR 100x (1 in 600, roughly every 30-40 minutes of play)
//   Jackpots (paid from the shared pots, see slot-jackpots.ts, not by the casino): the 77 symbol on all three reels = Mini
//   (1 in 100,000), the 777 symbol on all three reels = Maximum (1 in 500,000). The chances below are for a bet of £100,000 or more;
//   a smaller bet gets the same chance scaled down by its size (see the slots route).
type SlotRow = { upTo: number; multiplier: number; combination: string; make: () => string[]; jackpot?: "double" | "triple" };
const SLOT_TABLE: SlotRow[] = [];
{
  const others = ["🍒", "🍊", "BAR"];
  const pickOf = (list: string[]) => list[randomInt(list.length)];
  const shuffle = (list: string[]) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  let total = 0;
  const add = (chance: number, multiplier: number, combination: string, make: () => string[], jackpot?: "double" | "triple") => {
    total += chance;
    SLOT_TABLE.push({ upTo: total, multiplier, combination, make, jackpot });
  };
  add(2, 0, "777", () => ["7", "7", "7"], "triple");
  add(43, 500, "7 7 7", () => ["7", "7", "7"]);
  add(1_925, 100, "BAR BAR BAR", () => ["BAR", "BAR", "BAR"]);
  add(2_309, 50, "Orange Orange Orange", () => ["🍊", "🍊", "🍊"]);
  add(4_618, 20, "Cherry Cherry Cherry", () => ["🍒", "🍒", "🍒"]);
  add(10, 0, "77", () => ["7", "7", pickOf(others)], "double");
  add(41_821, 5, "A 7", () => ["7", pickOf(others), pickOf(others)]);
  add(155_800, 2, "Two cherries", () => shuffle(["🍒", "🍒", pickOf(["🍊", "BAR"])]));
}

// A losing spin: no 7, no three of a kind and at most one cherry.
function losingReels(): string[] {
  const shapes = [
    ["🍒", "🍊", "BAR"],
    ["🍊", "🍊", "BAR"],
    ["🍊", "BAR", "BAR"],
    ["🍒", "🍊", "🍊"],
    ["🍒", "BAR", "BAR"]
  ];
  const reels = [...shapes[randomInt(shapes.length)]];
  for (let i = reels.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [reels[i], reels[j]] = [reels[j], reels[i]];
  }
  return reels;
}

// A spin that wins nothing. Used when a jackpot roll is turned down for a small bet.
export function slotsNoWin() {
  return { reels: losingReels(), multiplier: 0, combination: "No win", jackpot: null as "double" | "triple" | null };
}

export function spinSlots() {
  const roll = randomInt(1_000_000);
  const hit = SLOT_TABLE.find((row) => roll < row.upTo);

  if (!hit) {
    return { reels: losingReels(), multiplier: 0, combination: "No win", jackpot: null as "double" | "triple" | null };
  }
  return { reels: hit.make(), multiplier: hit.multiplier, combination: hit.combination, jackpot: hit.jackpot ?? null };
}
/* ------------------------------- Roulette ------------------------------- */
// European single-zero wheel: 0-36.

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export const ROULETTE_BETS = [
  "number", "red", "black", "odd", "even", "low", "high",
  "dozen1", "dozen2", "dozen3", "col1", "col2", "col3",
  "split", "street", "corner", "line"
] as const;

// The bets that cover several numbers on the board: split (2), street (3), corner (4) and six line (6).
// The numbers are checked against the layout of the board, so nobody can ask for four numbers that are not touching.
const INSIDE_PAYS: Record<string, number> = { split: 18, street: 12, corner: 9, line: 6 };

export function validInsideBet(type: string, numbers: unknown): numbers is number[] {
  if (!(type in INSIDE_PAYS) || !Array.isArray(numbers)) return false;
  if (!numbers.every((n) => Number.isInteger(n) && n >= 0 && n <= 36)) return false;
  const nums = [...(numbers as number[])].sort((a, b) => a - b);
  if (new Set(nums).size !== nums.length) return false;
  const row = (n: number) => Math.floor((n - 1) / 3); // the row of three that a number sits in
  const col = (n: number) => (n - 1) % 3;
  switch (type) {
    case "split": {
      if (nums.length !== 2) return false;
      const [a, b] = nums;
      if (a === 0) return b >= 1 && b <= 3;
      return (b - a === 3) || (b - a === 1 && row(a) === row(b));
    }
    case "street": {
      if (nums.length === 3 && nums[0] === 0) return (nums[1] === 1 && nums[2] === 2) || (nums[1] === 2 && nums[2] === 3);
      return nums.length === 3 && nums[0] >= 1 && col(nums[0]) === 0 && nums[1] === nums[0] + 1 && nums[2] === nums[0] + 2;
    }
    case "corner": {
      if (nums.length !== 4 || nums[0] < 1) return false;
      const a = nums[0];
      return col(a) <= 1 && nums[1] === a + 1 && nums[2] === a + 3 && nums[3] === a + 4;
    }
    case "line": {
      if (nums.length !== 6 || nums[0] < 1) return false;
      const a = nums[0];
      return col(a) === 0 && nums[1] === a + 1 && nums[2] === a + 2 && nums[3] === a + 3 && nums[4] === a + 4 && nums[5] === a + 5;
    }
  }
  return false;
}

export type RouletteBet = (typeof ROULETTE_BETS)[number];

export function rouletteColour(n: number): "green" | "red" | "black" {
  return n === 0 ? "green" : RED.has(n) ? "red" : "black";
}

export function spinRoulette(type: string, number?: number) {
  if (!ROULETTE_BETS.includes(type as RouletteBet) || type in INSIDE_PAYS) {
    throw new Error("Choose a bet on the table.");
  }
  if (type === "number" && (!Number.isInteger(number) || (number as number) < 0 || (number as number) > 36)) {
    throw new Error("Pick a number from 0 to 36.");
  }

  const result = randomInt(37);
  const colour = rouletteColour(result);
  let win = false;
  let multiplier = 0;

  switch (type) {
    case "number": win = result === number; multiplier = 36; break;
    case "red": win = colour === "red"; multiplier = 2; break;
    case "black": win = colour === "black"; multiplier = 2; break;
    case "odd": win = result !== 0 && result % 2 === 1; multiplier = 2; break;
    case "even": win = result !== 0 && result % 2 === 0; multiplier = 2; break;
    case "low": win = result >= 1 && result <= 18; multiplier = 2; break;
    case "high": win = result >= 19 && result <= 36; multiplier = 2; break;
    case "dozen1": win = result >= 1 && result <= 12; multiplier = 3; break;
    case "dozen2": win = result >= 13 && result <= 24; multiplier = 3; break;
    case "dozen3": win = result >= 25 && result <= 36; multiplier = 3; break;
    case "col1": win = result !== 0 && result % 3 === 1; multiplier = 3; break;
    case "col2": win = result !== 0 && result % 3 === 2; multiplier = 3; break;
    case "col3": win = result !== 0 && result % 3 === 0; multiplier = 3; break;
  }

  return { result, colour, betType: type, betNumber: number ?? null, win, multiplier: win ? multiplier : 0 };
}


// What a single roulette bet pays (stake included) for a given result, or 0 if it loses.
export function rouletteMultiplier(type: string, number: number | undefined, result: number, numbers?: number[]): number {
  const colour = rouletteColour(result);
  switch (type) {
    case "split":
    case "street":
    case "corner":
    case "line": return numbers && numbers.includes(result) ? INSIDE_PAYS[type] : 0;
    case "number": return result === number ? 36 : 0;
    case "red": return colour === "red" ? 2 : 0;
    case "black": return colour === "black" ? 2 : 0;
    case "odd": return result !== 0 && result % 2 === 1 ? 2 : 0;
    case "even": return result !== 0 && result % 2 === 0 ? 2 : 0;
    case "low": return result >= 1 && result <= 18 ? 2 : 0;
    case "high": return result >= 19 && result <= 36 ? 2 : 0;
    case "dozen1": return result >= 1 && result <= 12 ? 3 : 0;
    case "dozen2": return result >= 13 && result <= 24 ? 3 : 0;
    case "dozen3": return result >= 25 && result <= 36 ? 3 : 0;
    case "col1": return result !== 0 && result % 3 === 1 ? 3 : 0;
    case "col2": return result !== 0 && result % 3 === 2 ? 3 : 0;
    case "col3": return result !== 0 && result % 3 === 0 ? 3 : 0;
    default: return 0;
  }
}

export type RouletteStake = { type: string; number?: number; numbers?: number[]; amount: number };

// One spin of the wheel, settling every bet placed on the table.
export function spinRouletteTable(stakes: RouletteStake[]) {
  if (!Array.isArray(stakes) || stakes.length === 0 || stakes.length > 60) {
    throw new Error("Place a bet on the table first.");
  }
  for (const b of stakes) {
    if (!ROULETTE_BETS.includes(b.type as RouletteBet)) throw new Error("Choose a bet on the table.");
    if (b.type === "number" && (!Number.isInteger(b.number) || (b.number as number) < 0 || (b.number as number) > 36)) {
      throw new Error("Pick a number from 0 to 36.");
    }
    if (b.type in INSIDE_PAYS && !validInsideBet(b.type, b.numbers)) throw new Error("Those numbers do not touch on the board.");
    if (!Number.isSafeInteger(b.amount) || b.amount < 1) throw new Error("Every chip needs a whole-pound amount.");
  }

  const result = randomInt(37);
  const colour = rouletteColour(result);
  const bets = stakes.map((b) => {
    const payout = b.amount * rouletteMultiplier(b.type, b.number, result, b.numbers);
    return { type: b.type, number: b.type === "number" ? b.number ?? null : null, numbers: b.type in INSIDE_PAYS ? b.numbers ?? null : null, amount: b.amount, win: payout > 0, payout };
  });
  const totalBet = bets.reduce((sum, b) => sum + b.amount, 0);
  const totalPayout = bets.reduce((sum, b) => sum + b.payout, 0);

  return { result, colour, bets, totalBet, totalPayout };
}
/* --------------------------------- Cards -------------------------------- */

export type Card = { r: number; s: number }; // r: 1 (ace) to 13 (king), s: 0-3

export function freshDeck(decks = 1): Card[] {
  const deck: Card[] = [];
  for (let d = 0; d < decks; d++) for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ r, s });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/* ------------------------------ Video poker ----------------------------- */
// Jacks or Better. Five cards are dealt, the player keeps any of them and the rest are replaced once.
// "Full pay" 9/6 table: pays back about 99.5% with perfect play (about 97-98% for most players).

export const POKER_PAYS: { key: string; label: string; mult: number }[] = [
  { key: "royal", label: "Royal Flush", mult: 800 },
  { key: "straightflush", label: "Straight Flush", mult: 50 },
  { key: "four", label: "Four of a Kind", mult: 25 },
  { key: "fullhouse", label: "Full House", mult: 9 },
  { key: "flush", label: "Flush", mult: 6 },
  { key: "straight", label: "Straight", mult: 4 },
  { key: "three", label: "Three of a Kind", mult: 3 },
  { key: "twopair", label: "Two Pair", mult: 2 },
  { key: "jacks", label: "Jacks or Better", mult: 1 }
];

export function evalPoker(hand: Card[]) {
    const ranks = hand.map((c) => c.r).sort((a, b) => a - b);
  const flush = hand.every((c) => c.s === hand[0].s);
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.values()].sort((a, b) => b - a);
  const distinct = counts.size === 5;
  const wheel = distinct && ranks.join() === "1,2,3,4,5";
  const broadway = distinct && ranks.join() === "1,10,11,12,13";
  const straight = distinct && (ranks[4] - ranks[0] === 4 || wheel || broadway);

  let key = "none";
  if (straight && flush) key = broadway ? "royal" : "straightflush";
  else if (groups[0] === 4) key = "four";
  else if (groups[0] === 3 && groups[1] === 2) key = "fullhouse";
  else if (flush) key = "flush";
  else if (straight) key = "straight";
  else if (groups[0] === 3) key = "three";
  else if (groups[0] === 2 && groups[1] === 2) key = "twopair";
  else if (groups[0] === 2) {
    const pair = [...counts.entries()].find(([, n]) => n === 2)?.[0] ?? 0;
    if (pair === 1 || pair >= 11) key = "jacks";
  }

  const found = POKER_PAYS.find((p) => p.key === key);
  return found ? { key, label: found.label, mult: found.mult } : { key: "none", label: "No win", mult: 0 };
}

/* ---------------------------------- War --------------------------------- */
// Ace is high. A tie goes to war: one more card each, and the player wins
// the war on a tie or better. A won war pays 1.5x the bet.

const warValue = (c: Card) => (c.r === 1 ? 14 : c.r);

export function playWar() {
  const deck = freshDeck();
  const player = deck[0];
  const dealer = deck[1];
  const a = warValue(player);
  const b = warValue(dealer);

  if (a !== b) {
    return { player, dealer, war: false, warPlayer: null, warDealer: null, win: a > b, multiplier: a > b ? 2 : 0 };
  }

  const warPlayer = deck[8];
  const warDealer = deck[9];
  const win = warValue(warPlayer) >= warValue(warDealer);
  return { player, dealer, war: true, warPlayer, warDealer, win, multiplier: win ? 1.5 : 0 };
}

/* ------------------------------- Blackjack ------------------------------ */

export function handValue(hand: Card[]) {
  let total = 0;
  let aces = 0;
  for (const c of hand) {
    if (c.r === 1) { aces++; total += 11; }
    else total += Math.min(c.r, 10);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

export const isBlackjack = (hand: Card[]) => hand.length === 2 && handValue(hand) === 21;

// Dealer stands on all 17s. Returns the dealer's finished hand.
export function dealerPlay(dealer: Card[], deck: Card[]) {
  const hand = [...dealer];
  const rest = [...deck];
  while (handValue(hand) < 17) hand.push(rest.shift() as Card);
  return { hand, rest };
}

// Multiplier of the bet returned: 0 lose, 1 push, 2 win, 2.5 blackjack.
export function blackjackResult(player: Card[], dealer: Card[]) {
  const p = handValue(player);
  const d = handValue(dealer);
  if (p > 21) return { multiplier: 0, label: "Bust" };
  if (isBlackjack(player) && !isBlackjack(dealer)) return { multiplier: 2.5, label: "Blackjack!" };
  if (isBlackjack(dealer) && !isBlackjack(player)) return { multiplier: 0, label: "Dealer has blackjack" };
  if (d > 21) return { multiplier: 2, label: "Dealer busts" };
  if (p > d) return { multiplier: 2, label: "You win" };
  if (p === d) return { multiplier: 1, label: "Push" };
  return { multiplier: 0, label: "Dealer wins" };
}

/* -------------------------------- Racetrack ------------------------------- */

// The colour you back wins a little under 1 time in its payout (2x = just under 1 in 2 ... 11x = just under
// 1 in 11), so every colour pays back 96% on average. When you lose, another colour is shown winning
// (27720 is the lowest number every payout from 2 to 11 divides into).
const RACE_DENOM = 27720 * 50; // chances are out of this
const RACE_RETURN = 48; // 48 out of 50 = pays back 96%

export function runRace(pick: string) {
  const colours = RACE_COLOURS;
  const picked = colours.find((c) => c.key === pick);
  if (!picked) throw new Error("Choose a colour.");
  // Your colour wins 96% of 1 time in its payout: pays 2x wins just under 1 in 2, pays 11x just under 1 in 11.
  const win = randomInt(RACE_DENOM) < (27720 * RACE_RETURN) / picked.mult;
  let winner = picked;
  if (!win) {
    // Someone else takes the race; the shorter-priced colours take it more often.
    const others = colours.filter((c) => c.key !== picked.key);
    const weights = others.map((c) => 27720 / c.mult);
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = randomInt(total);
    winner = others[others.length - 1];
    for (let i = 0; i < others.length; i++) {
      if (roll < weights[i]) {
        winner = others[i];
        break;
      }
      roll -= weights[i];
    }
  }
  return {
    pick: picked.key,
    winner: winner.key,
    multiplier: win ? picked.mult : 0
  };
}
