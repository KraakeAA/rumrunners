import { BAN_CATEGORIES, BAN_DAYS } from "@/lib/ban";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { rankForLevel } from "@/lib/ranks";
import { levelFromXp, xpForLevel, MAX_LEVEL } from "@/lib/game";
import { presenceState } from "@/lib/presence";
import { cleanCrewName } from "@/lib/crew";
import { getAdminCaps, givenInLastDay, logAdmin, LOG_GROUPS, saveAdminCaps } from "@/lib/adminlog";
import { levelsOf } from "@/lib/training";
import { CARS, carModel, makePlate, SHIP_CITIES } from "@/lib/era";
import { HEAD_ADMIN_USERNAME, isHeadAdmin, staffLevel } from "@/lib/staff";
import { MIN_OWNER_MAX_BET, OPENING_WINDOW_MS } from "@/lib/venues";
import { cleanEquipped, findByType, PROTECTION_CAP } from "@/lib/store";

class Refuse extends Error {}

const FIELDS = ["money", "bank", "gold", "bullets"] as const;
// Gold is still a normal 32-bit number; cash, bank and bullets can go far higher.
const MAX_GOLD = 2_000_000_000;
const MAX_VALUE = 1_000_000_000_000_000;

// Moderators (level 2) can look players up and use the safe tools; the rest is for admins (level 3).
async function requireStaff(min: number) {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, staffRole: true, player: { select: { id: true, username: true } } }
  });
  if (!user?.player || staffLevel(user) < min) return null;
  // headAdmin: only the head administrator can hand out or change gold.
  return { ...user.player, headAdmin: isHeadAdmin(user), level: staffLevel(user) };
}

const MOD_ACTIONS = ["ban", "unban", "revive", "release", "letter", "removeemail"];

