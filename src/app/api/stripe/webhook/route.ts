import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripeSignatureOk } from "@/lib/stripe";
import { PASS_PRICES } from "@/lib/racketpass";
import { grantGold } from "@/lib/racketpass-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type CheckoutSession = { id: string; payment_status?: string; amount_total?: number; currency?: string };

// Stripe calls this when a Checkout payment is finished. Only a correctly signed call is believed.
// The gold is added once: the purchase row goes from "pending" to "paid" in the same step, so a repeated call does nothing.
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  const raw = await req.text();
  if (!stripeSignatureOk(raw, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  }

  let event: { type?: string; data?: { object?: CheckoutSession } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad body." }, { status: 400 });
  }

  const paidTypes = ["checkout.session.completed", "checkout.session.async_payment_succeeded"];
  const s = event.data?.object;
  if (!event.type || !paidTypes.includes(event.type) || !s?.id || s.payment_status !== "paid") {
    // Anything else (an unpaid session, another kind of event) is simply acknowledged.
    return NextResponse.json({ received: true });
  }

  try {
    await prisma.$transaction(async (tx) => {
      const buy = await tx.goldPurchase.findUnique({ where: { sessionId: s.id } });
      if (!buy) throw new Error("UNKNOWN_SESSION");
      // The amount Stripe took must match the pack, so a changed price can never buy more gold.
      if (s.amount_total !== buy.pence || (s.currency ?? "").toLowerCase() !== "gbp") throw new Error("AMOUNT_MISMATCH");

      const done = await tx.goldPurchase.updateMany({
        where: { id: buy.id, status: "pending" },
        data: { status: "paid", paidAt: new Date() }
      });
      if (done.count !== 1) return; // already paid out

      // A Racket Pass bought with a card: the Gold track for the season it was bought in.
      if (buy.kind === "pass" || buy.kind === "passplus") {
        const plan = PASS_PRICES[buy.kind];
        const who = await tx.player.findUnique({ where: { id: buy.playerId }, select: { rankLevel: true } });
        await grantGold(tx, buy.playerId, buy.season, plan.skip, who?.rankLevel ?? 1);
        await tx.message.create({
          data: {
            toId: buy.playerId,
            fromName: "Rumrunners",
            subject: `Your ${plan.label} is ready`,
            body: `Thank you for your purchase. The Gold track of the Racket Pass is unlocked for this season${plan.skip ? `, and you have jumped ${plan.skip} tiers` : ""}. Open the Racket Pass to claim your rewards.`
          }
        });
        return;
      }

      // A bond: kept on the e-mail account until the player uses it. No gold is given yet.
      if (buy.kind === "bond") {
        const who = await tx.player.findUnique({ where: { id: buy.playerId }, select: { userId: true } });
        if (!who) throw new Error("UNKNOWN_SESSION");
        await tx.bond.create({ data: { userId: who.userId, tier: buy.tier, gold: buy.gold, pence: buy.pence, purchaseId: buy.id } });
        await tx.message.create({
          data: {
            toId: buy.playerId,
            fromName: "Rumrunners",
            subject: "Your bond has arrived",
            body: `Thank you for your purchase. A bond worth ${buy.gold.toLocaleString("en-GB")} gold is in your account. Open the Bonds page to use it. Unused bonds never expire.`
          }
        });
        return;
      }

      await tx.player.update({ where: { id: buy.playerId }, data: { gold: { increment: buy.gold } } });
      await tx.message.create({
        data: {
          toId: buy.playerId,
          fromName: "Rumrunners",
          subject: "Your gold has arrived",
          body: `Thank you for your purchase. ${buy.gold.toLocaleString("en-GB")} gold has been added to your account.`
        }
      });
    });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    console.error("Stripe webhook could not pay out:", m || error, s.id);
    // A session we never made or a wrong amount will never work, so don't make Stripe keep retrying it.
    if (m === "UNKNOWN_SESSION" || m === "AMOUNT_MISMATCH") return NextResponse.json({ received: true, note: m });
    return NextResponse.json({ error: "Try again." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
