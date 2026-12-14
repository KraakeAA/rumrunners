// Texas Hold'em, no limit, cash game. Pure game logic: no database, no browser.
// A table is plain data (JSON) so it can be saved and loaded between requests.
// Cards are numbers 0-51: rank = (c % 13) + 2 (2..14, ace = 14), suit = floor(c / 13).

export const SEATS = 9;

export type Stage = "waiting" | "preflop" | "flop" | "turn" | "river";

export type Seat = {
  playerId: string;
  name: string;
  stack: number;
  sittingOut: boolean; // not dealt in
  leaving: boolean; // leaves the table when the hand ends
  inHand: boolean;
  hole: number[];
  bet: number; // chips in front of them this street
  total: number; // chips put in this hand
  folded: boolean;
  allIn: boolean;
  needsAction: boolean;
  actedSeq: number; // raise number they last acted at (-1 = not yet this street)
};

export type PotResult = { amount: number; eligible: number[] };

export type HandResult = {
  handNo: number;
  board: number[];
  pot: number; // total chips played for, before rake
  rake: number;
  winners: { seat: number; name: string; amount: number; label: string | null }[];
  shown: { seat: number; hole: number[]; label: string }[];
  cashouts: { playerId: string; name: string; amount: number }[]; // players who left at the end of the hand
  // Everyone was all in with cards still to come: how many board cards were out when the betting stopped.
  // The screen then deals the rest one street at a time (see runoutMs). null when the hand was played out normally.
  runoutFrom?: number | null;
};

// An all-in run-out is shown like PokerStars: the hands are turned over, then the flop, turn and river
// come out one at a time with a pause between them, and only then is the winner shown.
export const RUNOUT_FIRST_MS = 1500; // hands face up, before the first card comes out
export const RUNOUT_STEP_MS = 2500; // between streets
export const RUNOUT_RESULT_MS = 1500; // after the river, before the winner is shown
export const runoutStreets = (from: number) => (from < 3 ? 3 : from === 3 ? 2 : from === 4 ? 1 : 0);
// How long the whole run-out takes on screen.
export function runoutMs(from: number | null | undefined): number {
  if (from === null || from === undefined) return 0;
  const n = runoutStreets(from);
  return n === 0 ? 0 : RUNOUT_FIRST_MS + (n - 1) * RUNOUT_STEP_MS + RUNOUT_RESULT_MS;
}

export type Table = {
  seats: (Seat | null)[];
  smallBlind: number;
  bigBlind: number;
  rakePct: number; // percent of the pot, taken only if a flop was dealt
  rakeCap: number; // most the house takes from one pot (0 = no cap)
  button: number;
  stage: Stage;
  board: number[];
  deck: number[];
  currentBet: number;
  minRaise: number;
  raiseSeq: number;
  toAct: number; // seat index, -1 when nobody is to act
  handNo: number;
  revealed: number[]; // seats whose cards are shown at showdown
  lastResult: HandResult | null;
  runoutFrom?: number; // set when the betting stopped with everyone all in (see HandResult.runoutFrom)
};

export type Action = { type: "fold" | "check" | "call" | "raise" | "allin"; amount?: number };

export type Legal = {
  toCall: number;
  canCheck: boolean;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
};

export function newTable(opts: { smallBlind: number; bigBlind: number; rakePct?: number; rakeCap?: number }): Table {
  return {
    seats: Array.from({ length: SEATS }, () => null),
    smallBlind: opts.smallBlind,
    bigBlind: opts.bigBlind,
    rakePct: opts.rakePct ?? 0,
    rakeCap: opts.rakeCap ?? 0,
    button: -1,
    stage: "waiting",
    board: [],
    deck: [],
    currentBet: 0,
    minRaise: opts.bigBlind,
    raiseSeq: 0,
    toAct: -1,
    handNo: 0,
    revealed: [],
    lastResult: null
  };
}

// ---------------------------------------------------------------- hands

export const rankOf = (c: number) => (c % 13) + 2;
export const suitOf = (c: number) => Math.floor(c / 13);

