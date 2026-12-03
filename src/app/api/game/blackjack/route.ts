import type { Prisma } from "@prisma/client";
import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { dealerPlay, freshDeck, handValue, isBlackjack, type Card } from "@/lib/casino";
import { finishEscrow, startEscrow, takeExtra, validBet, wagerError } from "@/lib/casino-action";

const GAME = "Blackjack";

type Tx = Prisma.TransactionClient;

type BJHand = { cards: Card[]; bet: number; doubled: boolean; done: boolean };
type BJState = {
  hands: BJHand[];
  active: number;
  insurance: number;
  split: boolean;
  phase: "insurance" | "play";
};
type Row = {
  id: string;
  playerId: string;
  city: string;
  bet: number;
  deck: unknown;
  player: unknown;
  dealer: unknown;
  state: unknown;
};

// A hand left unfinished for this long is abandoned: the bet is lost to the casino.
const HAND_EXPIRY_MS = 5 * 60 * 1000;

async function expireStale(tx: Tx, playerId: string) {
  const h = await tx.blackjackHand.findUnique({ where: { playerId } });
  if (!h || Date.now() - h.createdAt.getTime() < HAND_EXPIRY_MS) return;
  const st = stateOf(h as unknown as Row);
  const stake = st.hands.reduce((n, x) => n + x.bet, 0) + st.insurance;
  const removed = await tx.blackjackHand.deleteMany({ where: { id: h.id } });
  if (removed.count !== 1) return;
  await finishEscrow(
    tx,
    playerId,
    GAME,
    h.city,
    stake,
    0,
    { hands: st.hands.map((x) => ({ cards: x.cards, bet: x.bet, result: "abandoned" })), dealer: h.dealer, insurance: st.insurance, label: "Abandoned" },
    0
  );
}

const points = (c: Card) => Math.min(c.r, 10);
const asJson = (v: unknown) => v as unknown as object;

// A hand begun before split, double and insurance existed has no state: build it.
function stateOf(h: Row): BJState {
  const s = h.state as BJState | null;
  if (s && Array.isArray(s.hands)) return s;
  return {
    hands: [{ cards: h.player as Card[], bet: h.bet, doubled: false, done: false }],
    active: 0,
    insurance: 0,
    split: false,
    phase: "play"
  };
}

const isNatural = (st: BJState, hand: BJHand) => !st.split && isBlackjack(hand.cards);

// What the browser may see: the dealer's second card stays face down until the hand ends.
function view(st: BJState, dealer: Card[], money: number, done: boolean) {
  const shown = done ? dealer : [dealer[0]];
  const active = st.hands[st.active];
  const playing = !done && st.phase === "play" && active && !active.done;
  return {
    phase: done ? "done" : st.phase,
    hands: st.hands.map((x) => ({
      cards: x.cards,
      total: handValue(x.cards),
      bet: x.bet,
      doubled: x.doubled,
      done: x.done
    })),
    active: st.active,
    insurance: st.insurance,
    dealer: shown,
    dealerTotal: handValue(shown),
    hidden: !done,
    canDouble: Boolean(playing && active.cards.length === 2 && money >= active.bet),
    canSplit: Boolean(
      playing &&
        !st.split &&
        active.cards.length === 2 &&
        points(active.cards[0]) === points(active.cards[1]) &&
        money >= active.bet
    ),
    money,
    bet: st.hands.reduce((n, x) => n + x.bet, 0)
  };
}

function resultFor(st: BJState, hand: BJHand, dealer: Card[]) {
  const p = handValue(hand.cards);
  const d = handValue(dealer);
  if (p > 21) return { mult: 0, key: "bust" };
  const pbj = isNatural(st, hand);
  const dbj = isBlackjack(dealer);
  if (pbj && !dbj) return { mult: 2.5, key: "blackjack" };
  if (dbj && !pbj) return { mult: 0, key: "lose" };
  if (d > 21) return { mult: 2, key: "win" };
  if (p > d) return { mult: 2, key: "win" };
  if (p === d) return { mult: 1, key: "push" };
  return { mult: 0, key: "lose" };
}

// Plays out the dealer, pays everything and removes the hand.
async function finish(tx: Tx, row: Row, st: BJState, dealerStart: Card[], deck: Card[]) {
  const needDealer = st.hands.some((x) => handValue(x.cards) <= 21 && !isNatural(st, x));
  const dealer = needDealer ? dealerPlay(dealerStart, deck).hand : dealerStart;
  const dealerBj = isBlackjack(dealer);

  const results = st.hands.map((x) => ({ ...resultFor(st, x, dealer), bet: x.bet }));
  const insuranceReturn = st.insurance > 0 && dealerBj ? st.insurance * 3 : 0;
  const totalStake = st.hands.reduce((n, x) => n + x.bet, 0) + st.insurance;
  const totalReturn = results.reduce((n, r) => n + Math.floor(r.bet * r.mult), 0) + insuranceReturn;

  let label: string;
  if (results.length === 1) {
    const r = results[0];
    label =
      r.key === "bust"
        ? "Bust"
        : r.key === "blackjack"
          ? "Blackjack!"
          : r.key === "push"
            ? "Push"
            : r.key === "win"
              ? handValue(dealer) > 21
                ? "Dealer busts"
                : "You win"
              : dealerBj
                ? "Dealer has blackjack"
                : "Dealer wins";
  } else {
    const won = results.filter((r) => r.mult > 1).length;
    label = won === 2 ? "Both hands win" : won === 1 ? "One hand wins" : results.some((r) => r.mult === 1) ? "Push" : "Dealer wins";
  }
  if (insuranceReturn > 0 && results.every((r) => r.mult === 0)) label = "Dealer has blackjack · insurance pays";

  const outcome = {
    hands: st.hands.map((x, i) => ({ cards: x.cards, bet: x.bet, result: results[i].key })),
    dealer,
    insurance: st.insurance,
    label
  };

  const removed = await tx.blackjackHand.deleteMany({ where: { id: row.id } });
  if (removed.count !== 1) throw new Error("NO_HAND");

  const paid = await finishEscrow(
    tx,
    row.playerId,
    GAME,
    row.city,
    totalStake,
    totalStake > 0 ? totalReturn / totalStake : 0,
    outcome,
    totalReturn
  );

  const shape = {
    ...st,
    hands: st.hands.map((x) => ({ ...x, done: true }))
  };
  return {
    done: true,
    label,
    ...view(shape, dealer, paid.money, true),
    results: results.map((r) => r.key),
    bet: totalStake,
    insuranceWon: insuranceReturn > 0,
    payout: paid.payout,
    fullPayout: paid.fullPayout,
    net: paid.net,
    takeover: paid.takeover,
    previousOwner: paid.previousOwner
  };
}
