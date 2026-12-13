import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { isAdminUser } from "@/lib/admin-bypass";
import { lockPlayer } from "@/lib/lock";
import { denyIfDead } from "@/lib/alive";
import { jailRemaining, sendToJail } from "@/lib/jail";
import {
  INSIDE_CAUGHT_CHANCE,
  INSIDE_COST_MULTIPLIER,
  INSIDE_JAIL_SECONDS,
  MAX_HOLD,
  TICK_MS,
  TRADE_FEE,
  eventMarks,
  fairSmooth,
  companyBySymbol,
  holdCap,
  listingBySymbol,
  listings,
  marketMood,
  newsFeed,
  nextRealEvent,
  pendingRumours,
  round2,
  spotNow,
  stockBySymbol,
  tickNow,
  tipCost
} from "@/lib/stocks";
import { PRESSURE_DEPTH, PRESSURE_MAX, impactAt, pressureAt, tradeValue } from "@/lib/stock-math";

const HISTORY_POINTS = 36; // one per 5 minute tick: the last three hours, ending with the price right now
const HOUR_TICKS = 12;
const TRADE_WINDOW_MS = 8 * 3_600_000; // how far back trades still count for prices
const TRADE_KEEP_MS = 10 * 3_600_000; // older trades are thrown away

type Trade = { qty: number; at: number };

const gbp0 = (n: number) => Math.round(n).toLocaleString("en-GB");
const gbp = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// What everyone sees is the same, so it is worked out once and kept for a few seconds.
type Snapshot = {
  at: number;
  stocks: {
    symbol: string;
    name: string;
    blurb: string;
    price: number;
    fair: number;
    pressure: number;
    demand: number;
    change: number;
    high: number;
    low: number;
    history: number[];
    marks: { i: number; up: boolean }[];
  }[];
  news: ReturnType<typeof newsFeed>;
  mood: ReturnType<typeof marketMood>;
  waiting: number;
};
let snapshot: Snapshot | null = null;
const SNAPSHOT_MS = 3000;

async function marketSnapshot(nowMs: number): Promise<Snapshot> {
  if (snapshot && nowMs - snapshot.at < SNAPSHOT_MS && nowMs >= snapshot.at) return snapshot;
  const t = tickNow(nowMs);
  const rows = await prisma.stockTrade.findMany({
    where: { at: { gte: new Date(nowMs - TRADE_WINDOW_MS) } },
    select: { symbol: true, qty: true, at: true }
  });
  const bySymbol = new Map<string, Trade[]>();
  for (const r of rows) {
    const list = bySymbol.get(r.symbol) ?? [];
    list.push({ qty: r.qty, at: r.at.getTime() });
    bySymbol.set(r.symbol, list);
  }
  const stocks = listings(t).map((l) => {
    const s = l.stock;
    const listedMs = l.startTick * TICK_MS; // before it was listed there is no price to show
    const trades = bySymbol.get(s.symbol) ?? [];
    const pressure = pressureAt(trades, nowMs);
    const price = spotNow(s, nowMs, pressure);
    const hourMs = Math.max(listedMs, nowMs - HOUR_TICKS * TICK_MS);
    const hourAgo = spotNow(s, hourMs, pressureAt(trades, hourMs));
    const history: number[] = [];
    for (let i = HISTORY_POINTS - 1; i >= 1; i--) {
      const ms = Math.max(listedMs, (t - i) * TICK_MS);
      history.push(spotNow(s, ms, pressureAt(trades, ms)));
    }
    history.push(price);
    return {
      symbol: s.symbol,
      name: s.name,
      blurb: s.blurb,
      price,
      fair: fairSmooth(s, nowMs),
      pressure: Math.round(pressure * 100) / 100,
      demand: Math.round(impactAt(pressure) * 1000) / 10,
      change: hourAgo > 0 ? round2(((price - hourAgo) / hourAgo) * 100) : 0,
      high: Math.max(...history),
      low: Math.min(...history),
      history,
      marks: eventMarks(s.symbol, t, HISTORY_POINTS)
    };
  });
  snapshot = { at: nowMs, stocks, news: newsFeed(nowMs), mood: marketMood(t), waiting: pendingRumours(nowMs).length };
  return snapshot;
}