const PLURAL = ["", "", "Twos", "Threes", "Fours", "Fives", "Sixes", "Sevens", "Eights", "Nines", "Tens", "Jacks", "Queens", "Kings", "Aces"];
const SINGLE = ["", "", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"];
const BASE5 = 15 ** 5;

function score5(cs: number[]): number {
  const ranks = cs.map(rankOf).sort((a, b) => b - a);
  const flush = cs.every((c) => suitOf(c) === suitOf(cs[0]));
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let straightHigh = 0;
  if (groups.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks[0] === 14 && ranks[1] === 5 && ranks[4] === 2) straightHigh = 5;
  }
  let cat: number;
  let order: number[];
  if (straightHigh && flush) {
    cat = 8;
    order = [straightHigh];
  } else if (groups[0][1] === 4) {
    cat = 7;
    order = groups.map((g) => g[0]);
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    cat = 6;
    order = groups.map((g) => g[0]);
  } else if (flush) {
    cat = 5;
    order = ranks;
  } else if (straightHigh) {
    cat = 4;
    order = [straightHigh];
  } else if (groups[0][1] === 3) {
    cat = 3;
    order = groups.map((g) => g[0]);
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    cat = 2;
    order = groups.map((g) => g[0]);
  } else if (groups[0][1] === 2) {
    cat = 1;
    order = groups.map((g) => g[0]);
  } else {
    cat = 0;
    order = ranks;
  }
  let s = cat;
  for (let i = 0; i < 5; i++) s = s * 15 + (order[i] ?? 0);
  return s;
}

// The best five cards out of five, six or seven. Higher is better.
export function bestScore(cards: number[]): number {
  const n = cards.length;
  if (n === 5) return score5(cards);
  let best = -1;
  for (let a = 0; a < n - 4; a++)
    for (let b = a + 1; b < n - 3; b++)
      for (let c = b + 1; c < n - 2; c++)
        for (let d = c + 1; d < n - 1; d++)
          for (let e = d + 1; e < n; e++) {
            const s = score5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (s > best) best = s;
          }
  return best;
}

export function describe(score: number): string {
  const cat = Math.floor(score / BASE5);
  let rest = score % BASE5;
  const o: number[] = [];
  for (let i = 4; i >= 0; i--) {
    o[i] = rest % 15;
    rest = Math.floor(rest / 15);
  }
  switch (cat) {
    case 8:
      return o[0] === 14 ? "Royal flush" : `Straight flush, ${SINGLE[o[0]]} high`;
    case 7:
      return `Four of a kind, ${PLURAL[o[0]]}`;
    case 6:
      return `Full house, ${PLURAL[o[0]]} full of ${PLURAL[o[1]]}`;
    case 5:
      return `Flush, ${SINGLE[o[0]]} high`;
    case 4:
      return `Straight, ${SINGLE[o[0]]} high`;
    case 3:
      return `Three of a kind, ${PLURAL[o[0]]}`;
    case 2:
      return `Two pair, ${PLURAL[o[0]]} and ${PLURAL[o[1]]}`;
    case 1:
      return `Pair of ${PLURAL[o[0]]}`;
    default:
      return `${SINGLE[o[0]]} high`;
  }
}

// ---------------------------------------------------------------- helpers

const live = (t: Table) => t.seats.flatMap((s, i) => (s && s.inHand && !s.folded ? [i] : []));
const canAct = (t: Table) => live(t).filter((i) => !t.seats[i]!.allIn);

function nextFrom(t: Table, from: number, pred: (i: number, s: Seat) => boolean): number {
  for (let k = 1; k <= SEATS; k++) {
    const i = (from + k) % SEATS;
    const s = t.seats[i];
    if (s && pred(i, s)) return i;
  }
  return -1;
}

export function shuffledDeck(rng: (n: number) => number): number[] {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = rng(i + 1);
    const x = d[i];
    d[i] = d[j];
    d[j] = x;
  }
  return d;
}

// ---------------------------------------------------------------- seating

