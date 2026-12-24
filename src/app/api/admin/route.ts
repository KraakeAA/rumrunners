import { FREE_RESET } from "@/lib/freechips";
import { BAN_CATEGORIES, BAN_DAYS } from "@/lib/ban";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { rankForLevel } from "@/lib/ranks";
import { levelFromXp, xpForLevel, MAX_LEVEL } from "@/lib/game";
import { presenceState } from "@/lib/presence";
import { cleanCrewName } from "@/lib/crew";
import { getAdminCaps, givenInLastDay, logAdmin, LOG_GROUPS, saveAdminCaps } from "@/lib/adminlog";
import { levelsOf, MAX_LEVEL as GYM_MAX_LEVEL, pointsKey, xpForLevel as gymPointsFor, type StatKey } from "@/lib/training";
import { CARS, carModel, makePlate, SHIP_CITIES } from "@/lib/era";
import { HEAD_ADMIN_USERNAME, isHeadAdmin, staffLevel } from "@/lib/staff";
import { FACTORY, HOUSE_MAX_BET, MIN_OWNER_MAX_BET, OPENING_WINDOW_MS } from "@/lib/venues";
import { rankFor } from "@/lib/titles";
import { cleanEquipped, findByType, PROTECTION_CAP } from "@/lib/store";
import { wipeEverything } from "@/lib/wipe";
import { getGameStats } from "@/lib/gamestats";
import { allIpUses, type IpUse } from "@/lib/iplog";
import { devicesOf, type DeviceReport } from "@/lib/devicelog";
import { chaosOn, startChaos, endChaos } from "@/lib/chaos";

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
  // Every other account that has played from one of this player's addresses, and whether it was there first.
  let sameIp: { username: string; ip: string; first: boolean }[] = [];
  let lastIp = "";
  if (viewerFull) {
    const mine = await allIpUses({ userId: p.userId });
    lastIp = mine.slice().sort((a, b) => b.last.getTime() - a.last.getTime())[0]?.ip ?? "";
    if (mine.length > 0) {
      const shared = (await allIpUses({ ips: mine.map((m) => m.ip) })).filter((u) => u.userId !== p.userId);
      const names = await prisma.user.findMany({
        where: { id: { in: [...new Set(shared.map((u) => u.userId))] } },
        select: { id: true, player: { select: { username: true, isNpc: true } } }
      });
      const nameOf = new Map(names.filter((n) => n.player && !n.player.isNpc).map((n) => [n.id, n.player!.username]));
      const seen = new Set<string>();
      for (const u of shared.sort((a, b) => a.first.getTime() - b.first.getTime())) {
        const name = nameOf.get(u.userId);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const myFirst = mine.find((m) => m.ip === u.ip)?.first ?? new Date();
        sameIp.push({ username: name, ip: u.ip, first: u.first < myFirst });
      }
      sameIp = sameIp.slice(0, 20);
    }
  }
  // Every device this player has used, and the other accounts seen on the same ones.
  const { devices, sameDevice, maybeSame }: DeviceReport = viewerFull
    ? await devicesOf(p.userId)
    : { devices: [], sameDevice: [], maybeSame: [] };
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
    lastIp: viewerFull ? lastIp : "",
    sameIp,
    devices,
    sameDevice,
    maybeSame,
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
      ? `${armourItem.name} (protection ${Math.min(PROTECTION_CAP, armourItem.value)}, condition ${armourRow ? armourRow.condition : 0}%)`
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

    // Accounts that have played from the same address (signing up or since), oldest on it first. Admins and the head administrator.
    if (url.searchParams.get("dupes") !== null) {
      if (admin.level < 3) return NextResponse.json({ error: "Admins only." }, { status: 403 });
      const uses = await allIpUses();
      const byIp = new Map<string, IpUse[]>();
      for (const u of uses) {
        const list = byIp.get(u.ip) ?? [];
        list.push(u);
        byIp.set(u.ip, list);
      }
      const shared = [...byIp.entries()].filter(([, list]) => new Set(list.map((u) => u.userId)).size > 1);
      const userIds = [...new Set(shared.flatMap(([, list]) => list.map((u) => u.userId)))];
      const users = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, banned: true, isAdmin: true, staffRole: true, player: { select: { username: true, isNpc: true } } }
      });
      const who = new Map(users.filter((u) => u.player && !u.player.isNpc).map((u) => [u.id, u]));
      const groups = shared
        .map(([ip, list]) => {
          const players = list
            .filter((u) => who.has(u.userId))
            .sort((a, b) => a.first.getTime() - b.first.getTime())
            .map((u, i) => {
              const acc = who.get(u.userId)!;
              return {
                username: acc.player!.username,
                banned: acc.banned,
                staff: staffLevel(acc) > 0,
                first: i === 0,
                firstSeen: u.first.toISOString(),
                lastSeen: u.last.toISOString()
              };
            });
          const latest = Math.max(...list.map((u) => u.last.getTime()));
          return { ip, players, latest };
        })
        .filter((g) => g.players.length > 1)
        // The busiest addresses first, then the most recently used.
        .sort((a, b) => b.players.length - a.players.length || b.latest - a.latest)
        .slice(0, 60)
        .map((g) => ({ ip: g.ip, players: g.players.slice(0, 15), lastUsed: new Date(g.latest).toISOString() }));
      return NextResponse.json({ groups });
    }

    // Trades and gold sales between players, with the ones worth a look marked: admins and the head administrator.
    if (url.searchParams.get("transfers") !== null) {
      if (admin.level < 3) return NextResponse.json({ error: "Admins only." }, { status: 403 });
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
        select: { id: true, username: true, userId: true }
      });
      const info = new Map(people.map((x) => [x.id, { name: x.username, userId: x.userId }]));
      // Every address each of these accounts has played from.
      const ipsOf = new Map<string, Set<string>>();
      for (const u of await allIpUses()) {
        const set = ipsOf.get(u.userId) ?? new Set<string>();
        set.add(u.ip);
        ipsOf.set(u.userId, set);
      }
      const sameIp = (a: string, b: string) => {
        const x = ipsOf.get(info.get(a)?.userId ?? "");
        const y = ipsOf.get(info.get(b)?.userId ?? "");
        if (!x || !y) return false;
        for (const ip of x) if (y.has(ip)) return true;
        return false;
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
      const real = { isNpc: false, user: { is: { email: { not: { endsWith: "@dummy.invalid" } } } } };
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

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");

    const admin = await requireStaff(MOD_ACTIONS.includes(action) ? 2 : 3);
    if (!admin) return NextResponse.json({ error: "You don't have access to that." }, { status: 403 });

    // The head administrator sets how much other admins can hand out in a day.
        if (action === "setcaps") {
      if (!admin.headAdmin) throw new Refuse("Only the head administrator can change the limits.");
      const caps = await saveAdminCaps({ cash: body.cash, bullets: body.bullets, cars: body.cars, properties: body.properties });
      const text = `Admin daily limits: £${caps.cash.toLocaleString("en-GB")} cash, ${caps.bullets.toLocaleString("en-GB")} bullets, ${caps.cars} cars, ${caps.properties} casinos or factories.`;
      await logAdmin(admin.id, admin.username, "setcaps", "", text);
      return NextResponse.json({ ok: true, message: text, caps });
    }

    // Crew tools: they act on a crew, not on a player.
    if (action === "renamecrew" || action === "disbandcrew") {
      const crew = await prisma.crew.findFirst({
        where: { name: { equals: String(body.crewName ?? "").trim(), mode: "insensitive" } },
        select: { id: true, name: true, bank: true, leaderId: true, members: { select: { id: true } } }
      });
      if (!crew) throw new Refuse("No crew with that name.");

      if (action === "renamecrew") {
        const newName = cleanCrewName(body.newName);
        if (!newName) throw new Refuse("Pick a name of 3 to 24 characters: letters, numbers, spaces and . ' & -");
        const taken = await prisma.crew.findFirst({ where: { name: { equals: newName, mode: "insensitive" }, NOT: { id: crew.id } }, select: { id: true } });
        if (taken) throw new Refuse("There is already a crew with that name.");
        await prisma.crew.update({ where: { id: crew.id }, data: { name: newName } });
        const text = `Renamed the crew ${crew.name} to ${newName}.`;
        await logAdmin(admin.id, admin.username, "renamecrew", crew.name, text);
        return NextResponse.json({ ok: true, message: text });
      }

      // Disbanding: what is left in the crew bank goes to its leader, the crew's private forum goes, and every member is told.
      if (String(body.confirm ?? "").trim().toLowerCase() !== crew.name.toLowerCase()) throw new Refuse("Type the crew's name to confirm.");
      await prisma.$transaction(async (tx) => {
        const fresh = await tx.crew.findUnique({ where: { id: crew.id }, select: { bank: true } });
        if (fresh && fresh.bank > 0) {
          await tx.player.update({ where: { id: crew.leaderId }, data: { money: { increment: fresh.bank } } });
        }
        await tx.player.updateMany({ where: { crewId: crew.id }, data: { crewId: null, crewRole: "member" } });
        await tx.forumTopic.deleteMany({ where: { category: `CREW:${crew.id}` } });
        await tx.crew.delete({ where: { id: crew.id } });
        for (const m of crew.members) {
          await tx.message.create({
            data: { toId: m.id, fromName: crew.name, subject: `${crew.name} has been disbanded`, body: `${crew.name} was disbanded by the staff.` }
          });
        }
      });
      const text = `Disbanded ${crew.name} (${crew.members.length} member${crew.members.length === 1 ? "" : "s"}, £${crew.bank.toLocaleString("en-GB")} in the bank went to its leader).`;
      await logAdmin(admin.id, admin.username, "disbandcrew", crew.name, text);
      return NextResponse.json({ ok: true, message: text });
    }

    // Empties every pocket, bank and casino in the game. Admins only, and it has to be confirmed by typing.
    if (action === "wipemoney") {
      if (String(body.confirm ?? "") !== "WIPE") throw new Refuse("Type WIPE to confirm.");
      const now = new Date();
      const counts = await prisma.$transaction(async (tx) => {
        const players = await tx.player.updateMany({ data: { money: 0, bank: 0 } });
        const crews = await tx.crew.updateMany({ data: { bank: 0 } });
        // Every casino goes back to the house, with its chips, profit and history cleared (no refund: the chips are wiped too).
        const casinos = await tx.casino.updateMany({
          data: { ownerId: null, ownedSince: null, openAt: null, escrowId: null, chips: 0, maxBet: HOUSE_MAX_BET, profit: 0, plays: 0, wagered: 0, ...FREE_RESET }
        });
        // Every bullet factory too, with its stock and takings cleared.
        const factories = await tx.bulletFactory.updateMany({
          data: { ownerId: null, escrowId: null, stock: 0, pricePerBullet: FACTORY.defaultPrice, totalProduced: 0, revenue: 0, meltEarned: 0, lastProducedAt: now }
        });
        // Money that is only being held for something else would come back out later, so it goes too.
        await tx.blackjackHand.deleteMany({});
        await tx.pokerHand.deleteMany({});
        await tx.pokerRoom.deleteMany({}); // chips sitting on poker tables
        await tx.bounty.updateMany({ where: { status: "active" }, data: { status: "cancelled", resolvedAt: now } });
        const openTrades = await tx.escrow.findMany({ where: { completedAt: null }, select: { id: true } });
        if (openTrades.length > 0) {
          await tx.escrowItem.updateMany({
            where: { kind: "cash", escrowId: { in: openTrades.map((e) => e.id) } },
            data: { amount: 0 }
          });
        }
        // Racket takings that have built up but not been collected start again from now.
        await tx.playerRacket.updateMany({ data: { lastCollectAt: now } });
        return { players: players.count, crews: crews.count, casinos: casinos.count, factories: factories.count };
      });
      await getGameStats(true).catch(() => {}); // the Statistics page shows the wipe straight away
      await logAdmin(admin.id, admin.username, "wipemoney", "", `Wiped all money: ${counts.players} players, ${counts.crews} crews. Dropped ${counts.casinos} casinos and ${counts.factories} bullet factories.`);
      return NextResponse.json({
        ok: true,
        message: `All money is gone: ${counts.players} players' cash and bank, ${counts.crews} crew banks. All ${counts.casinos} casinos and ${counts.factories} bullet factories were dropped and are back on the market.`
      });
    }

    // Resets the whole game: every player back to the start with nothing. Head administrator only, confirmed by typing.
    if (action === "wipeall") {
      if (!admin.headAdmin) throw new Refuse("Only the head administrator can reset the whole game.");
      if (String(body.confirm ?? "") !== "RESET EVERYTHING") throw new Refuse("Type RESET EVERYTHING to confirm.");
      const wipeGold = body.wipeGold === true;
      const c = await wipeEverything({ wipeGold });
      const text = `Reset the whole game: ${c.players} players back to Scum with nothing${wipeGold ? " (gold included)" : " (gold kept)"}, ${c.crews} crews disbanded, ${c.cars} cars removed, ${c.titles} titles emptied, ${c.casinos} casinos and ${c.factories} bullet factories back to the house. ${c.admins} admin account${c.admins === 1 ? " was" : "s were"} left as they were. The statistics are back to 0.`;
      await logAdmin(admin.id, admin.username, "wipeall", "", text);
      return NextResponse.json({ ok: true, message: text });
    }

    // Chaos mode. Head administrator only. Starting it takes nothing from anyone: alive players are boosted and the chaos rules switch on.
    if (action === "chaosstart") {
      if (!admin.headAdmin) throw new Refuse("Only the head administrator can start chaos mode.");
      if (String(body.confirm ?? "") !== "START CHAOS") throw new Refuse("Type START CHAOS to confirm.");
      const r = await startChaos();
      const text = `Chaos mode is ON. ${r.boosted} alive players were boosted (${r.ranked} raised to Gangster, cash and bullets topped up, best gun and protection added). Nobody lost anything. New sign-ups and anyone who starts again get the full chaos start.`;
      await logAdmin(admin.id, admin.username, "chaosstart", "", text);
      return NextResponse.json({ ok: true, message: text });
    }
    if (action === "chaosend") {
      if (!admin.headAdmin) throw new Refuse("Only the head administrator can end chaos mode.");
      await endChaos();
      const text = "Chaos mode is OFF. Everyone keeps what they have; normal rewards and waits are back.";
      await logAdmin(admin.id, admin.username, "chaosend", "", text);
      return NextResponse.json({ ok: true, message: text });
    }
    if (action === "chaosstatus") {
      return NextResponse.json({ ok: true, on: await chaosOn() });
    }

    const username = String(body.username ?? "").trim();

    const target = await prisma.player.findFirst({
      where: { username: { equals: username, mode: "insensitive" } },
      select: { id: true, username: true, userId: true, rankLevel: true, user: { select: { isAdmin: true, staffRole: true } } }
    });
    if (!target) return NextResponse.json({ error: "No player with that name." }, { status: 404 });

    let message = "";
    // What goes in the staff log. Left empty, the message shown to the admin is used.
    let detail = "";
    // For the daily limits: what kind of value this action handed out, and how much.
    let logKind = "";
    let logAmount = 0;

    if (action === "ban") {
      if (target.id === admin.id) throw new Refuse("You can't ban yourself.");
      if (target.user.isAdmin) throw new Refuse("You can't ban another admin.");
      if (target.user.staffRole === "MODERATOR" && !(await requireStaff(3))) throw new Refuse("Only an admin can ban a moderator.");
      const reason = String(body.reason ?? "").trim().slice(0, 200);
      const category = BAN_CATEGORIES.includes(String(body.category ?? "")) ? String(body.category) : "Other";
      const days = Number(body.days ?? 0);
      if (!BAN_DAYS.includes(days)) throw new Refuse("Pick how long the ban lasts.");
      const now = new Date();
      await prisma.user.update({
        where: { id: target.userId },
        data: {
          banned: true,
          banReason: reason || null,
          bannedAt: now,
          banUntil: days > 0 ? new Date(now.getTime() + days * 86400000) : null,
          banCategory: category,
          bannedBy: admin.username
        }
      });
      message = days > 0 ? `${target.username} is banned for ${days} day${days === 1 ? "" : "s"}.` : `${target.username} is banned permanently.`;
    } else if (action === "removeemail") {
      // Takes the address off the account. The player can sign in with their username, and because the account
      // is now unverified they can enter a new e-mail themselves. Until then they can't list or buy on the markets.
      if (target.user.isAdmin) throw new Refuse("You can't do that to an admin.");
      if (target.user.staffRole === "MODERATOR" && !(await requireStaff(3))) throw new Refuse("Only an admin can do that to a moderator.");
      await prisma.user.update({
        where: { id: target.userId },
        data: {
          email: `removed-${target.userId}@removed.invalid`,
          emailKey: null,
          emailVerifiedAt: null,
          emailVerifyToken: null,
          emailVerifySentAt: null
        }
      });
      message = `${target.username}'s e-mail address has been removed. They must add a new one before they can list or buy on the markets.`;
    } else if (action === "verifyemail") {
      // Marks the address as verified without the player having to click the e-mailed link (for people whose
      // mail never arrives). Admins only. It is written to the staff log like every other action.
      const u = await prisma.user.findUnique({ where: { id: target.userId }, select: { email: true, emailVerifiedAt: true } });
      if (!u) throw new Refuse("No such account.");
      if (u.email.endsWith("@removed.invalid")) throw new Refuse("They have no e-mail address to verify.");
      if (u.emailVerifiedAt) throw new Refuse("Their e-mail is already verified.");
      await prisma.user.update({
        where: { id: target.userId },
        data: { emailVerifiedAt: new Date(), emailVerifyToken: null, emailVerifySentAt: null }
      });
      message = `${target.username}'s e-mail address is now verified.`;
    } else if (action === "unban") {
      await prisma.user.update({
        where: { id: target.userId },
        data: { banned: false, banReason: null, bannedAt: null, banUntil: null, banCategory: null, bannedBy: null }
      });
      message = `${target.username} is unbanned.`;
    } else if (action === "setstaff") {
      const role = String(body.role ?? "");
      if (!["none", "helper", "moderator", "admin", "headadmin"].includes(role)) throw new Refuse("Pick a role.");
      const targetUser = await prisma.user.findUnique({ where: { id: target.userId }, select: { isAdmin: true, staffRole: true } });
            const noHeadYet = (await prisma.user.count({ where: { isAdmin: true, staffRole: "HEAD_ADMIN" } })) === 0;
      const isBen = (name: string) => name.toLowerCase() === HEAD_ADMIN_USERNAME.toLowerCase();
      if (role === "headadmin" && !isBen(target.username)) throw new Refuse(`Only ${HEAD_ADMIN_USERNAME} can be head administrator.`);
      // The first head administrator is made by ${HEAD_ADMIN_USERNAME} himself, from his own admin account.
      const firstHead = role === "headadmin" && noHeadYet && isBen(admin.username) && isBen(target.username);
      if (target.id === admin.id && !firstHead) {
        if (role === "headadmin" && !isBen(admin.username)) throw new Refuse(`Your player name is ${admin.username}, not ${HEAD_ADMIN_USERNAME}, so you can't be head administrator.`);
        if (role === "headadmin" && !noHeadYet) throw new Refuse("There is already a head administrator.");
        if (role === "headadmin") throw new Refuse("Couldn't make you head administrator.");
        throw new Refuse("You can't change your own role. Pick Head administrator to make yourself the head.");
      }
      if ((role === "headadmin" || isHeadAdmin(targetUser)) && !admin.headAdmin && !firstHead) {
        throw new Refuse("Only the head administrator can do that.");
      }
      await prisma.user.update({
        where: { id: target.userId },
        data: {
          isAdmin: role === "admin" || role === "headadmin",
          staffRole: role === "headadmin" ? "HEAD_ADMIN" : role === "helper" ? "HELPER" : role === "moderator" ? "MODERATOR" : null
        }
      });
      message =
        role === "none"
          ? `${target.username} is now an ordinary player.`
          : `${target.username} is now ${role === "headadmin" ? "the head administrator" : role === "admin" ? "an admin" : `a ${role}`}.`;
    } else if (action === "adjust") {
      const field = String(body.field ?? "");
      if (!(FIELDS as readonly string[]).includes(field)) throw new Refuse("Pick money, bank, gold or bullets.");
      if (field === "gold" && !admin.headAdmin) throw new Refuse("Only the head administrator can give or change gold.");
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount)) throw new Refuse("Enter a whole number.");
      const mode = body.mode === "set" ? "set" : "add";
      await prisma.$transaction(async (tx) => {
        const row = await tx.player.findUnique({ where: { id: target.id }, select: { [field]: true } });
        if (!row) throw new Refuse("No player with that name.");
        const current = (row as unknown as Record<string, number>)[field];
        const next = Math.max(0, Math.min(field === "gold" ? MAX_GOLD : MAX_VALUE, mode === "set" ? amount : current + amount));
        // Admins below the head administrator can only hand out so much a day.
        const handed = next - current;
        if (handed > 0 && (field === "money" || field === "bank" || field === "bullets")) {
          logKind = field === "bullets" ? "bullets" : "cash";
          logAmount = handed;
          if (!admin.headAdmin) {
            const caps = await getAdminCaps();
            const cap = logKind === "bullets" ? caps.bullets : caps.cash;
            const used = await givenInLastDay(admin.id, logKind);
            if (used + handed > cap) {
              const left = Math.max(0, cap - used);
                            throw new Refuse(`That is over your daily limit. You can still hand out ${logKind === "bullets" ? "" : "£"}${left.toLocaleString("en-GB")}${logKind === "bullets" ? " bullets" : ""} in the next 24 hours.`);
            }
          }
        }
        await tx.player.update({ where: { id: target.id }, data: { [field]: next } });
        message = `${target.username}'s ${field} is now ${next.toLocaleString("en-GB")}.`;
        detail = `${field}: ${mode === "set" ? "set to" : "added"} ${amount.toLocaleString("en-GB")} (was ${current.toLocaleString("en-GB")}, now ${next.toLocaleString("en-GB")})`;
      });
    } else if (action === "setrank") {
      const level = Number(body.level);
      if (!Number.isSafeInteger(level) || level < 1 || level > 13) throw new Refuse("Enter a rank level from 1 to 13.");
      await prisma.player.update({
        where: { id: target.id },
        data: { rankLevel: level, rank: await rankFor(prisma, target.id, level), experience: xpForLevel(level) }
      });
      if (level > target.rankLevel) {
        await prisma.message.create({
          data: {
            toId: target.id,
            fromName: "The Underworld",
            subject: "You were promoted",
            body: `You were promoted to ${rankForLevel(level)}. Harder jobs and bigger rewards are open to you now, and your energy tank has grown.`
          }
        });
      }
      message = `${target.username} is now ${rankForLevel(level)} (level ${level}).`;
    } else if (action === "addxp") {
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount)) throw new Refuse("Enter a whole number.");
      const before = await prisma.player.findUnique({ where: { id: target.id }, select: { experience: true, rankLevel: true } });
      if (!before) throw new Refuse("No player with that name.");
      const xp = Math.max(0, Math.min(2_000_000_000, body.mode === "set" ? amount : before.experience + amount));
      const level = Math.min(MAX_LEVEL, Math.max(1, levelFromXp(xp)));
      await prisma.player.update({ where: { id: target.id }, data: { experience: xp, rankLevel: level, rank: await rankFor(prisma, target.id, level) } });
      if (level > before.rankLevel) {
        await prisma.message.create({
          data: {
            toId: target.id,
            fromName: "The Underworld",
            subject: "You were promoted",
            body: `You were promoted to ${rankForLevel(level)}. Harder jobs and bigger rewards are open to you now, and your energy tank has grown.`
          }
        });
      }
      message = `${target.username} now has ${xp.toLocaleString("en-GB")} XP and is ${rankForLevel(level)} (level ${level}).`;
    } else if (action === "setgym") {
      const stat = String(body.stat ?? "");
      const stats: StatKey[] = stat === "all" ? ["strength", "stamina", "agility"] : ["strength", "stamina", "agility"].filter((k) => k === stat) as StatKey[];
      if (stats.length === 0) throw new Refuse("Pick strength, stamina, agility or all three.");
      const lvl = Number(body.level);
      if (!Number.isInteger(lvl) || lvl < 0 || lvl > GYM_MAX_LEVEL) throw new Refuse(`Enter a gym level from 0 to ${GYM_MAX_LEVEL}.`);
      const data: Record<string, number> = {};
      for (const k of stats) data[pointsKey(k)] = gymPointsFor(lvl);
      await prisma.player.update({ where: { id: target.id }, data });
      message = `${target.username}'s ${stat === "all" ? "strength, stamina and agility are" : `${stat} is`} now gym level ${lvl}.`;
    } else if (action === "refillenergy") {
      const row = await prisma.player.findUnique({ where: { id: target.id }, select: { maxEnergy: true } });
      await prisma.player.update({ where: { id: target.id }, data: { energy: row?.maxEnergy ?? 400, lastEnergyAt: new Date() } });
      message = `${target.username}'s energy is full.`;
    } else if (action === "removeshield") {
      await prisma.player.update({ where: { id: target.id }, data: { shieldUntil: null } });
      message = `${target.username}'s new-player protection is gone.`;
    } else if (action === "clearheat") {
      await prisma.player.update({ where: { id: target.id }, data: { borderHeat: 0, borderHeatAt: null } });
      message = `${target.username}'s border heat is cleared.`;
    } else if (action === "renameplayer") {
      const newName = String(body.newName ?? "").trim();
      if (!/^[a-zA-Z0-9_]{3,18}$/.test(newName)) throw new Refuse("A name is 3 to 18 letters, numbers or underscores.");
      if (target.user.isAdmin && !admin.headAdmin && target.id !== admin.id) throw new Refuse("Only the head administrator can rename an admin.");
      if (target.username.toLowerCase() === HEAD_ADMIN_USERNAME.toLowerCase()) throw new Refuse(`${HEAD_ADMIN_USERNAME} can't be renamed.`);
      if (newName.toLowerCase() === HEAD_ADMIN_USERNAME.toLowerCase() && !(admin.headAdmin && target.id === admin.id)) throw new Refuse(`The name ${HEAD_ADMIN_USERNAME} is kept for the head administrator.`);
      const clash = await prisma.player.findFirst({ where: { username: { equals: newName, mode: "insensitive" }, NOT: { id: target.id } }, select: { id: true } });
      const ghost = await prisma.pastLife.findFirst({ where: { username: { equals: newName, mode: "insensitive" }, NOT: { userId: target.userId } }, select: { id: true } });
      if (clash || ghost) throw new Refuse("That name is already taken.");
      const oldName = target.username;
      await prisma.$transaction(async (tx) => {
        await tx.player.update({ where: { id: target.id }, data: { username: newName } });
        // Names that were copied onto searches and bounties against him.
        await tx.hunt.updateMany({ where: { targetId: target.id }, data: { targetName: newName } });
        await tx.bounty.updateMany({ where: { targetId: target.id }, data: { targetName: newName } });
      });
      message = `${oldName} is now called ${newName}.`;
      detail = `Renamed ${oldName} to ${newName}.`;
      target.username = newName;
    } else if (action === "crewremove") {
      const row = await prisma.player.findUnique({ where: { id: target.id }, select: { crewId: true, crew: { select: { name: true, leaderId: true } } } });
      if (!row?.crewId || !row.crew) throw new Refuse("They are not in a crew.");
      if (row.crew.leaderId === target.id) throw new Refuse("They lead the crew. Disband it, or hand it on, instead.");
      await prisma.player.update({ where: { id: target.id }, data: { crewId: null, crewRole: "member" } });
      await prisma.message.create({
        data: { toId: target.id, fromName: row.crew.name, subject: `You were removed from ${row.crew.name}`, body: `The staff removed you from ${row.crew.name}.` }
      });
      message = `${target.username} was removed from ${row.crew.name}.`;
    } else if (action === "deleteplayer") {
      if (target.id === admin.id) throw new Refuse("You can't remove yourself.");
      if (target.username.toLowerCase() === HEAD_ADMIN_USERNAME.toLowerCase()) throw new Refuse(`${HEAD_ADMIN_USERNAME} can't be removed.`);
      if (target.user.isAdmin && !admin.headAdmin) throw new Refuse("Only the head administrator can remove an admin.");
      if (String(body.confirm ?? "").trim().toLowerCase() !== target.username.toLowerCase()) throw new Refuse("Type the player's name to confirm.");
      const snap = await prisma.player.findUnique({
        where: { id: target.id },
        select: { rank: true, money: true, bank: true, gold: true, user: { select: { email: true } } }
      });
      try {
        await prisma.$transaction(async (tx) => {
          // Searches and bounties on him stop. If he leads a crew it goes with him (its members are freed).
          await tx.hunt.updateMany({ where: { targetId: target.id, status: { in: ["searching", "found"] } }, data: { status: "lost" } });
          await tx.bounty.updateMany({ where: { targetId: target.id, status: "active" }, data: { status: "cancelled", resolvedAt: new Date() } });
          await tx.user.delete({ where: { id: target.userId } });
        });
      } catch (error) {
        console.error("Admin remove player failed:", error);
        throw new Refuse("That account could not be removed. Something still depends on it.");
      }
      detail = `Removed ${target.username} (${snap?.rank ?? "?"}, cash £${(snap?.money ?? 0).toLocaleString("en-GB")}, bank £${(snap?.bank ?? 0).toLocaleString("en-GB")}, ${snap?.gold ?? 0} gold, ${snap?.user.email ?? "no e-mail"}).`;
      await logAdmin(admin.id, admin.username, "deleteplayer", target.username, detail);
      return NextResponse.json({ ok: true, message: `${target.username} has been removed.`, removed: true });
    } else if (action === "revive") {
      await prisma.player.update({
        where: { id: target.id },
        data: { health: 100, healthAt: null, diedAt: null, killedBy: null }
      });
      message = `${target.username} is back on their feet.`;
    } else if (action === "resetoc") {
      await prisma.player.update({ where: { id: target.id }, data: { ocResetAt: new Date() } });
      message = `${target.username}'s organised crime wait is cleared.`;
    } else if (action === "release") {
      await prisma.player.update({ where: { id: target.id }, data: { jailUntil: null, jailReason: null } });
      // Also lifts the human check, in case they were in The Sewer.
      await prisma.user.update({ where: { id: target.userId }, data: { humanCheckAt: null } });
      message = `${target.username} is out of jail.`;
    } else if (action === "givecar") {
      const model = carModel(String(body.model ?? ""));
      if (!model) throw new Refuse("Pick a car.");
      if (!admin.headAdmin) {
        const used = await givenInLastDay(admin.id, "cars");
        const limit = (await getAdminCaps()).cars;
        if (used + 1 > limit) throw new Refuse(`You can only give ${limit} car${limit === 1 ? "" : "s"} in 24 hours.`);
      }
      logKind = "cars";
      logAmount = 1;
      const city = SHIP_CITIES.includes(String(body.city)) ? String(body.city) : "London";
      await prisma.car.create({
        data: { ownerId: target.id, model: model.key, originCity: city, city, plate: makePlate(city), plateChanged: true, hasShipped: true, sweptAt: new Date() }
      });
      message = `${target.username} was given a ${model.name}.`;
    } else if (action === "removecar") {
      const removed = await prisma.car.deleteMany({ where: { id: String(body.carId ?? ""), ownerId: target.id } });
      if (removed.count !== 1) throw new Refuse("That car isn't theirs.");
      await prisma.player.updateMany({
        where: { id: target.id, equippedCarId: String(body.carId ?? "") },
        data: { equippedCarId: null, cargo: {}, cargoFrom: {} },
      });
      message = `The car was taken from ${target.username}.`;
    } else if (action === "giveproperty") {
      const id = String(body.propertyId ?? "");
      if (!admin.headAdmin) {
        const used = await givenInLastDay(admin.id, "properties");
        const limit = (await getAdminCaps()).properties;
        if (used + 1 > limit) throw new Refuse(`You can only give ${limit} casino${limit === 1 ? "" : "s"} or factor${limit === 1 ? "y" : "ies"} in 24 hours.`);
      }
      logKind = "properties";
      logAmount = 1;
      if (body.kind === "casino") {
        const before = await prisma.casino.findUnique({ where: { id }, select: { ownerId: true, chips: true, freePool: true } });
        const done = await prisma.casino.updateMany({
          where: { id },
          data: { ownerId: target.id, ownedSince: new Date(), chips: 0, maxBet: MIN_OWNER_MAX_BET, openAt: new Date(Date.now() + OPENING_WINDOW_MS), ...FREE_RESET }
        });
        if (done.count !== 1) throw new Refuse("That casino no longer exists.");
        // Chips left by the previous owner go back to them as cash.
        if (before?.ownerId && before.chips + before.freePool > 0) {
          await prisma.player.update({ where: { id: before.ownerId }, data: { money: { increment: before.chips + before.freePool } } });
        }
      } else if (body.kind === "factory") {
        const done = await prisma.bulletFactory.updateMany({ where: { id }, data: { ownerId: target.id } });
        if (done.count !== 1) throw new Refuse("That factory no longer exists.");
      } else {
        throw new Refuse("Pick a casino or a factory.");
      }
      message = `${target.username} now owns it.`;
    } else if (action === "removeproperty") {
      const id = String(body.propertyId ?? "");
      if (body.kind === "casino") {
        const held = await prisma.casino.findUnique({ where: { id }, select: { chips: true, freePool: true, ownerId: true } });
        const freed = await prisma.casino.updateMany({
          where: { id, ownerId: target.id },
          data: { ownerId: null, ownedSince: null, chips: 0, openAt: null, ...FREE_RESET }
        });
        if (freed.count === 1 && held && held.chips + held.freePool > 0) {
          await prisma.player.update({ where: { id: target.id }, data: { money: { increment: held.chips + held.freePool } } });
        }
      } else if (body.kind === "factory") {
        await prisma.bulletFactory.updateMany({ where: { id, ownerId: target.id }, data: { ownerId: null } });
      } else {
        throw new Refuse("Pick a casino or a factory.");
      }
      message = `It was taken from ${target.username} and handed back to the house.`;
    } else if (action === "letter") {
      const subject = String(body.subject ?? "").trim().slice(0, 100);
      const text = String(body.text ?? "").trim().slice(0, 5000);
      if (!subject || !text) throw new Refuse("Write a subject and a message.");
      await prisma.message.create({ data: { toId: target.id, fromName: admin.username, subject, body: text } });
      message = `Letter sent to ${target.username}.`;
    } else {
      throw new Refuse("Unknown action.");
    }

    await logAdmin(admin.id, admin.username, action, target.username, detail || message, logKind, logAmount);
    return NextResponse.json({ ok: true, message, player: await profile(target.username, admin.headAdmin, admin.level >= 3) });
  } catch (error) {
    if (error instanceof Refuse) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Admin action failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
