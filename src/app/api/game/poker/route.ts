import type { Prisma } from "@prisma/client";
import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { evalPoker, freshDeck, type Card } from "@/lib/casino";
import { finishEscrow, startEscrow, validBet, wagerError } from "@/lib/casino-action";

const GAME = "Poker";

type Tx = Prisma.TransactionClient;
const asJson = (v: unknown) => v as unknown as object;

// A hand left undrawn for this long is abandoned: the bet is lost to the casino.
const HAND_EXPIRY_MS = 5 * 60 * 1000;

async function expireStale(tx: Tx, playerId: string) {
  const h = await tx.pokerHand.findUnique({ where: { playerId } });
  if (!h || Date.now() - h.createdAt.getTime() < HAND_EXPIRY_MS) return;
  const removed = await tx.pokerHand.deleteMany({ where: { id: h.id } });
  if (removed.count !== 1) return;
  await finishEscrow(tx, playerId, GAME, h.city, h.bet, 0, { hand: h.hand, rank: "abandoned", label: "Abandoned" }, 0);
}

async function me() {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const player = await prisma.player.findUnique({ where: { userId } });
  return player ? { userId, player } : null;
}

// Resume a hand that has been dealt but not drawn (for example after a page refresh).
export async function GET() {
  const who = await me();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  await prisma.$transaction(async (tx) => {
    await lockPlayer(tx, who.userId);
    await expireStale(tx, who.player.id);
  });
  const h = await prisma.pokerHand.findUnique({ where: { playerId: who.player.id } });
  if (!h) return NextResponse.json({ inPlay: false });
  return NextResponse.json({ inPlay: true, done: false, hand: h.hand as Card[], bet: h.bet, money: who.player.money });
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
    const out = await prisma.$transaction(async (tx: Tx) => {
      await lockPlayer(tx, who.userId);
      await expireStale(tx, playerId);

      if (action === "deal") {
        const bet = Number(body.bet);
        if (!validBet(bet)) throw new Error("BAD_BET");

        const existing = await tx.pokerHand.findUnique({ where: { playerId } });
        if (existing) throw new Error("HAND_IN_PLAY");

        const { city } = await startEscrow(tx, who.userId, GAME, bet);
        const deck = freshDeck();
        const hand = deck.slice(0, 5);
        await tx.pokerHand.create({
          data: { playerId, city, bet, deck: asJson(deck.slice(5)), hand: asJson(hand) }
        });
        const p = await tx.player.findUnique({ where: { id: playerId }, select: { money: true } });
        return { done: false, hand, bet, money: p?.money ?? 0 };
      }

      if (action === "draw") {
        const found = await tx.pokerHand.findUnique({ where: { playerId } });
        if (!found) throw new Error("NO_HAND");

        const hold: boolean[] = Array.isArray(body.hold) ? body.hold.slice(0, 5).map(Boolean) : [];
        while (hold.length < 5) hold.push(false);

        const dealt = found.hand as unknown as Card[];
        let deck = found.deck as unknown as Card[];
        const finalHand = dealt.map((c, i) => {
          if (hold[i]) return c;
          const next = deck[0];
          deck = deck.slice(1);
          return next;
        });

        const rank = evalPoker(finalHand);
        const outcome = { hand: finalHand, dealt, hold, rank: rank.key, label: rank.label };

        const removed = await tx.pokerHand.deleteMany({ where: { id: found.id } });
        if (removed.count !== 1) throw new Error("NO_HAND");

        const paid = await finishEscrow(
          tx,
          playerId,
          GAME,
          found.city,
          found.bet,
          rank.mult,
          outcome,
          Math.floor(found.bet * rank.mult)
        );

        return {
          done: true,
          hand: finalHand,
          dealt,
          hold,
          rank: rank.key,
          label: rank.label,
          mult: rank.mult,
          bet: found.bet,
          money: paid.money,
          payout: paid.payout,
          fullPayout: paid.fullPayout,
          net: paid.net,
          takeover: paid.takeover,
          previousOwner: paid.previousOwner
        };
      }

      throw new Error("BAD_MOVE");
    });

    return NextResponse.json(out);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "BAD_BET") {
      return NextResponse.json({ error: "The minimum bet is £2,500. Enter a whole-number bet of at least £2,500." }, { status: 400 });
    }
    if (message === "BAD_MOVE") {
      return NextResponse.json({ error: "You can't do that right now." }, { status: 400 });
    }
    return wagerError(error, GAME);
  }
}
