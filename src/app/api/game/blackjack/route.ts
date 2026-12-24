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
  // When the player last did something (ms). Every action restarts the 5 minutes.
  at?: number;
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
  if (!h) return;
  const st = stateOf(h as unknown as Row);
  const lastAction = typeof st.at === "number" ? st.at : h.createdAt.getTime();
  if (Date.now() - lastAction < HAND_EXPIRY_MS) return;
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
function view(st: BJState, dealer: Card[], money: number, done: boolean, spend: number = money) {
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
    // Double on any two cards, including each hand after a split (split aces are dealt one card and stand).
    canDouble: Boolean(playing && active.cards.length === 2 && spend >= active.bet),
    canSplit: Boolean(
      playing &&
        !st.split &&
        active.cards.length === 2 &&
        points(active.cards[0]) === points(active.cards[1]) &&
        spend >= active.bet
    ),
    money,
    spend,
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
async function save(tx: Tx, row: Row, st: BJState, deck: Card[]) {
  st.at = Date.now();
  await tx.blackjackHand.update({
    where: { id: row.id },
    data: { state: asJson(st), deck: asJson(deck) }
  });
}

// Hands that have reached 21 or gone bust are finished; move to the next hand that needs a decision.
// Returns false when every hand is finished.
function advance(st: BJState) {
  for (let i = 0; i < st.hands.length; i++) {
    const h = st.hands[i];
        if (!h.done && handValue(h.cards) >= 21) h.done = true;
  }
  const next = st.hands.findIndex((x) => !x.done);
  if (next === -1) return false;
  st.active = next;
  return true;
}

// Once insurance is settled: a dealer or player natural ends the hand, otherwise play goes on.
async function afterInsurance(tx: Tx, row: Row, st: BJState, dealer: Card[], deck: Card[], money: number) {
  st.phase = "play";
  const natural = isBlackjack(dealer) || st.hands.some((x) => isNatural(st, x));
  if (natural) return finish(tx, row, st, dealer, deck);
  if (!advance(st)) return finish(tx, row, st, dealer, deck);
  await save(tx, row, st, deck);
  return { done: false, ...view(st, dealer, money, false, await spendOf(tx, row.playerId, row.city)) };
}

async function moneyOf(tx: Tx, playerId: string) {
  const p = await tx.player.findUnique({ where: { id: playerId }, select: { money: true } });
  return p?.money ?? 0;
}

// What the player can put down at this table: their cash plus any free chips the owner gave them for it.
async function spendOf(tx: Tx, playerId: string, city: string) {
  const cash = await moneyOf(tx, playerId);
  const casino = await tx.casino.findUnique({ where: { city_game: { city, game: GAME } }, select: { id: true, ownerId: true } });
  if (!casino?.ownerId || casino.ownerId === playerId) return cash;
  const free = await tx.casinoFreeChip.findUnique({ where: { casinoId_playerId: { casinoId: casino.id, playerId } }, select: { balance: true } });
  return cash + (free?.balance ?? 0);
}

async function me() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const player = await prisma.player.findUnique({ where: { userId } });
  return player ? { userId, player } : null;
}