export function sitDown(t: Table, index: number, playerId: string, name: string, stack: number): string | null {
  if (index < 0 || index >= SEATS || !Number.isInteger(index)) return "That seat does not exist.";
  if (t.seats[index]) return "That seat is taken.";
  if (t.seats.some((s) => s && s.playerId === playerId)) return "You are already at this table.";
  if (!Number.isInteger(stack) || stack <= 0) return "Choose an amount to sit down with.";
  t.seats[index] = {
    playerId,
    name,
    stack,
    sittingOut: false,
    leaving: false,
    inHand: false,
    hole: [],
    bet: 0,
    total: 0,
    folded: false,
    allIn: false,
    needsAction: false,
    actedSeq: -1
  };
  return null;
}

// Adds chips between hands (or while folded). Returns an error message or null.
export function topUp(t: Table, index: number, amount: number): string | null {
  const s = t.seats[index];
  if (!s) return "You are not seated.";
  if (!Number.isInteger(amount) || amount <= 0) return "Choose an amount.";
  if (t.stage !== "waiting" && s.inHand && !s.folded) return "Wait until this hand is over.";
  s.stack += amount;
  if (s.stack >= t.bigBlind) s.sittingOut = false;
  return null;
}

// Stand up. Between hands (or once folded) the seat empties at once and the chips are returned.
// In a live hand the player is folded and leaves when the hand ends.
export function standUp(t: Table, index: number): { error: string | null; cashout: number } {
  const s = t.seats[index];
  if (!s) return { error: "You are not seated.", cashout: 0 };
  if (s.inHand && !s.folded && t.stage !== "waiting") {
    s.leaving = true;
    foldSeat(t, index);
    return { error: null, cashout: 0 };
  }
  if (s.inHand && t.stage !== "waiting") {
    // folded this hand: leave when it ends so the pot maths stays whole
    s.leaving = true;
    return { error: null, cashout: 0 };
  }
  const cashout = s.stack;
  t.seats[index] = null;
  return { error: null, cashout };
}

// ---------------------------------------------------------------- starting a hand

function eligibleToPlay(s: Seat | null): s is Seat {
  return !!s && !s.sittingOut && !s.leaving && s.stack > 0;
}

export function canStartHand(t: Table): boolean {
  return t.stage === "waiting" && t.seats.filter(eligibleToPlay).length >= 2;
}

function post(s: Seat, amount: number) {
  const pay = Math.min(amount, s.stack);
  s.stack -= pay;
  s.bet += pay;
  s.total += pay;
  if (s.stack === 0) s.allIn = true;
}

export function startHand(t: Table, rng: (n: number) => number, testDeck?: number[]): string | null {
  if (t.stage !== "waiting") return "A hand is already being played.";
  const players: number[] = [];
  t.seats.forEach((s, i) => {
    if (eligibleToPlay(s)) players.push(i);
  });
  if (players.length < 2) return "Waiting for more players.";

  // clear last hand
  for (const s of t.seats) {
    if (!s) continue;
    s.inHand = false;
    s.hole = [];
    s.bet = 0;
    s.total = 0;
    s.folded = false;
    s.allIn = false;
    s.needsAction = false;
    s.actedSeq = -1;
  }
  t.board = [];
  t.revealed = [];
  t.lastResult = null;
  delete t.runoutFrom;
  t.handNo += 1;
  t.deck = testDeck ? [...testDeck] : shuffledDeck(rng);

  // the button moves to the next player
  t.button = t.button < 0 ? players[0] : nextFrom(t, t.button, (_i, s) => eligibleToPlay(s));
  for (const i of players) t.seats[i]!.inHand = true;

  // deal two cards each, starting left of the button
  const order = players.length;
  let at = t.button;
  const dealOrder: number[] = [];
  for (let k = 0; k < order; k++) {
    at = nextFrom(t, at, (_i, s) => s.inHand);
    dealOrder.push(at);
  }
  for (let round = 0; round < 2; round++) for (const i of dealOrder) t.seats[i]!.hole.push(t.deck.pop()!);

  // blinds. Heads-up: the button is the small blind.
  const headsUp = order === 2;
  const sb = headsUp ? t.button : dealOrder[0];
  const bb = headsUp ? dealOrder[0] : dealOrder[1];
  post(t.seats[sb]!, t.smallBlind);
  post(t.seats[bb]!, t.bigBlind);
  t.currentBet = t.bigBlind;
  t.minRaise = t.bigBlind;
  t.raiseSeq = 0;
  t.stage = "preflop";
  for (const i of live(t)) {
    const s = t.seats[i]!;
    s.needsAction = !s.allIn;
  }
  // first to act: left of the big blind (heads-up the button/small blind acts first)
  t.toAct = headsUp ? sb : nextFrom(t, bb, (_i, s) => s.inHand);
  advance(t);
  return null;
}
// ---------------------------------------------------------------- acting

