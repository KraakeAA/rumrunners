import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { bondOf } from "@/lib/bonds";
import { APP_URL, stripePost, stripeReady } from "@/lib/stripe";
import { tooMany } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// Starts a bond purchase: makes a Stripe Checkout page for the chosen bond and sends back its address.
// The bond is NOT given here. It is given by /api/stripe/webhook once Stripe says the payment went through.
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  // Inside the App Store or Google Play app, digital goods must be bought with the store's own in-app purchase,
  // so card checkout is refused there whatever the screen says.
  if (/RumrunnersApp/.test(req.headers.get("user-agent") ?? "")) {
    return NextResponse.json({ error: "Bonds are bought through the app store in the app." }, { status: 403 });
  }

  if (!stripeReady()) {
    return NextResponse.json({ error: "Buying bonds with real money is not open yet." }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const bond = bondOf(Math.floor(Number(body?.tier)));
  if (!bond) return NextResponse.json({ error: "Choose a bond first." }, { status: 400 });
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
    return NextResponse.json({ error: "Verify your e-mail address before buying a bond." }, { status: 403 });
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
      "line_items[0][price_data][unit_amount]": bond.pence,
      "line_items[0][price_data][product_data][name]": `Rumrunners bond (${bond.gold.toLocaleString("en-GB")} gold)`,
      "line_items[0][price_data][product_data][description]": "A bond for Rumrunners. It is added to your account straight away. Use it once to turn it into gold for the current round.",
      customer_email: me.user.email,
      client_reference_id: me.id,
      "metadata[playerId]": me.id,
      "metadata[username]": me.username,
      "metadata[bondTier]": bond.tier,
      "payment_intent_data[metadata][playerId]": me.id,
      "payment_intent_data[metadata][bondTier]": bond.tier,
      success_url: `${APP_URL}/gold/purchase?paid=1`,
      cancel_url: `${APP_URL}/gold/purchase?cancelled=1`
    });

    await prisma.goldPurchase.create({
      data: { sessionId: session.id, playerId: me.id, username: me.username, gold: bond.gold, pence: bond.pence, kind: "bond", tier: bond.tier }
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Stripe bond checkout failed:", error);
    return NextResponse.json({ error: "The payment page could not be opened. Please try again." }, { status: 502 });
  }
}