// Resume a hand that is in play (for example after a page refresh).
export async function GET() {
  const who = await me();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  await prisma.$transaction(async (tx) => {
    await lockPlayer(tx, who.userId);
    await expireStale(tx, who.player.id);
  });
  const h = await prisma.blackjackHand.findUnique({ where: { playerId: who.player.id } });
  if (!h) return NextResponse.json({ inPlay: false });

  const st = stateOf(h as unknown as Row);
  return NextResponse.json({
    inPlay: true,
    done: false,
    ...view(st, h.dealer as Card[], who.player.money, false, await prisma.$transaction((tx) => spendOf(tx, who.player.id, h.city)))
  });
}
export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const who = await me();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const playerId = who.player.id;

  try {
    const out = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, who.userId);
      await expireStale(tx, playerId);

      if (action === "deal") {
        const bet = Number(body.bet);
        if (!validBet(bet)) throw new Error("BAD_BET");

        const existing = await tx.blackjackHand.findUnique({ where: { playerId } });
        if (existing) throw new Error("HAND_IN_PLAY");

        const { city } = await startEscrow(tx, who.userId, GAME, bet);
        const deck = freshDeck(6);
        const player = [deck[0], deck[2]];
        const dealer = [deck[1], deck[3]];
        const rest = deck.slice(4);
        const st: BJState = {
          hands: [{ cards: player, bet, doubled: false, done: false }],
          active: 0,
          insurance: 0,
          split: false,
          phase: "play",
          at: Date.now()
        };
        const created = await tx.blackjackHand.create({
          data: {
            playerId,
            city,
            bet,
            deck: asJson(rest),
            player: asJson(player),
            dealer: asJson(dealer),
            state: asJson(st)
          }
        });
        const row = created as unknown as Row;
        const money = await moneyOf(tx, playerId);

        // An Ace showing: always offer insurance. If they can't pay the half-stake the button is greyed out.
        if (dealer[0].r === 1 && Math.floor(bet / 2) >= 1) {
          st.phase = "insurance";
          await save(tx, row, st, rest);
          return { done: false, ...view(st, dealer, money, false, await spendOf(tx, playerId, city)) };
        }
        return afterInsurance(tx, row, st, dealer, rest, money);
      }

      const found = await tx.blackjackHand.findUnique({ where: { playerId } });
      if (!found) throw new Error("NO_HAND");
      const row = found as unknown as Row;
      const st = stateOf(row);
      const dealer = row.dealer as Card[];
      let deck = row.deck as Card[];

      if (action === "insurance") {
        if (st.phase !== "insurance") throw new Error("BAD_MOVE");
        if (body.take) {
          const cost = Math.floor(st.hands[0].bet / 2);
          if (cost < 1) throw new Error("BAD_MOVE");
          await takeExtra(tx, playerId, cost, row.city, GAME);
          st.insurance = cost;
        }
        return afterInsurance(tx, row, st, dealer, deck, await moneyOf(tx, playerId));
      }

      if (st.phase !== "play") throw new Error("BAD_MOVE");
      const hand = st.hands[st.active];
      if (!hand || hand.done) throw new Error("BAD_MOVE");

      if (action === "hit") {
        hand.cards = [...hand.cards, deck[0]];
        deck = deck.slice(1);
      } else if (action === "stand") {
        hand.done = true;
      } else if (action === "double") {
        if (hand.cards.length !== 2) throw new Error("BAD_MOVE");
        await takeExtra(tx, playerId, hand.bet, row.city, GAME);
        hand.bet = hand.bet * 2;
        hand.doubled = true;
        hand.cards = [...hand.cards, deck[0]];
        deck = deck.slice(1);
        hand.done = true;
      } else if (action === "split") {
        if (
          st.split ||
          hand.cards.length !== 2 ||
          points(hand.cards[0]) !== points(hand.cards[1])
        ) {
          throw new Error("BAD_MOVE");
        }
        await takeExtra(tx, playerId, hand.bet, row.city, GAME);
        const [a, b] = hand.cards;
        const aces = a.r === 1;
        st.hands = [
          { cards: [a, deck[0]], bet: hand.bet, doubled: false, done: aces },
          { cards: [b, deck[1]], bet: hand.bet, doubled: false, done: aces }
        ];
        st.split = true;
        st.active = 0;
        deck = deck.slice(2);
      } else {
        throw new Error("BAD_MOVE");
      }

      if (!advance(st)) return finish(tx, row, st, dealer, deck);
      await save(tx, row, st, deck);
      return { done: false, ...view(st, dealer, await moneyOf(tx, playerId), false, await spendOf(tx, playerId, row.city)) };
    });

    return NextResponse.json(out);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "BAD_BET") {
      return NextResponse.json({ error: "The minimum bet is £100. Enter a whole-number bet of at least £100." }, { status: 400 });
    }
    if (message === "BAD_MOVE") {
      return NextResponse.json({ error: "You can't do that right now." }, { status: 400 });
    }
    return wagerError(error, GAME);
  }
}