// Every stock with its price now, how it has moved, the news, and what this player holds.
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const player = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, money: true, rankLevel: true }
  });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  // Trades are whole pounds now. Tidy up any pennies an older trade left behind.
  if (player.money % 1 !== 0) {
    const whole = Math.round(player.money);
    await prisma.player.updateMany({ where: { id: player.id, money: player.money }, data: { money: whole } }).catch(() => {});
    player.money = whole;
  }

  const admin = await isAdminUser(userId);
  const nowMs = Date.now();
  const snap = await marketSnapshot(nowMs);
  const held = await prisma.stockHolding.findMany({ where: { playerId: player.id } });

  // Shares in a company that has gone bust are worth nothing. They are taken off the player here, once, and he is told.
  const tick = tickNow(nowMs);
  const dead = held.filter((h) => {
    const l = listingBySymbol(h.symbol, tick);
    return !l || h.createdAt.getTime() < l.startTick * TICK_MS;
  });
  const liquidated: { symbol: string; name: string; shares: number; spent: number }[] = [];
  if (dead.length > 0) {
    await prisma.stockHolding.deleteMany({ where: { id: { in: dead.map((h) => h.id) } } }).catch(() => {});
    for (const h of dead) {
      liquidated.push({ symbol: h.symbol, name: companyBySymbol(h.symbol)?.name ?? h.symbol, shares: h.shares, spent: Math.round(h.spent) });
    }
  }
  const byHeld = new Map(held.filter((h) => !dead.includes(h)).map((h) => [h.symbol, h]));

  const stocks = snap.stocks.map((s) => {
    const mine = byHeld.get(s.symbol);
    return { ...s, shares: mine?.shares ?? 0, spent: mine ? Math.round(mine.spent) : 0 };
  });

  const cost = tipCost(player.rankLevel);
  return NextResponse.json({
    money: Math.round(player.money),
    cap: admin ? MAX_HOLD : holdCap(player.rankLevel),
    fee: TRADE_FEE,
    nextIn: Math.ceil((TICK_MS - (nowMs % TICK_MS)) / 1000),
    depth: PRESSURE_DEPTH,
    maxPush: PRESSURE_MAX,
    stocks,
    liquidated,
    news: snap.news,
    mood: snap.mood,
    tip: { cost: admin ? 0 : cost, waiting: snap.waiting },
    inside: { cost: admin ? 0 : cost * INSIDE_COST_MULTIPLIER, risk: Math.round(INSIDE_CAUGHT_CHANCE * 100) }
  });
}

