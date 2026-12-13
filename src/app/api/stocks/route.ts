import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isAdminUser } from "@/lib/admin-bypass";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { STOCKS, TICK_MS, TRADE_FEE, holdCap, priceAt, round2, stockBySymbol, tickNow } from "@/lib/stocks";

const HISTORY_POINTS = 36; // 36 points, one per 5 minute tick: the last three hours
const HISTORY_STEP = 1;
const HOUR_TICKS = 12;

// Every stock with its price now, how it has moved, and what this player holds.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, money: true, rankLevel: true }
  });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const admin = await isAdminUser(userId);
  const held = await prisma.stockHolding.findMany({ where: { playerId: player.id } });
  const byHeld = new Map(held.map((h) => [h.symbol, h]));
  const t = tickNow();

  const stocks = STOCKS.map((s) => {
    const price = priceAt(s, t);
    const hourAgo = priceAt(s, t - HOUR_TICKS);
    const history: number[] = [];
    for (let i = HISTORY_POINTS - 1; i >= 0; i--) history.push(priceAt(s, t - i * HISTORY_STEP));
    const mine = byHeld.get(s.symbol);
    return {
      symbol: s.symbol,
      name: s.name,
      blurb: s.blurb,
      price,
      change: hourAgo > 0 ? round2(((price - hourAgo) / hourAgo) * 100) : 0,
      high: Math.max(...history),
      low: Math.min(...history),
      history,
      shares: mine?.shares ?? 0,
      spent: mine ? round2(mine.spent) : 0
    };
  });

  return NextResponse.json({
    money: player.money,
    cap: admin ? null : holdCap(player.rankLevel),
    fee: TRADE_FEE,
    nextIn: Math.ceil((TICK_MS - (Date.now() % TICK_MS)) / 1000),
    stocks
  });
}

// Buy or sell shares at the current price.
export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = body.action === "sell" ? "sell" : body.action === "buy" ? "buy" : "";
  const stock = stockBySymbol(String(body.symbol ?? ""));
  const qty = Number(body.qty);
  if (!action || !stock) return NextResponse.json({ error: "Unknown stock." }, { status: 400 });
  if (!Number.isSafeInteger(qty) || qty < 1) {
    return NextResponse.json({ error: "Enter a whole number of shares." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId }, select: { id: true, money: true, rankLevel: true } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");
      const admin = await isAdminUser(userId, tx);
      const price = priceAt(stock, tickNow());
      const holding = await tx.stockHolding.findUnique({
        where: { playerId_symbol: { playerId: player.id, symbol: stock.symbol } }
      });
      const have = holding?.shares ?? 0;
      let message = "";

      if (action === "buy") {
        const cap = holdCap(player.rankLevel);
        if (!admin && have + qty > cap) {
          throw new Error(`CAP:${Math.max(0, cap - have)}:${cap}`);
        }
        const cost = round2(price * qty);
        if (!admin && player.money < cost) throw new Error("NO_MONEY");
        await tx.player.update({ where: { id: player.id }, data: { money: { decrement: admin ? 0 : cost } } });
        await tx.stockHolding.upsert({
          where: { playerId_symbol: { playerId: player.id, symbol: stock.symbol } },
          create: { playerId: player.id, symbol: stock.symbol, shares: qty, spent: cost },
          update: { shares: { increment: qty }, spent: { increment: cost } }
        });
        message = `Bought ${qty.toLocaleString("en-GB")} ${stock.symbol} at £${price.toFixed(2)} for £${cost.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`;
      } else {
        if (qty > have || !holding) throw new Error("NOT_ENOUGH");
        const gross = round2(price * qty);
        const fee = round2(gross * TRADE_FEE);
        const net = round2(gross - fee);
        // Cost basis leaves in proportion to the shares sold.
        const basisOut = qty === have ? holding.spent : round2((holding.spent * qty) / have);
        await tx.player.update({ where: { id: player.id }, data: { money: { increment: net } } });
        if (qty === have) {
          await tx.stockHolding.delete({ where: { id: holding.id } });
        } else {
          await tx.stockHolding.update({
            where: { id: holding.id },
            data: { shares: { decrement: qty }, spent: { decrement: basisOut } }
          });
        }
        message = `Sold ${qty.toLocaleString("en-GB")} ${stock.symbol} at £${price.toFixed(2)}. You receive £${net.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} after the £${fee.toFixed(2)} broker fee.`;
      }

      const after = await tx.player.findUnique({ where: { id: player.id }, select: { money: true } });
      return { money: after?.money ?? player.money, message };
    });
    return NextResponse.json(result);
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    if (m === "NO_MONEY") return NextResponse.json({ error: "You can't afford that many shares." }, { status: 400 });
    if (m === "NOT_ENOUGH") return NextResponse.json({ error: "You don't hold that many shares." }, { status: 400 });
    if (m.startsWith("CAP:")) {
      const [, room, cap] = m.split(":");
      return NextResponse.json(
        { error: `Your rank lets you hold ${Number(cap).toLocaleString("en-GB")} shares of each stock. You can buy ${Number(room).toLocaleString("en-GB")} more.` },
        { status: 400 }
      );
    }
    if (m === "PLAYER_NOT_FOUND") return NextResponse.json({ error: "Player not found." }, { status: 404 });
    console.error("Stock trade failed:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