async function profile(username: string, viewerHeadAdmin = false, viewerFull = false) {
  const p = await prisma.player.findFirst({
    where: { username: { equals: username, mode: "insensitive" } },
    select: {
      id: true,
      userId: true,
      username: true,
      rank: true,
      rankLevel: true,
      money: true,
      bank: true,
      gold: true,
      bullets: true,
      health: true,
      equipped: true,
      jailUntil: true,
      currentCity: true,
      experience: true,
      kills: true,
      energy: true,
      maxEnergy: true,
      strengthPts: true,
      staminaPts: true,
      agilityPts: true,
      createdAt: true,
      updatedAt: true,
      lastActive: true,
      diedAt: true,
      killedBy: true,
      jailReason: true,
      borderHeat: true,
      shieldUntil: true,
      isNpc: true,
      incognito: true,
      crewRole: true,
      theftWins: true,
      theftFails: true,
      bustWins: true,
      bustFails: true,
      ocsDone: true,
      ocsLed: true,
      ocEarned: true,
      boozeBought: true,
      boozeSold: true,
      garageSlots: true,
      profileViews: true,
      crew: { select: { name: true, leaderId: true } },
      user: { select: { email: true, createdAt: true, signupIp: true, bannedBy: true, emailVerifiedAt: true, isAdmin: true, staffRole: true, banned: true, banReason: true, banUntil: true, banCategory: true } },
      cars: { select: { id: true, model: true, plate: true, city: true, escrowId: true }, orderBy: { createdAt: "asc" } },
      ownedCasinos: { select: { id: true, city: true, game: true } },
      ownedBulletFactories: { select: { id: true, city: true } }
    }
  });
  if (!p) return null;

  // What he is carrying: the gun, and the protection with the condition it is in right now.
  const worn = cleanEquipped(p.equipped);
  const gun = worn.primary ? findByType(worn.primary) : undefined;
  const armourItem = worn.protection ? findByType(worn.protection) : undefined;
  const armourRow = worn.protection
    ? await prisma.inventoryItem.findUnique({ where: { playerId_itemType: { playerId: p.id, itemType: worn.protection } } })
    : null;

  const [bountyAgg, huntsOnHim] = await Promise.all([
    prisma.bounty.aggregate({ where: { targetId: p.id, status: "active" }, _sum: { amount: true }, _count: true }),
    prisma.hunt.count({ where: { targetId: p.id, status: { in: ["searching", "found"] } } })
  ]);
  const sameIpRows =
    viewerFull && p.user.signupIp
      ? await prisma.user.findMany({
          where: { signupIp: p.user.signupIp, NOT: { id: p.userId } },
          select: { player: { select: { username: true } } },
          take: 12
        })
      : [];
  const xpFloor = xpForLevel(p.rankLevel);
  const xpNext = p.rankLevel < MAX_LEVEL ? xpForLevel(p.rankLevel + 1) : null;
  const training = levelsOf(p);
  const nowMs = Date.now();

  return {
    id: p.id,
    username: p.username,
    xp: p.experience,
    xpFloor,
    xpNext,
    xpPct: xpNext === null ? 100 : Math.max(0, Math.min(100, Math.round(((p.experience - xpFloor) / Math.max(1, xpNext - xpFloor)) * 100))),
    kills: p.kills,
    energy: p.energy,
    maxEnergy: p.maxEnergy,
    training: { strength: training.strength, stamina: training.stamina, agility: training.agility },
    presence: presenceState(p.updatedAt, p.lastActive, nowMs),
    lastActive: p.lastActive ? p.lastActive.toISOString() : "",
    joined: p.createdAt.toISOString(),
    accountCreated: p.user.createdAt.toISOString(),
    signupIp: viewerFull ? (p.user.signupIp ?? "") : "",
    sameIp: sameIpRows.map((u) => u.player?.username ?? "").filter(Boolean),
    bannedBy: p.user.bannedBy ?? "",
    dead: p.health <= 0,
    diedAt: p.diedAt ? p.diedAt.toISOString() : "",
    killedBy: p.killedBy ?? "",
    jailUntil: p.jailUntil && p.jailUntil.getTime() > nowMs ? p.jailUntil.toISOString() : "",
    jailReason: p.jailReason ?? "",
    borderHeat: p.borderHeat,
    shieldUntil: p.shieldUntil && p.shieldUntil.getTime() > nowMs ? p.shieldUntil.toISOString() : "",
    isNpc: p.isNpc,
    incognito: p.incognito,
    crewRole: p.crewRole,
    crewLeader: p.crew ? p.crew.leaderId === p.id : false,
    record: {
      theftWins: p.theftWins,
      theftFails: p.theftFails,
      bustWins: p.bustWins,
      bustFails: p.bustFails,
      ocsDone: p.ocsDone,
      ocsLed: p.ocsLed,
      ocEarned: p.ocEarned,
      boozeBought: p.boozeBought,
      boozeSold: p.boozeSold,
      garageSlots: p.garageSlots,
      profileViews: p.profileViews
    },
    bountyTotal: bountyAgg._sum.amount ?? 0,
    bountyCount: bountyAgg._count,
    huntsOnHim,
    email: p.user.email,
    emailVerified: Boolean(p.user.emailVerifiedAt),
    isAdmin: p.user.isAdmin,
    viewerHeadAdmin,
    staffRole: p.user.staffRole ?? "",
    banned: p.user.banned,
    banReason: p.user.banReason ?? "",
    banCategory: p.user.banCategory ?? "",
    banUntil: p.user.banUntil ? p.user.banUntil.toISOString() : "",
    rank: p.rank,
    rankLevel: p.rankLevel,
    money: p.money,
    bank: p.bank,
    gold: p.gold,
    bullets: p.bullets,
    health: p.health,
    gun: gun ? `${gun.name} (firepower ${gun.value})` : "None",
    protection: armourItem
      ? `${armourItem.name} (level ${Math.min(PROTECTION_CAP, armourItem.value)}, condition ${armourRow ? armourRow.condition : 0}%)`
      : "None",
    jailed: p.jailUntil ? p.jailUntil.getTime() > Date.now() : false,
    city: p.currentCity,
    crew: p.crew?.name ?? "",
    cars: p.cars.map((c) => ({
      id: c.id,
      name: carModel(c.model)?.name ?? c.model,
      plate: c.plate,
      city: c.city,
      held: Boolean(c.escrowId)
    })),
    casinos: p.ownedCasinos,
    factories: p.ownedBulletFactories
  };
}