// Buy or sell shares, or pay a broker for word on a rumour.
export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));

  if (body.action === "tip" || body.action === "inside") {
    return brokerWord(userId, body.action);
  }

  const action = body.action === "sell" ? "sell" : body.action === "buy" ? "buy" : "";
  const stock = stockBySymbol(String(body.symbol ?? ""));
  const qty = Number(body.qty);
  if (!action || !stock) return NextResponse.json({ error: "That company is not on the board." }, { status: 400 });
  if (!Number.isSafeInteger(qty) || qty < 1) {
    return NextResponse.json({ error: "Enter a whole number of shares." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      // One trade at a time on each stock, so two players can't both be paid the same price.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"stock:" + stock.symbol}))`;

      const player = await tx.player.findUnique({ where: { userId }, select: { id: true, money: true, rankLevel: true } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");
      const admin = await isAdminUser(userId, tx);
      const nowMs = Date.now();
      const rows = await tx.stockTrade.findMany({
        where: { symbol: stock.symbol, at: { gte: new Date(nowMs - TRADE_WINDOW_MS) } },
        select: { qty: true, at: true }
      });
      const pressure = pressureAt(rows.map((r) => ({ qty: r.qty, at: r.at.getTime() })), nowMs);
      const fair = fairSmooth(stock, nowMs);
      let holding = await tx.stockHolding.findUnique({
        where: { playerId_symbol: { playerId: player.id, symbol: stock.symbol } }
      });
      // Shares left over from an earlier company with the same name are worthless.
      const listing = listingBySymbol(stock.symbol, tickNow(nowMs));
      if (holding && listing && holding.createdAt.getTime() < listing.startTick * TICK_MS) {
        await tx.stockHolding.delete({ where: { id: holding.id } });
        holding = null;
      }
      const have = holding?.shares ?? 0;
      let message = "";

      if (action === "buy") {
        const cap = admin ? MAX_HOLD : holdCap(player.rankLevel);
        if (have + qty > cap) {
          throw new Error(`CAP:${Math.max(0, cap - have)}:${cap}`);
        }
        const deal = tradeValue(fair, pressure, qty);
        const cost = deal.total;
        if (!admin && player.money < cost) throw new Error("NO_MONEY");
        await tx.player.update({ where: { id: player.id }, data: { money: { decrement: admin ? 0 : cost } } });
        await tx.stockHolding.upsert({
          where: { playerId_symbol: { playerId: player.id, symbol: stock.symbol } },
          create: { playerId: player.id, symbol: stock.symbol, shares: qty, spent: cost },
          update: { shares: { increment: qty }, spent: { increment: cost } }
        });
        await tx.stockTrade.create({ data: { symbol: stock.symbol, qty } });
        const after = spotNow(stock, nowMs, pressure + qty);
        message = `Bought ${qty.toLocaleString("en-GB")} ${stock.symbol} at an average of £${gbp(deal.average)} for £${gbp0(cost)}. The price now stands at £${gbp(after)}.`;
      } else {
        if (qty > have || !holding) throw new Error("NOT_ENOUGH");
        const deal = tradeValue(fair, pressure, -qty);
        const gross = deal.total;
        const fee = Math.round(gross * TRADE_FEE);
        const net = gross - fee;
        // Cost basis leaves in proportion to the shares sold.
        const basisOut = qty === have ? holding.spent : Math.round((holding.spent * qty) / have);
        await tx.player.update({ where: { id: player.id }, data: { money: { increment: net } } });
        if (qty === have) {
          await tx.stockHolding.delete({ where: { id: holding.id } });
        } else {
          await tx.stockHolding.update({
            where: { id: holding.id },
            data: { shares: { decrement: qty }, spent: { decrement: basisOut } }
          });
        }
                await tx.stockTrade.create({ data: { symbol: stock.symbol, qty: -qty } });
        const after = spotNow(stock, nowMs, pressure - qty);
        message = `Sold ${qty.toLocaleString("en-GB")} ${stock.symbol} at an average of £${gbp(deal.average)}. You receive £${gbp0(net)} after the £${gbp0(fee)} broker fee. The price now stands at £${gbp(after)}.`;
      }

      // Old trades no longer move anything, so they can go.
      await tx.stockTrade.deleteMany({ where: { at: { lt: new Date(nowMs - TRADE_KEEP_MS) } } });

      const after = await tx.player.findUnique({ where: { id: player.id }, select: { money: true } });
      return { money: after?.money ?? player.money, message };
    });
    snapshot = null; // the trade has moved the price, so work it out afresh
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

// A broker will say whether a rumour is true. An insider will say what is coming next, but the exchange may catch you at it.
async function brokerWord(userId: string, kind: "tip" | "inside") {
  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const player = await tx.player.findUnique({ where: { userId }, select: { id: true, money: true, rankLevel: true, jailUntil: true } });
      if (!player) throw new Error("PLAYER_NOT_FOUND");
      const admin = await isAdminUser(userId, tx);
      const now = new Date();
      const nowMs = now.getTime();
      if (!admin && jailRemaining(player.jailUntil, now) > 0) throw new Error("JAILED");

      if (kind === "tip") {
        const waiting = pendingRumours(nowMs);
        if (waiting.length === 0) throw new Error("NO_RUMOUR");
        const cost = admin ? 0 : tipCost(player.rankLevel);
        if (player.money < cost) throw new Error("NO_MONEY");
        if (cost > 0) await tx.player.update({ where: { id: player.id }, data: { money: { decrement: cost } } });
        const words = waiting.map((e) =>
          e.real
            ? `${e.name}: it's true, the price is going ${e.up ? "up" : "down"}.`
            : `${e.name}: there's nothing in it.`
        );
        return { money: player.money - cost, message: `Your broker says: ${words.join(" ")}`, jailed: false };
      }

      // Inside word
      const ev = nextRealEvent(nowMs);
      if (!ev) throw new Error("NOTHING");
      const cost = admin ? 0 : tipCost(player.rankLevel) * INSIDE_COST_MULTIPLIER;
      if (player.money < cost) throw new Error("NO_MONEY");
      if (cost > 0) await tx.player.update({ where: { id: player.id }, data: { money: { decrement: cost } } });
      const money = player.money - cost;
      if (!admin && Math.random() < INSIDE_CAUGHT_CHANCE) {
        await sendToJail(tx, player.id, INSIDE_JAIL_SECONDS, 2, "Insider dealing on the Stock Exchange", now);
        return {
          money,
          message: "The Stock Exchange committee caught you buying inside word. Your money is gone, you learned nothing, and you are in a cell for insider dealing.",
          jailed: true
        };
      }
      const mins = Math.max(1, Math.round((ev.effectTick * 5 * 60_000 - nowMs) / 60_000));
      const band = ev.size < 0.06 ? "a small move" : ev.size < 0.11 ? "a solid move" : "a big move";
      return {
        money,
        message: `Inside word: ${ev.name} will go ${ev.up ? "up" : "down"}, ${band}, in about ${mins} minute${mins === 1 ? "" : "s"}. Keep it to yourself.`,
        jailed: false
      };
    });
    return NextResponse.json(result);
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    if (m === "JAILED") return NextResponse.json({ error: "You can't meet a broker from a prison cell." }, { status: 403 });
    if (m === "NO_MONEY") return NextResponse.json({ error: "You can't afford his fee." }, { status: 400 });
    if (m === "NO_RUMOUR") return NextResponse.json({ error: "There are no rumours going round to check right now." }, { status: 400 });
    if (m === "NOTHING") return NextResponse.json({ error: "Nobody has anything to tell you right now. Try again later." }, { status: 400 });
    if (m === "PLAYER_NOT_FOUND") return NextResponse.json({ error: "Player not found." }, { status: 404 });
    console.error("Broker word failed:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
