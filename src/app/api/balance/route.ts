import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { STORY_NAMES } from "@/lib/storynames";
import { getSessionUserId } from "@/lib/session";
import { staffLevel } from "@/lib/staff";
import { settleHunts } from "@/lib/whack";
import { carModel } from "@/lib/era";
import { describeItem } from "@/lib/tradeitems";
import { activeSpike } from "@/lib/booze";
import { giftLabel } from "@/lib/forumgift";

// A Game Room game that has just gone live (Russian roulette or Heist Vault), so every player's screen can announce it.
// Looked up at most once every few seconds for everybody together, because this route is asked so often.
type GameNew = { id: string; kind: "roulette" | "heist"; title: string; prize: string; host: string; players: number; startedAt: number };
const gameCache = globalThis as unknown as { __rrGameNew?: { at: number; value: GameNew | null } };
async function liveGame(): Promise<GameNew | null> {
  const hit = gameCache.__rrGameNew;
  if (hit && Date.now() - hit.at < 5000) return hit.value;
  let value: GameNew | null = null;
  try {
    const since = new Date(Date.now() - 5 * 60 * 1000);
    const [rr, hv] = await Promise.all([
      prisma.russianRouletteGame.findFirst({ where: { status: "live", startedAt: { gte: since } }, orderBy: { startedAt: "desc" }, include: { seats: { select: { id: true } } } }),
      prisma.heistGame.findFirst({ where: { status: "live", startedAt: { gte: since } }, orderBy: { startedAt: "desc" }, include: { seats: { select: { id: true } } } })
    ]);
    const found: ({ at: number; v: GameNew } | null)[] = [
      rr && rr.startedAt ? { at: rr.startedAt.getTime(), v: { id: rr.id, kind: "roulette" as const, title: rr.title, prize: giftLabel(rr.prizeKind, rr.prizeKey, rr.prizeAmount), host: rr.hostName, players: rr.seats.length, startedAt: rr.startedAt.getTime() } } : null,
      hv && hv.startedAt ? { at: hv.startedAt.getTime(), v: { id: hv.id, kind: "heist" as const, title: hv.title, prize: giftLabel(hv.prizeKind, hv.prizeKey, hv.prizeAmount), host: hv.hostName, players: hv.seats.length, startedAt: hv.startedAt.getTime() } } : null
    ];
    const pick = found.filter((x): x is { at: number; v: GameNew } => x !== null).sort((a, b) => b.at - a.at)[0];
    value = pick ? pick.v : null;
  } catch {
    value = null;
  }
  gameCache.__rrGameNew = { at: Date.now(), value };
  return value;
}

// A tiny read so the top bar can keep cash, bank, gold and bullets current
// when other people's actions change them (a gambler at your casino, a sale).
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const me = await prisma.player.findUnique({
    where: { userId },
    select: { id: true, currentCity: true, money: true, bank: true, gold: true, bullets: true, health: true, rank: true, rankLevel: true, experience: true, auctionBanner: true, user: { select: { isAdmin: true, staffRole: true } } }
  });
  if (!me) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  // A detective's report has to land the moment he finds his man: the shooting window can be five minutes.
  await settleHunts(me.id).catch(() => {});

  // Mail rides along so the inbox badge and an open mailbox update at once.
  const [unreadMail, latest, inmates, auctionLots, auctionLive] = await Promise.all([
    prisma.message.count({ where: { toId: me.id, receiverHidden: false, readAt: null, createdAt: { lte: new Date() } } }),
    prisma.message.findFirst({
      where: { toId: me.id, receiverHidden: false, createdAt: { lte: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true }
    }),
    // Everyone currently locked up, so the jail icon can light up. The release times go too, so the screen can
    // count them down itself and the glow goes out the second the last sentence ends.
    prisma.player.findMany({ where: { jailUntil: { gt: new Date() }, username: { notIn: STORY_NAMES } }, select: { jailUntil: true }, take: 200 }),
    // The Auction House icon lights up while anything is on the block or waiting for its turn.
    prisma.auctionLot.count({ where: { status: { in: ["queued", "live"] } } }),
    prisma.auctionLot.count({ where: { status: "live", endsAt: { gt: new Date() } } })
  ]);

  // The newest lot somebody else has put up, so a banner can tell this player something new is in the Auction House.
  const fresh = me.auctionBanner === false ? null : await prisma.auctionLot.findFirst({
    where: { status: { in: ["queued", "live"] }, sellerId: { not: me.id } },
    orderBy: { createdAt: "desc" }
  });
  let auctionNew: { id: string; kind: string; name: string; key: string; price: number; currency: string; seller: string; startsAt: number | null; endsAt: number | null; now: number } | null = null;
  if (fresh) {
    let name = "Witness statement"; // the only found item so far
    let key = ""; // the picture: the car's key (found items have no picture yet)
    if (fresh.kind === "car") {
      const car = fresh.carId ? await prisma.car.findUnique({ where: { id: fresh.carId }, select: { model: true } }) : null;
      const model = car ? carModel(car.model) : undefined;
      name = model?.name ?? "A car";
      key = model?.key ?? "";
    } else if (fresh.itemId) {
      // A found item or a property: the name comes from the thing itself, the key says which picture to show.
      const info = await describeItem(prisma, fresh.itemType ?? "", fresh.itemId);
      if (info) {
        name = info.kind === "casino" || info.kind === "factory" ? `${info.name}, ${info.line}` : info.name;
        key = info.kind === "casino" || info.kind === "factory" ? info.kind : "";
      }
    }
    auctionNew = {
      id: fresh.id,
      kind: fresh.kind,
      name,
      key,
      price: fresh.startPrice,
      currency: fresh.currency,
      seller: fresh.sellerName,
      startsAt: fresh.status === "live" && fresh.startsAt ? fresh.startsAt.getTime() : null,
      endsAt: fresh.status === "live" && fresh.endsAt ? fresh.endsAt.getTime() : null,
      now: Date.now()
    };
  }

  const nowMs = Date.now();
  const jailLeft = inmates.map((p) => Math.max(0, (p.jailUntil?.getTime() ?? 0) - nowMs));
  const jailCount = jailLeft.length;

  // Is a booze spiking in the city this player is standing in? (Only that city is ever revealed.)
  const spikeNow = activeSpike(nowMs);
  const bootSpike = !!spikeNow && spikeNow.city === me.currentCity;

  const gameNew = await liveGame();
  const { id: _id, user, auctionBanner: _banner, currentCity: _city, ...cash } = me;
  return NextResponse.json({ ...cash, staff: staffLevel(user), unreadMail, jailCount, jailLeft, latestMailId: latest?.id ?? "", bootSpike, auctionLots, auctionLive: auctionLive > 0, auctionNew, gameNew }, { headers: { "Cache-Control": "no-store" } });
}