export async function GET(req: Request) {
  try {
    const admin = await requireStaff(2);
    if (!admin) return NextResponse.json({ error: "Staff only." }, { status: 403 });

    const url = new URL(req.url);
    const username = url.searchParams.get("username");
    const list = url.searchParams.get("list");

    // The staff activity log: the head administrator only.
    if (url.searchParams.get("log") !== null) {
      if (!admin.headAdmin) return NextResponse.json({ error: "Only the head administrator can see this." }, { status: 403 });
      const group = url.searchParams.get("group") ?? "";
      const q = (url.searchParams.get("q") ?? "").trim();
      const entries = await prisma.adminLog.findMany({
        where: {
          ...(LOG_GROUPS[group] ? { action: { in: LOG_GROUPS[group] } } : {}),
          ...(q
            ? { OR: [{ adminName: { contains: q, mode: "insensitive" as const } }, { targetName: { contains: q, mode: "insensitive" as const } }] }
            : {})
        },
        orderBy: { createdAt: "desc" },
        take: 150
      });
      return NextResponse.json({
        entries: entries.map((e) => ({
          id: e.id,
          admin: e.adminName,
          action: e.action,
          target: e.targetName,
          detail: e.detail,
          at: e.createdAt.toISOString()
        }))
      });
    }

    // Every crew, for the Crews tools: admins only.
    if (url.searchParams.get("crews") !== null) {
      if (admin.level < 3) return NextResponse.json({ error: "Admins only." }, { status: 403 });
      const crews = await prisma.crew.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, bank: true, createdAt: true, leader: { select: { username: true } }, _count: { select: { members: true } } }
      });
      return NextResponse.json({
        crews: crews.map((c) => ({ id: c.id, name: c.name, leader: c.leader.username, members: c._count.members, bank: c.bank }))
      });
    }

    // The daily limits for admins below the head administrator.
    if (url.searchParams.get("caps") !== null) {
      if (admin.level < 3) return NextResponse.json({ error: "Admins only." }, { status: 403 });
      return NextResponse.json({ caps: await getAdminCaps(), canEdit: admin.headAdmin });
    }

    // Accounts that signed up from the same address: admins only.
    if (url.searchParams.get("dupes") !== null) {
      if (admin.level < 3) return NextResponse.json({ error: "Admins only." }, { status: 403 });
      const users = await prisma.user.findMany({
        where: { signupIp: { not: null }, player: { isNot: null } },
        select: { signupIp: true, banned: true, player: { select: { username: true, isNpc: true } } },
        orderBy: { createdAt: "desc" },
        take: 20000
      });
      const byIp = new Map<string, { username: string; banned: boolean }[]>();
      for (const u of users) {
        if (!u.signupIp || !u.player || u.player.isNpc) continue;
        const list = byIp.get(u.signupIp) ?? [];
        list.push({ username: u.player.username, banned: u.banned });
        byIp.set(u.signupIp, list);
      }
      const groups = [...byIp.entries()]
        .filter(([, list]) => list.length > 1)
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 40)
        .map(([ip, list]) => ({ ip, players: list.slice(0, 12) }));
      return NextResponse.json({ groups });
    }

    // Trades and gold sales between players, with the ones worth a look marked: head administrator only.
    if (url.searchParams.get("transfers") !== null) {
      if (!admin.headAdmin) return NextResponse.json({ error: "Only the head administrator can see this." }, { status: 403 });
      const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      const [escrows, sales] = await Promise.all([
        prisma.escrow.findMany({
          where: { status: "completed", completedAt: { gte: since } },
          orderBy: { completedAt: "desc" },
          take: 100,
          include: { items: true }
        }),
        prisma.goldSale.findMany({ where: { createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 100 })
      ]);
      const ids = new Set<string>();
      for (const e of escrows) {
        ids.add(e.aId);
        ids.add(e.bId);
      }
      for (const g of sales) {
        ids.add(g.sellerId);
        ids.add(g.buyerId);
      }
      const people = await prisma.player.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, username: true, user: { select: { signupIp: true } } }
      });
      const info = new Map(people.map((x) => [x.id, { name: x.username, ip: x.user.signupIp ?? "" }]));
      const sameIp = (a: string, b: string) => {
        const x = info.get(a)?.ip;
        return Boolean(x) && x === info.get(b)?.ip;
      };
      const gives = (items: { ownerId: string; kind: string; amount: number; carName: string }[], ownerId: string) => {
        const mine = items.filter((i) => i.ownerId === ownerId);
        const parts: string[] = [];
        const cash = mine.filter((i) => i.kind === "cash").reduce((t, i) => t + i.amount, 0);
        const gold = mine.filter((i) => i.kind === "gold").reduce((t, i) => t + i.amount, 0);
        if (cash > 0) parts.push(`£${cash.toLocaleString("en-GB")}`);
        if (gold > 0) parts.push(`${gold.toLocaleString("en-GB")} gold`);
        for (const i of mine) if (i.kind !== "cash" && i.kind !== "gold") parts.push(i.carName || i.kind);
        return parts.length > 0 ? parts.join(", ") : "nothing";
      };
      return NextResponse.json({
        trades: escrows.map((e) => {
          const aGives = gives(e.items, e.aId);
          const bGives = gives(e.items, e.bId);
          return {
            id: e.id,
            at: (e.completedAt ?? e.createdAt).toISOString(),
            a: e.aName,
            b: e.bName,
            aGives,
            bGives,
            oneSided: aGives === "nothing" || bGives === "nothing",
            sameIp: sameIp(e.aId, e.bId)
          };
        }),
        gold: sales.map((g) => ({
          id: g.id,
          at: g.createdAt.toISOString(),
          seller: info.get(g.sellerId)?.name ?? "Unknown",
          buyer: info.get(g.buyerId)?.name ?? "Unknown",
          quantity: g.quantity,
          price: g.price,
          total: g.quantity * g.price,
          sameIp: sameIp(g.sellerId, g.buyerId)
        }))
      });
    }

    // Quick lists of players, to open with a tap.
    if (list !== null) {
      const pick = { username: true, rank: true, rankLevel: true, money: true, bank: true, lastActive: true, updatedAt: true, createdAt: true, currentCity: true };
      const real = { isNpc: false };
      let rows;
      if (list === "online") {
        rows = await prisma.player.findMany({ where: { ...real, updatedAt: { gte: new Date(Date.now() - 5 * 60 * 1000) } }, orderBy: { updatedAt: "desc" }, take: 30, select: pick });
      } else if (list === "new") {
        rows = await prisma.player.findMany({ where: real, orderBy: { createdAt: "desc" }, take: 30, select: pick });
      } else if (list === "rich") {
        rows = await prisma.player.findMany({ where: real, orderBy: { money: "desc" }, take: 30, select: pick });
      } else if (list === "banned") {
        rows = await prisma.player.findMany({ where: { user: { banned: true } }, orderBy: { updatedAt: "desc" }, take: 30, select: pick });
      } else if (list === "staff") {
        rows = await prisma.player.findMany({ where: { user: { OR: [{ isAdmin: true }, { staffRole: { not: null } }] } }, orderBy: { username: "asc" }, take: 30, select: pick });
      } else if (list === "dead") {
        rows = await prisma.player.findMany({ where: { ...real, health: { lte: 0 } }, orderBy: { diedAt: "desc" }, take: 30, select: pick });
      } else if (list === "jail") {
        rows = await prisma.player.findMany({ where: { ...real, jailUntil: { gt: new Date() } }, orderBy: { jailUntil: "desc" }, take: 30, select: pick });
      } else {
        return NextResponse.json({ error: "Unknown list." }, { status: 400 });
      }
      return NextResponse.json({
        players: rows.map((r) => ({
          username: r.username,
          rank: r.rank,
          rankLevel: r.rankLevel,
          money: r.money,
          bank: r.bank,
          city: r.currentCity,
          seen: r.updatedAt.toISOString(),
          joined: r.createdAt.toISOString()
        }))
      });
    }

    if (username !== null) {
      const found = await profile(username.trim(), admin.headAdmin, admin.level >= 3);
      if (!found) return NextResponse.json({ error: "No player with that name." }, { status: 404 });
      return NextResponse.json({ player: found });
    }

    // Everything that can be handed out: admins only.
    if (!(await requireStaff(3))) return NextResponse.json({ cars: [], cities: [], casinos: [], factories: [], headAdmin: false });
    const [casinos, factories] = await Promise.all([
      prisma.casino.findMany({
        orderBy: [{ city: "asc" }, { game: "asc" }],
        select: { id: true, city: true, game: true, owner: { select: { username: true } } }
      }),
      prisma.bulletFactory.findMany({
        orderBy: { city: "asc" },
        select: { id: true, city: true, owner: { select: { username: true } } }
      })
    ]);
    return NextResponse.json({
      headAdmin: admin.headAdmin,
      cars: CARS.map((c) => ({ key: c.key, name: c.name })),
      cities: SHIP_CITIES,
      casinos: casinos.map((c) => ({ id: c.id, label: `${c.game} in ${c.city}`, owner: c.owner?.username ?? "" })),
      factories: factories.map((f) => ({ id: f.id, label: `Bullet factory in ${f.city}`, owner: f.owner?.username ?? "" }))
    });
  } catch (error) {
    console.error("Admin load failed:", error);
    return NextResponse.json({ error: "That could not be loaded." }, { status: 500 });
  }
}
