import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { APP_URL, stripePost, stripeReady } from "@/lib/stripe";
import { tooMany } from "@/lib/ratelimit";
import { PASS_NAME, PASS_PRICES, type PassPlan } from "@/lib/racketpass";
import { currentSeason } from "@/lib/racketpass-server";

export const dynamic = "force-dynamic";

// Starts a Racket Pass purchase with a card: makes a Stripe Checkout page and sends back its address.
// The pass is NOT given here. /api/stripe/webhook gives it once Stripe says the payment went through.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!stripeReady()) return NextResponse.json({ error: "Card payments are not open yet. You can use gold instead." }, { status: 503 });

  const body = await req.json().catch(() => ({}));
  const plan: PassPlan | null = body?.plan === "pass" || body?.plan === "passplus" ? body.plan : null;
  if (!plan) return NextResponse.json({ error: "Choose a pass first." }, { status: 400 });
  // UK law: a buyer of digital content must agree that it is delivered at once and that they lose the 14-day right to cancel.
  if (body?.agree !== true) return NextResponse.json({ error: "Tick the box to agree to the Purchase Terms first." }, { status: 400 });

  const me = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, username: true, isNpc: true, user: { select: { email: true, banned: true, emailVerifiedAt: true } } }
  });
  if (!me || me.isNpc || me.user.banned) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  if (!me.user.emailVerifiedAt) return NextResponse.json({ error: "Verify your e-mail address before buying." }, { status: 403 });
  if (tooMany(`pass-checkout:${me.id}`, 5, 60_000)) return NextResponse.json({ error: "Slow down. Try again in a minute." }, { status: 429 });

  const season = await currentSeason();
  const row = await prisma.passProgress.findUnique({ where: { playerId_season: { playerId: me.id, season } }, select: { gold: true } });
  if (row?.gold && plan === "pass") return NextResponse.json({ error: "You already have the Gold Pass this season." }, { status: 400 });

  const p = PASS_PRICES[plan];
  try {
    const session = await stripePost<{ id: string; url: string }>("checkout/sessions", {
      mode: "payment",
      locale: "en-GB",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": "gbp",
      "line_items[0][price_data][unit_amount]": p.pence,
      "line_items[0][price_data][product_data][name]": `${PASS_NAME}: ${p.label} (season ${season})`,
      "line_items[0][price_data][product_data][description]": p.skip
        ? `The Gold track for this season, plus ${p.skip} tiers skipped. Delivered straight away.`
        : "The Gold track for this season. Delivered straight away.",
      customer_email: me.user.email,
      client_reference_id: me.id,
      "metadata[playerId]": me.id,
      "metadata[username]": me.username,
      "metadata[kind]": plan,
      "metadata[season]": season,
      "payment_intent_data[metadata][playerId]": me.id,
      "payment_intent_data[metadata][kind]": plan,
      success_url: `${APP_URL}/racketpass?paid=1`,
      cancel_url: `${APP_URL}/racketpass?cancelled=1`
    });

    await prisma.goldPurchase.create({
      data: { sessionId: session.id, playerId: me.id, username: me.username, gold: 0, pence: p.pence, kind: plan, season }
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Racket Pass checkout failed:", error);
    return NextResponse.json({ error: "The payment page could not be opened. Please try again." }, { status: 502 });
  }
}