export function legalActions(t: Table, index: number): Legal | null {
  if (t.toAct !== index) return null;
  const s = t.seats[index];
  if (!s || !s.inHand || s.folded || s.allIn) return null;
  const owe = t.currentBet - s.bet;
  const toCall = Math.min(owe, s.stack);
  const maxRaiseTo = s.bet + s.stack;
  const reopened = s.actedSeq === -1 || s.actedSeq < t.raiseSeq;
  const canRaise = s.stack > owe && reopened;
  const minRaiseTo = Math.min(t.currentBet + t.minRaise, maxRaiseTo);
  return { toCall, canCheck: owe <= 0, canRaise, minRaiseTo, maxRaiseTo };
}

function foldSeat(t: Table, index: number) {
  const s = t.seats[index]!;
  s.folded = true;
  s.needsAction = false;
  advance(t);
}

export function act(t: Table, index: number, action: Action): string | null {
  if (t.stage === "waiting") return "There is no hand being played.";
  if (t.toAct !== index) return "It is not your turn.";
  const s = t.seats[index];
  const legal = legalActions(t, index);
  if (!s || !legal) return "You cannot act now.";
  const owe = t.currentBet - s.bet;

  let type = action.type;
  let raiseTo = action.amount ?? 0;
  if (type === "allin") {
    if (s.stack <= owe) type = "call";
    else {
      type = "raise";
      raiseTo = legal.maxRaiseTo;
    }
  }

  if (type === "fold") {
    s.folded = true;
    s.needsAction = false;
    s.actedSeq = t.raiseSeq;
    advance(t);
    return null;
  }
  if (type === "check") {
    if (owe > 0) return "You cannot check, there is a bet to call.";
    s.needsAction = false;
    s.actedSeq = t.raiseSeq;
    advance(t);
    return null;
  }
  if (type === "call") {
    const pay = Math.min(owe, s.stack);
    s.stack -= pay;
    s.bet += pay;
    s.total += pay;
    if (s.stack === 0) s.allIn = true;
    s.needsAction = false;
    s.actedSeq = t.raiseSeq;
    advance(t);
    return null;
  }
  // raise (or bet): amount is the total to raise TO on this street
  if (!legal.canRaise) return "You cannot raise now.";
  if (!Number.isInteger(raiseTo)) return "Choose a whole amount.";
  if (raiseTo > legal.maxRaiseTo) return "You do not have that much.";
  if (raiseTo <= t.currentBet) return "A raise must be more than the current bet.";
  if (raiseTo < legal.minRaiseTo && raiseTo !== legal.maxRaiseTo) return `The smallest raise is to ${legal.minRaiseTo}.`;

  const pay = raiseTo - s.bet;
  const size = raiseTo - t.currentBet;
  s.stack -= pay;
  s.bet = raiseTo;
  s.total += pay;
  if (s.stack === 0) s.allIn = true;
  if (size >= t.minRaise) {
    t.minRaise = size;
    t.raiseSeq += 1; // a full raise: everyone may raise again
  }
  t.currentBet = raiseTo;
  for (const i of canAct(t)) if (i !== index) t.seats[i]!.needsAction = true;
  s.needsAction = false;
  s.actedSeq = t.raiseSeq;
  advance(t);
  return null;
}

// What to do when a player's clock runs out: check if free, otherwise fold.
export function autoAct(t: Table): string | null {
  const i = t.toAct;
  if (i < 0) return "Nobody is to act.";
  const s = t.seats[i]!;
  return act(t, i, { type: s.bet >= t.currentBet ? "check" : "fold" });
}

