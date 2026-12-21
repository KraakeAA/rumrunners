import { isHiddenStaff } from "@/lib/staff";
import { sharesConnection, SAME_CONNECTION_MESSAGE } from "@/lib/sameconn";
import { isStoryName } from "@/lib/storynames";
import { lockPlayerId } from "@/lib/lock";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { BOUNTY_MIN, REASON_MAX, bountyFee, anonymousFee } from "@/lib/bounty";

class Refuse extends Error {}

async function view(meId: string) {
  const me = await prisma.player.findUnique({ where: { id: meId }, select: { money: true } });
  const rows = await prisma.bounty.findMany({
    where: { status: "active" },
    orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
    take: 500
  });

  // One entry per man. Every bounty on him is chained under his name, biggest first,
  // and the men with the most on their heads go to the top of the board.
  const byTarget = new Map<string, { targetId: string; targetName: string; total: number; first: number; bounties: ReturnType<typeof shape>[] }>();
  for (const b of rows) {
    let g = byTarget.get(b.targetId);
    if (!g) {
      g = { targetId: b.targetId, targetName: b.targetName, total: 0, first: b.createdAt.getTime(), bounties: [] };
      byTarget.set(b.targetId, g);
    }
    g.total += b.amount;
    g.first = Math.min(g.first, b.createdAt.getTime());
    g.bounties.push(shape(b));
  }
  // Highest total first. If two men are level, the one who has been on the list longest goes first.
  const targets = [...byTarget.values()]
    .sort((a, b) => b.total - a.total || a.first - b.first)
    .map((g) => ({ targetId: g.targetId, targetName: g.targetName, total: g.total, bounties: g.bounties }));

  return {
    money: me?.money ?? 0,
    meId,
    minimum: BOUNTY_MIN,
    reasonMax: REASON_MAX,
    targets
  };
}

function shape(b: {
  id: string;
  targetId: string;
  targetName: string;
  amount: number;
  anonymous: boolean;
  placerName: string;
  createdAt: Date;
  reason: string | null;
}) {
  return {
    id: b.id,
    targetId: b.targetId,
    targetName: b.targetName,
    amount: b.amount,
    paidBy: b.anonymous ? "Anonymous" : b.placerName,
    createdAt: b.createdAt.toISOString(),
    reason: b.reason ?? ""
  };
}

export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const me = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    // Used by the Add target form to price an anonymous bounty. Rank is already public on profiles.
    const lookup = new URL(req.url).searchParams.get("target");
    if (lookup !== null) {
      const found = await prisma.player.findFirst({
        where: { username: { equals: lookup.trim(), mode: "insensitive" }, health: { gt: 0 } },
        select: { rankLevel: true, user: { select: { isAdmin: true, staffRole: true } } }
      });
      if (!found || isHiddenStaff(found.user)) return NextResponse.json({ rankLevel: null });
      return NextResponse.json({ rankLevel: found.rankLevel });
    }
    return NextResponse.json(await view(me.id));
  } catch (error) {
    console.error("Hitlist load failed:", error);
    return NextResponse.json({ error: "The Hitlist could not be loaded." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    const first = await prisma.player.findUnique({ where: { userId }, select: { id: true } });
    if (!first) return NextResponse.json({ error: "Player not found." }, { status: 404 });

    let message = "";

    await prisma.$transaction(async (tx) => {
      await lockPlayerId(tx, first.id);
      const me = await tx.player.findUnique({ where: { id: first.id } });
      if (!me) throw new Refuse("Player not found.");
      if (me.health <= 0) throw new Refuse("You are dead.");

      if (action === "add") {
        const name = String(body.target ?? "").trim();
        const amount = Number(body.amount);
        const reason = String(body.reason ?? "").trim().slice(0, REASON_MAX);
        const anonymous = body.anonymous === true;

        if (!name) throw new Refuse("Enter the name of your target.");
        if (!Number.isSafeInteger(amount) || amount < BOUNTY_MIN) {
          throw new Refuse(`The smallest bounty is £${BOUNTY_MIN}.`);
        }

        const target = await tx.player.findFirst({
          where: { username: { equals: name, mode: "insensitive" } }
        });
        if (!target) throw new Refuse("There is nobody by that name.");
        const targetUser = await tx.user.findUnique({ where: { id: target.userId }, select: { isAdmin: true, staffRole: true } });
        if (isHiddenStaff(targetUser)) throw new Refuse("There is nobody by that name.");
        if (isStoryName(target.username)) throw new Refuse("Nobody will take a contract on that name.");
        if (target.id === me.id) throw new Refuse("You can't put a price on your own head.");
        if (await sharesConnection(userId, target.userId)) throw new Refuse(SAME_CONNECTION_MESSAGE);
        if (target.health <= 0) throw new Refuse("That man is already dead.");

        const fee = bountyFee(amount);
        // Staying anonymous costs £15,000 for every rank level the target has.
        const anonFee = anonymous ? anonymousFee(target.rankLevel) : 0;
        const total = amount + fee + anonFee;
        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: total } },
          data: { money: { decrement: total } }
        });
        if (paid.count !== 1) {
          throw new Refuse(
            anonFee > 0
              ? `You need £${total.toLocaleString("en-GB")}: the bounty, the £${fee.toLocaleString("en-GB")} fee and £${anonFee.toLocaleString("en-GB")} to stay anonymous.`
              : `You need £${total.toLocaleString("en-GB")} including the £${fee.toLocaleString("en-GB")} fee.`
          );
        }

        await tx.bounty.create({
          data: {
            targetId: target.id,
            targetName: target.username,
            placerId: me.id,
            placerName: me.username,
            amount,
            reason,
            anonymous
          }
        });
        // The target is told they are on the list, and nothing more.
        await tx.message.create({
          data: {
            toId: target.id,
            fromName: "The Hitlist",
            subject: "You have been added to the Hitlist",
            body: "You have been added to the Hitlist."
          }
        });
        message = `A £${amount.toLocaleString("en-GB")} bounty is now on ${target.username}. The fee was £${fee.toLocaleString("en-GB")}${anonFee > 0 ? ` and £${anonFee.toLocaleString("en-GB")} to stay anonymous` : ""}.`;
        return;
      }

      if (action === "buyoff") {
        const bounty = await tx.bounty.findUnique({ where: { id: String(body.id ?? "") } });
        if (!bounty || bounty.status !== "active") throw new Refuse("That bounty is already gone.");
        // Anyone can pay a bounty off. The bounty is claimed first so two people can't both pay for it.
        const claimed = await tx.bounty.updateMany({
          where: { id: bounty.id, status: "active" },
          data: { status: "bought_off", resolvedAt: new Date() }
        });
        if (claimed.count !== 1) throw new Refuse("That bounty is already gone.");

        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: bounty.amount } },
          data: { money: { decrement: bounty.amount } }
        });
        if (paid.count !== 1) throw new Refuse("You can't afford to buy that off.");

        message =
          bounty.targetId === me.id
            ? `You paid £${bounty.amount.toLocaleString("en-GB")} and the bounty is gone.`
            : `You paid £${bounty.amount.toLocaleString("en-GB")} and the bounty on ${bounty.targetName} is gone.`;
        return;
      }

      throw new Refuse("Unknown action.");
    });

    const data = await view(first.id);
    return NextResponse.json({ ok: true, message, ...data });
  } catch (error) {
    if (error instanceof Refuse) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Hitlist failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
