import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { lockPlayer } from "@/lib/lock";
import { cityTitle, NATION_TITLE, processTitles, syncRank } from "@/lib/titles";

const nameOf = (t: { kind: string; city: string }) => (t.kind === "nation" ? NATION_TITLE : cityTitle(t.city));

async function status(playerId: string) {
  const [offer, held, seats] = await Promise.all([
    prisma.title.findFirst({ where: { offeredToId: playerId, offerEndsAt: { gt: new Date() } } }),
    prisma.title.findFirst({ where: { holderId: playerId } }),
    prisma.title.findMany({ where: { kind: "city" } })
  ]);
  // The cities a City Don offer can be taken in: free seats, and not held for someone else.
  const choices = seats.filter((t) => !t.holderId && (!t.offeredToId || t.offeredToId === playerId)).map((t) => t.city).sort();
  return {
    offer: offer
      ? {
          title: offer.kind === "nation" ? NATION_TITLE : "City Don",
          kind: offer.kind,
          endsAt: offer.offerEndsAt?.toISOString() ?? null,
          choices: offer.kind === "city" ? choices : [],
          city: offer.kind === "city" ? offer.city : ""
        }
      : null,
    held: held ? { title: nameOf(held), since: held.heldSince?.toISOString() ?? null, earned: held.earned } : null
  };
}

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });
    await prisma.$transaction((tx) => processTitles(tx));
    return NextResponse.json(await status(me.id));
  } catch (error) {
    console.error("Titles failed:", error);
    return NextResponse.json({ error: "Could not load the Office." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    if (action !== "accept" && action !== "decline") return NextResponse.json({ error: "Unknown action." }, { status: 400 });

    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId }, select: { id: true, health: true } });
      if (!me || me.health <= 0) throw new Error("NO");
      const offer = await tx.title.findFirst({ where: { offeredToId: me.id, offerEndsAt: { gt: new Date() } } });
      if (!offer) throw new Error("NOOFFER");
      if (action === "decline") {
        await tx.titleDecline.upsert({ where: { playerId: me.id }, update: {}, create: { playerId: me.id } });
        await tx.title.update({ where: { id: offer.id }, data: { offeredToId: null, offerEndsAt: null } });
        await processTitles(tx);
        return "You turned it down. You will not be offered a title again.";
      }
      // A City Don picks the city. It must be free and not held for someone else.
      let seat = offer;
      if (offer.kind === "city") {
        const want = String(body.city ?? offer.city);
        if (want !== offer.city) {
          const other = await tx.title.findUnique({ where: { kind_city: { kind: "city", city: want } } });
          if (!other || other.holderId || (other.offeredToId && other.offeredToId !== me.id)) throw new Error("TAKEN");
          await tx.title.update({ where: { id: offer.id }, data: { offeredToId: null, offerEndsAt: null } });
          seat = other;
        }
      }
      await tx.title.update({
        where: { id: seat.id },
        data: { holderId: me.id, heldSince: new Date(), offeredToId: null, offerEndsAt: null, earned: 0 }
      });
      // Taking the Boss seat gives up the Guv'nor seat, which then goes to the next player in line.
      if (offer.kind === "nation") {
        await tx.title.updateMany({ where: { kind: "city", holderId: me.id }, data: { holderId: null, heldSince: null } });
        await processTitles(tx);
      }
      await syncRank(tx, me.id);
      await tx.message.create({
        data: {
          toId: me.id,
          fromName: "The Underworld",
          subject: "You were promoted",
          body: `You were promoted to ${seat.kind === "nation" ? "Nation Don" : "City Don"}. ${seat.kind === "nation" ? "All of Britain answers to you now" : `${seat.city} answers to you now`}, and you earn a cut of the crimes, transfers and organised crimes of those under you.`
        }
      });
      return `You are now ${nameOf(seat)}.`;
    });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    return NextResponse.json({ ok: true, message, ...(me ? await status(me.id) : {}) });
  } catch (error) {
    if (error instanceof Error && error.message === "TAKEN") return NextResponse.json({ error: "That city is no longer free. Pick another." }, { status: 400 });
    if (error instanceof Error && error.message === "NOOFFER") return NextResponse.json({ error: "There is no offer for you." }, { status: 400 });
    console.error("Title action failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