// ---------------------------------------------------------------- moving the hand on

function advance(t: Table) {
  for (;;) {
    const alive = live(t);
    if (alive.length === 1) {
      settle(t, false);
      return;
    }
    const able = canAct(t);
    // nobody can bet any more (everyone but one is all-in and that one has matched)
    if (able.length <= 1) {
      const only = able[0] !== undefined ? t.seats[able[0]]! : null;
      if (!only || only.bet >= t.currentBet) for (const i of alive) t.seats[i]!.needsAction = false;
    }
    const waiting = alive.filter((i) => t.seats[i]!.needsAction && !t.seats[i]!.allIn);
    if (waiting.length > 0) {
      const cur = t.toAct;
      const stay = cur >= 0 && waiting.includes(cur);
      t.toAct = stay ? cur : nextFrom(t, cur < 0 ? t.button : cur, (i) => waiting.includes(i));
      return;
    }
    // betting round is over
    if (t.stage === "river") {
      settle(t, true);
      return;
    }
    // Nobody left who can bet: the rest of the board is dealt straight out (shown slowly on screen).
    if (t.runoutFrom === undefined && canAct(t).length <= 1) t.runoutFrom = t.board.length;
    nextStreet(t);
    if (t.toAct >= 0) return;
  }
}

function nextStreet(t: Table) {
  t.deck.pop(); // burn
  if (t.stage === "preflop") {
    t.board.push(t.deck.pop()!, t.deck.pop()!, t.deck.pop()!);
    t.stage = "flop";
  } else if (t.stage === "flop") {
    t.board.push(t.deck.pop()!);
    t.stage = "turn";
  } else {
    t.board.push(t.deck.pop()!);
    t.stage = "river";
  }
  t.currentBet = 0;
  t.minRaise = t.bigBlind;
  t.raiseSeq = 0;
  const bettors = canAct(t);
  for (const i of live(t)) {
    const s = t.seats[i]!;
    s.bet = 0;
    s.actedSeq = -1;
    s.needsAction = bettors.length >= 2 && !s.allIn;
  }
  t.toAct = bettors.length >= 2 ? nextFrom(t, t.button, (i) => bettors.includes(i)) : -1;
}

// ---------------------------------------------------------------- the end of a hand

function buildPots(t: Table): PotResult[] {
  const alive = live(t);
  const all = t.seats.flatMap((s, i) => (s && s.inHand ? [i] : []));
  const levels = [...new Set(alive.map((i) => t.seats[i]!.total))].sort((a, b) => a - b);
  const pots: PotResult[] = [];
  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    for (const i of all) {
      const tot = t.seats[i]!.total;
      amount += Math.min(tot, level) - Math.min(tot, prev);
    }
    const eligible = alive.filter((i) => t.seats[i]!.total >= level);
    pots.push({ amount, eligible });
    prev = level;
  }
  let extra = 0;
  for (const i of all) extra += Math.max(0, t.seats[i]!.total - prev);
  if (extra > 0 && pots.length) pots[pots.length - 1].amount += extra;
  return pots.filter((p) => p.amount > 0);
}

