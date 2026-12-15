import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { GOLD_PACKS } from "@/lib/goldshop";
import { APP_URL, stripePost, stripeReady } from "@/lib/stripe";
import { tooMany } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// Starts a gold purchase: makes a Stripe Checkout page for the chosen pack and sends back its address.
// The gold is NOT added here. It is added by /api/stripe/webhook once Stripe says the payment went through.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  if (!stripeReady()) {
    return NextResponse.json({ error: "Buying gold with real money is not open yet." }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const index = Number(body?.pack);
  const pack = Number.isInteger(index) ? GOLD_PACKS[index] : undefined;
  if (!pack) return NextResponse.json({ error: "Choose a gold package first." }, { status: 400 });
  // UK law: a buyer of digital content must agree that it is delivered at once and that they lose the 14-day right to cancel.
  if (body?.agree !== true) {
    return NextResponse.json({ error: "Tick the box to agree to the Purchase Terms first." }, { status: 400 });
  }

  const me = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, username: true, isNpc: true, user: { select: { email: true, banned: true, emailVerifiedAt: true } } }
  });
  if (!me || me.isNpc || me.user.banned) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  if (!me.user.emailVerifiedAt) {
    return NextResponse.json({ error: "Verify your e-mail address before buying gold." }, { status: 403 });
  }
  if (tooMany(`gold-checkout:${me.id}`, 5, 60_000)) {
    return NextResponse.json({ error: "Slow down. Try again in a minute." }, { status: 429 });
  }

  try {
    const session = await stripePost<{ id: string; url: string }>("checkout/sessions", {
      mode: "payment",
      locale: "en-GB",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": "gbp",
      "line_items[0][price_data][unit_amount]": pack.pence,
      "line_items[0][price_data][product_data][name]": `${pack.gold.toLocaleString("en-GB")} Rumrunners gold`,
      "line_items[0][price_data][product_data][description]": "Virtual currency for Rumrunners. Delivered to your account straight away.",
      customer_email: me.user.email,
      client_reference_id: me.id,
      "metadata[playerId]": me.id,
      "metadata[username]": me.username,
      "metadata[gold]": pack.gold,
      "payment_intent_data[metadata][playerId]": me.id,
      "payment_intent_data[metadata][gold]": pack.gold,
      success_url: `${APP_URL}/gold/purchase?paid=1`,
      cancel_url: `${APP_URL}/gold/purchase?cancelled=1`
    });

    await prisma.goldPurchase.create({
      data: { sessionId: session.id, playerId: me.id, username: me.username, gold: pack.gold, pence: pack.pence }
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Stripe checkout failed:", error);
    return NextResponse.json({ error: "The payment page could not be opened. Please try again." }, { status: 502 });
  }
}
