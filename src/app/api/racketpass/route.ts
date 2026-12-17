import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { stripeReady } from "@/lib/stripe";
import {
  DAILY_PLAY_CAP,
  PASS_PRICES,
  PASS_TIERS,
  PLAY_LABELS,
  PLAY_STARS,
  SKIP_GOLD,
  STARS_PER_TIER,
  TIERS,
  UNLOCKS,
  rewardLabel,
  tierOf,
  type PassPlan,
  type Reward
} from "@/lib/racketpass";
import { currentSeason, giveReward, grantGold, passView, touchPass } from "@/lib/racketpass-server";

export const dynamic = "force-dynamic";

class Refuse extends Error {}

// What a reward card shows. Images for items live in public/images/items/supplies/.
function card(r: Reward) {
  return {
    kind: r.kind,
    label: rewardLabel(r),
    key: r.kind === "item" || r.kind === "unlock" ? r.key : null,
    amount: r.kind === "unlock" ? 1 : r.amount,
    permanent: r.kind === "unlock",
    detail: r.kind === "unlock" ? UNLOCKS[r.key].name : null
  };
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const me = await prisma.player.findUnique({ where: { userId }, select: { id: true, rankLevel: true, gold: true } });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const v = await passView(me.id, me.rankLevel);
  const season = await currentSeason();
  return NextResponse.json({
    season,
    stars: v.stars,
    tier: v.tier,
    skip: v.row.skip,
    starsPerTier: STARS_PER_TIER,
    tiers: PASS_TIERS,
    gold: v.row.gold,
    myGold: me.gold,
    streak: v.row.streak,
    todayPlay: v.todayPlay,
    playCap: DAILY_PLAY_CAP,
    playRules: (Object.keys(PLAY_STARS) as (keyof typeof PLAY_STARS)[]).map((k) => ({
      label: PLAY_LABELS[k],
      stars: k === "crates" ? PLAY_STARS[k] * 10 : PLAY_STARS[k]
    })),
    daily: v.daily,
    weekly: v.weekly,
    claimedFree: v.row.claimedFree,
    claimedGold: v.row.claimedGold,
    unlocks: v.unlocks,
    prices: PASS_PRICES,
    skipGold: SKIP_GOLD,
    canPayCard: stripeReady(),
    rewards: TIERS.map((t, i) => ({ tier: i + 1, free: t.free.map(card), gold: t.gold.map(card) }))
  });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  const pre = await prisma.player.findUnique({ where: { userId }, select: { id: true, rankLevel: true, health: true } });
  if (!pre) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  if (pre.health <= 0) return NextResponse.json({ error: "You are dead. Start a new life first." }, { status: 403 });
  // Make sure this season's row is there and today's contracts are dealt before anything is changed.
  await touchPass(pre.id, pre.rankLevel);
  const season = await currentSeason();

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Refuse("Player not found.");
      const row = await tx.passProgress.findUnique({ where: { playerId_season: { playerId: me.id, season } } });
      if (!row) throw new Refuse("The pass isn't ready yet. Try again.");

      // ---- Claim one tier's reward, or everything that's ready ----
      if (action === "claim" || action === "claimall") {
        const v = await passView(me.id, me.rankLevel); // stars as they are now
        const tier = tierOf(v.stars, row.skip);
        const wanted: { t: number; track: "free" | "gold" }[] = [];
        if (action === "claim") {
          const t = Math.floor(Number(body.tier));
          const track = body.track === "gold" ? "gold" : "free";
          if (!(t >= 1 && t <= PASS_TIERS)) throw new Refuse("No such tier.");
          if (t > tier) throw new Refuse(`Reach tier ${t} first.`);
          if (track === "gold" && !row.gold) throw new Refuse("That reward is on the Gold track. Get the Gold Pass to claim it.");
          if ((track === "gold" ? row.claimedGold : row.claimedFree).includes(t)) throw new Refuse("Already claimed.");
          wanted.push({ t, track });
        } else {
          for (let t = 1; t <= tier; t++) {
            if (!row.claimedFree.includes(t)) wanted.push({ t, track: "free" });
            if (row.gold && !row.claimedGold.includes(t)) wanted.push({ t, track: "gold" });
          }
          if (wanted.length === 0) throw new Refuse("Nothing to claim yet.");
        }
        const got: string[] = [];
        const cards: ReturnType<typeof card>[] = [];
        for (const w of wanted) {
          for (const r of TIERS[w.t - 1][w.track]) {
            got.push(await giveReward(tx, me.id, r, season, me.currentCity));
            cards.push(card(r));
          }
        }
        await tx.passProgress.update({
          where: { id: row.id },
          data: {
            claimedFree: [...row.claimedFree, ...wanted.filter((w) => w.track === "free").map((w) => w.t)],
            claimedGold: [...row.claimedGold, ...wanted.filter((w) => w.track === "gold").map((w) => w.t)]
          }
        });
        return { message: `Claimed: ${got.join(", ")}.`, cards };
      }

      // ---- Hand in a finished contract ----
      if (action === "contract") {
        const key = String(body.key ?? "");
        const v = await passView(me.id, me.rankLevel);
        const weekly = key.startsWith("w:");
        const list = weekly ? v.weekly : v.daily;
        const k = list.find((x) => x.key === key);
        if (!k) throw new Refuse("No such contract.");
        if (k.claimed) throw new Refuse("Already handed in.");
        if (k.have < k.target) throw new Refuse("That contract isn't finished yet.");
        await tx.passProgress.update({
          where: { id: row.id },
          data: weekly
            ? { bonus: { increment: k.stars }, weekDone: [...row.weekDone, key] }
            : { bonus: { increment: k.stars }, dayDone: [...row.dayDone, key] }
        });
        return { message: `Contract done: +${k.stars.toLocaleString("en-GB")} Stars.` };
      }

      // ---- Buy the Gold track with gold ----
      if (action === "buy") {
        const plan = (body.plan === "passplus" ? "passplus" : "pass") as PassPlan;
        const p = PASS_PRICES[plan];
        if (row.gold && plan === "pass") throw new Refuse("You already have the Gold Pass this season.");
        // Someone who already has Gold can still buy Gold+ for the 10 tiers, at the difference in price.
        const cost = row.gold ? p.gold - PASS_PRICES.pass.gold : p.gold;
        const paid = await tx.player.updateMany({ where: { id: me.id, gold: { gte: cost } }, data: { gold: { decrement: cost } } });
        if (paid.count !== 1) throw new Refuse(`You need ${cost} gold for that.`);
        await tx.goldSpend.create({ data: { playerId: me.id, item: `Racket Pass: ${p.label}`, amount: cost } });
        await grantGold(tx, me.id, season, p.skip, me.rankLevel);
        return { message: `${p.label} unlocked! The Gold track is yours this season.${p.skip ? ` You jumped ${p.skip} tiers.` : ""}` };
      }

      // ---- Skip a tier for gold ----
      if (action === "skip") {
        const v = await passView(me.id, me.rankLevel);
        if (tierOf(v.stars, row.skip) >= PASS_TIERS) throw new Refuse("You're already at the top tier.");
        const paid = await tx.player.updateMany({ where: { id: me.id, gold: { gte: SKIP_GOLD } }, data: { gold: { decrement: SKIP_GOLD } } });
        if (paid.count !== 1) throw new Refuse(`Skipping a tier costs ${SKIP_GOLD} gold.`);
        await tx.goldSpend.create({ data: { playerId: me.id, item: "Racket Pass: tier skip", amount: SKIP_GOLD } });
        await tx.passProgress.update({ where: { id: row.id }, data: { skip: { increment: 1 } } });
        return { message: "Tier skipped." };
      }

      throw new Refuse("Unknown action.");
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Refuse) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Racket Pass failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