function settle(t: Table, contested: boolean) {
  const alive = live(t);
  const pots = buildPots(t);
  const totalPot = pots.reduce((n, p) => n + p.amount, 0);

  // the house rake: only if a flop was dealt
  let rake = 0;
  if (t.board.length >= 3 && t.rakePct > 0) {
    rake = Math.floor((totalPot * t.rakePct) / 100);
    if (t.rakeCap > 0) rake = Math.min(rake, t.rakeCap);
    let left = rake;
    for (const p of pots) {
      const take = Math.min(p.amount, left);
      p.amount -= take;
      left -= take;
    }
  }

  const scores = new Map<number, number>();
  if (contested) for (const i of alive) scores.set(i, bestScore([...t.seats[i]!.hole, ...t.board]));

  // winners are paid in seat order starting left of the button, so odd chips are fair
  const fromButton = (i: number) => (i - t.button - 1 + SEATS * 2) % SEATS;
  const won = new Map<number, number>();
  for (const p of pots) {
    if (p.amount <= 0) continue;
    let winners = p.eligible;
    if (contested && winners.length > 1) {
      const best = Math.max(...winners.map((i) => scores.get(i)!));
      winners = winners.filter((i) => scores.get(i) === best);
    }
    winners = [...winners].sort((a, b) => fromButton(a) - fromButton(b));
    const share = Math.floor(p.amount / winners.length);
    let odd = p.amount - share * winners.length;
    for (const i of winners) {
      const extra = odd > 0 ? 1 : 0;
      odd -= extra;
      won.set(i, (won.get(i) ?? 0) + share + extra);
    }
  }
  for (const [i, amount] of won) t.seats[i]!.stack += amount;

  const result: HandResult = {
    handNo: t.handNo,
    board: [...t.board],
    pot: totalPot,
    rake,
    winners: [...won.entries()].map(([seat, amount]) => ({
      seat,
      name: t.seats[seat]!.name,
      amount,
      label: contested ? describe(scores.get(seat)!) : null
    })),
    shown: contested ? alive.map((seat) => ({ seat, hole: [...t.seats[seat]!.hole], label: describe(scores.get(seat)!) })) : [],
    cashouts: [],
    runoutFrom: contested && t.runoutFrom !== undefined ? t.runoutFrom : null
  };
  delete t.runoutFrom;
  t.revealed = contested ? [...alive] : [];

  // finish: clear bets, remove leavers, sit out the broke
  t.stage = "waiting";
  t.toAct = -1;
  t.currentBet = 0;
  for (let i = 0; i < SEATS; i++) {
    const s = t.seats[i];
    if (!s) continue;
    s.bet = 0;
    s.total = 0;
    if (s.leaving) {
      if (s.stack > 0) result.cashouts.push({ playerId: s.playerId, name: s.name, amount: s.stack });
      t.seats[i] = null;
    } else if (s.stack <= 0) {
      s.sittingOut = true;
    }
  }
  t.lastResult = result;
}

// ---------------------------------------------------------------- what a player is allowed to see

export type SeatView = {
  index: number;
  name: string;
  stack: number;
  bet: number;
  folded: boolean;
  allIn: boolean;
  sittingOut: boolean;
  inHand: boolean;
  isButton: boolean;
  isMe: boolean;
  toAct: boolean;
  hole: number[] | null; // your own cards, or others' cards after a showdown; otherwise null (face down)
  hasCards: boolean;
};

export type TableView = {
  handNo: number;
  stage: Stage;
  board: number[];
  pot: number;
  currentBet: number;
  smallBlind: number;
  bigBlind: number;
  button: number;
  toAct: number;
  seats: (SeatView | null)[];
  legal: Legal | null;
  lastResult: HandResult | null;
};

export function viewFor(t: Table, playerId: string | null): TableView {
  const pot = t.seats.reduce((n, s) => n + (s ? s.total : 0), 0);
  const seats = t.seats.map((s, index): SeatView | null => {
    if (!s) return null;
    const mine = playerId !== null && s.playerId === playerId;
    const shown = t.stage === "waiting" && t.revealed.includes(index);
    return {
      index,
      name: s.name,
      stack: s.stack,
      bet: s.bet,
      folded: s.folded,
      allIn: s.allIn,
      sittingOut: s.sittingOut,
      inHand: s.inHand && t.stage !== "waiting",
      isButton: t.button === index,
      isMe: mine,
      toAct: t.toAct === index,
      hole: s.hole.length && (mine || shown) ? [...s.hole] : null,
      hasCards: s.hole.length > 0 && !s.folded && (s.inHand || shown)
    };
  });
  const myIndex = playerId === null ? -1 : t.seats.findIndex((s) => s && s.playerId === playerId);
  return {
    handNo: t.handNo,
    stage: t.stage,
    board: [...t.board],
    pot: t.stage === "waiting" ? 0 : pot,
    currentBet: t.currentBet,
    smallBlind: t.smallBlind,
    bigBlind: t.bigBlind,
    button: t.button,
    toAct: t.toAct,
    seats,
    legal: myIndex >= 0 ? legalActions(t, myIndex) : null,
    lastResult: t.lastResult
  };
}
