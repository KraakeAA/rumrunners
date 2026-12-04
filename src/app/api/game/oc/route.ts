import { denyIfDead } from "@/lib/alive";
import { lockPlayer } from "@/lib/lock";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { jailRemaining, sendToJail, sentenceFor } from "@/lib/jail";
import { carModel } from "@/lib/era";
import { cleanEquipped } from "@/lib/store";
import { levelFromXp, maxEnergyFor } from "@/lib/game";
import { rankForLevel } from "@/lib/ranks";
import { notifyPromotion } from "@/lib/promotion";
import {
  OC_CHOICES,
  OC_ITEMS,
  OC_ROLES,
  OC_START_COST,
  OC_MIN_RANK,
  ocCost,
  ocOdds,
  ocXp,
  jobChance,
  OC_COOLDOWN_MS,
  choiceForCarTier,
  OC_MIN_CAR_TIER,
  roleName,
  rollVault,
  type OcChoice
} from "@/lib/oc";

const ROLE_KEYS = OC_ROLES.map((r) => r.key as string);

// Finds the team a player belongs to: the one they lead, or the one they
// have joined (accepted slots only, not pending invitations).
async function findMyOc(playerId: string) {
  const led = await prisma.organisedCrime.findUnique({
    where: { leaderId: playerId },
    include: { slots: { include: { player: { select: { id: true, username: true } } } }, leader: { select: { username: true } } }
  });
  if (led) return led;

  const slot = await prisma.ocSlot.findFirst({
    where: { playerId, state: { in: ["selecting", "ready"] } },
    select: { ocId: true }
  });
  if (!slot) return null;

  return prisma.organisedCrime.findUnique({
    where: { id: slot.ocId },
    include: { slots: { include: { player: { select: { id: true, username: true } } } }, leader: { select: { username: true } } }
  });
}

export async function GET() {
  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const me = await prisma.player.findUnique({ where: { userId } });

  if (!me) {
    return NextResponse.json({ error: "Player not found." }, { status: 404 });
  }

  const now = new Date();
  const oc = await findMyOc(me.id);

  // Invitations waiting for this player.
  const inviteSlots = await prisma.ocSlot.findMany({
    where: { playerId: me.id, state: "invited" },
    include: { oc: { include: { leader: { select: { username: true } } } } },
    orderBy: { id: "asc" }
  });

  const invites = inviteSlots.map((s) => ({
    ocId: s.ocId,
    leader: s.oc.leader.username,
    city: s.oc.city,
    role: s.role,
    roleName: roleName(s.role),
    percent: s.percent
  }));

  // Undamaged cars the player owns that no team is already using.
  const used = await prisma.ocSlot.findMany({
    where: { carId: { not: null }, NOT: { playerId: me.id } },
    select: { carId: true }
  });
  const usedIds = used.map((u) => u.carId as string);

  const carRows = await prisma.car.findMany({
    where: {
      ownerId: me.id,
      damage: 0,
      escrowId: null,
      id: { notIn: usedIds },
      OR: [{ shipArrivesAt: null }, { shipArrivesAt: { lte: new Date() } }]
    },
    orderBy: { createdAt: "asc" }
  });

  const cars = carRows.flatMap((c) => {
    const m = carModel(c.model);
    return m && m.tier >= OC_MIN_CAR_TIER ? [{ id: c.id, name: m.name, plate: c.plate, tier: m.tier }] : [];
  });

  // The player's last ten finished jobs.
  const recent = await prisma.ocRecord.findMany({
    where: { playerId: me.id },
    orderBy: { createdAt: "desc" },
    take: 10
  });
  const cooldownLeft = recent[0]
    ? Math.max(0, Math.ceil((recent[0].createdAt.getTime() + OC_COOLDOWN_MS - now.getTime()) / 1000))
    : 0;
  const history = recent.map((r) => ({
    at: r.createdAt.toISOString(),
    city: r.city,
    leader: r.leaderName,
    roleName: r.role === "leader" ? "Leader" : roleName(r.role),
    percent: r.percent,
    vault: r.vault,
    amount: r.amount
  }));

  let view = null;

  if (oc) {
    const isLeader = oc.leaderId === me.id;
    const members = oc.slots.reduce((sum, s) => sum + (s.state === "empty" ? 0 : s.percent ?? 0), 0);

    const everyoneReady = OC_ROLES.every((r) => oc.slots.find((x) => x.role === r.key)?.state === "ready");
    const sharesSet = OC_ROLES.every((r) => oc.slots.find((x) => x.role === r.key)?.percent !== null);

    view = {
      id: oc.id,
      everyoneReady,
      sharesSet,
      city: oc.city,
      leader: oc.leader.username,
      isLeader,
      leaderPercent: Math.max(0, 100 - members),
      slots: OC_ROLES.map((r) => {
        const s = oc.slots.find((x) => x.role === r.key);
        const car = s?.carId ? carRows.find((c) => c.id === s.carId) : undefined;
        const carInfo = car ? carModel(car.model) : undefined;
        const choice = (s?.choice as OcChoice | null) ?? null;

        return {
          role: r.key,
          roleName: r.name,
          state: s?.state ?? "empty",
          username: s?.player?.username ?? null,
          percent: s?.percent ?? null,
          choice,
          choiceLabel:
            choice && r.key !== "driver"
              ? OC_ITEMS[r.key as "weapons" | "explosives"][choice]
              : carInfo
                ? `${carInfo.name} (${car?.plate ?? ""})`
                : null,
          mine: s?.playerId === me.id
        };
      })
    };
  }

  return NextResponse.json({
    me: {
      city: me.currentCity,
      money: me.money,
      jailed: jailRemaining(me.jailUntil, now) > 0
    },
    startCost: OC_START_COST,
    minRank: OC_MIN_RANK,
    rankLevel: me.rankLevel,
    cooldownLeft,
    oc: view,
    invites,
    cars,
    history
  });
}

type Db = Prisma.TransactionClient;

// Seconds before this player may take part in another organised crime.
async function cooldownLeft(tx: Db, playerId: string, now: Date) {
  const last = await tx.ocRecord.findFirst({ where: { playerId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  if (!last) return 0;
  return Math.max(0, Math.ceil((last.createdAt.getTime() + OC_COOLDOWN_MS - now.getTime()) / 1000));
}

async function mail(
  tx: Db,
  toId: string,
  fromName: string,
  subject: string,
  body: string,
  ocId: string | null = null
) {
  await tx.message.create({ data: { toId, fromName, subject, body, ocId } });
}
export async function POST(req: Request) {
  const __dead = await denyIfDead();
  if (__dead) return __dead;

  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  let failed = false;

  try {
    const message = await prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      const me = await tx.player.findUnique({ where: { userId } });
      if (!me) throw new Error("PLAYER_NOT_FOUND");

      const now = new Date();
      const jailed = jailRemaining(me.jailUntil, now) > 0;

      const led = await tx.organisedCrime.findUnique({
        where: { leaderId: me.id },
        include: { slots: true }
      });

      const joined = await tx.ocSlot.findFirst({
        where: { playerId: me.id, state: { in: ["selecting", "ready"] } },
        include: { oc: true }
      });

      // ---------- START ----------
      if (action === "start") {
        if (jailed) throw new Error("JAILED");
        if (led || joined) throw new Error("ALREADY_IN_OC");
        if (me.rankLevel < OC_MIN_RANK) throw new Error("RANK_TOO_LOW");
        const waitStart = await cooldownLeft(tx, me.id, now);
        if (waitStart > 0) throw new Error("COOLDOWN:" + waitStart);

        const paid = await tx.player.updateMany({
          where: { id: me.id, money: { gte: OC_START_COST } },
          data: { money: { decrement: OC_START_COST } }
        });
        if (paid.count !== 1) throw new Error("INSUFFICIENT_FUNDS");

        await tx.organisedCrime.create({
          data: {
            leaderId: me.id,
            city: me.currentCity,
            slots: { create: OC_ROLES.map((r) => ({ role: r.key })) }
          }
        });

        return `You have started a team in ${me.currentCity}. It cost £${OC_START_COST.toLocaleString("en-GB")}.`;
      }

      // ---------- ACCEPT / DECLINE ----------
               if (action === "accept" || action === "decline") {
        const ocId = String(body.ocId ?? "");
        const slot = await tx.ocSlot.findFirst({
          where: { ocId, playerId: me.id, state: "invited" },
          include: { oc: { include: { leader: { select: { id: true, username: true } } } } }
        });
        if (!slot) throw new Error("NO_INVITE");

        if (action === "decline") {
          await tx.ocSlot.update({
            where: { id: slot.id },
            data: { state: "empty", playerId: null, percent: null }
          });
          await mail(
            tx,
            slot.oc.leader.id,
            me.username,
            "Invitation declined",
            `${me.username} turned down the ${roleName(slot.role)} position in your team.`,
            slot.ocId
          );
          return "You turned the offer down.";
        }

        if (jailed) throw new Error("JAILED");
        if (led || joined) throw new Error("ALREADY_IN_OC");
        if (me.currentCity !== slot.oc.city) throw new Error("WRONG_CITY:" + slot.oc.city);
        const waitJoin = await cooldownLeft(tx, me.id, now);
        if (waitJoin > 0) throw new Error("COOLDOWN:" + waitJoin);

        await tx.ocSlot.update({
          where: { id: slot.id },
          data: { state: "selecting" }
        });

        // Any other offers they were holding are now off the table.
        await tx.ocSlot.updateMany({
          where: { playerId: me.id, state: "invited", NOT: { id: slot.id } },
          data: { state: "empty", playerId: null, percent: null }
        });

        await mail(
          tx,
          slot.oc.leader.id,
          me.username,
          "Invitation accepted",
          `${me.username} has joined your team as ${roleName(slot.role)}.`,
          slot.ocId
        );

        return `You have joined ${slot.oc.leader.username}'s team as ${roleName(slot.role)}.`;
      }

      // ---------- CHOOSE ITEMS ----------
      if (action === "choose") {
        if (jailed) throw new Error("JAILED");
        if (!joined) throw new Error("NOT_IN_OC");
        if (me.currentCity !== joined.oc.city) throw new Error("WRONG_CITY:" + joined.oc.city);
        // Kit is bought once and can't be swapped afterwards.
        if (joined.choice) throw new Error("CHOICE_LOCKED");

        if (joined.role === "driver") {
          const carId = String(body.carId ?? "");
          const car = await tx.car.findFirst({ where: { id: carId, ownerId: me.id, escrowId: null } });
          const model = car ? carModel(car.model) : undefined;
          if (!car || !model) throw new Error("NO_CAR");
          if (model.tier < OC_MIN_CAR_TIER) throw new Error("CAR_TOO_CHEAP");
          if (car.damage > 0) throw new Error("CAR_DAMAGED");
          if (car.shipArrivesAt && car.shipArrivesAt.getTime() > Date.now()) throw new Error("CAR_IN_TRANSIT");

          const taken = await tx.ocSlot.findFirst({
            where: { carId: car.id, NOT: { id: joined.id } }
          });
          if (taken) throw new Error("CAR_TAKEN");

          // Buying the running costs is final.
          const driverChoice = choiceForCarTier(model.tier);
          const driverCost = ocCost("driver", driverChoice);
          const paidDriver = await tx.player.updateMany({
            where: { id: me.id, money: { gte: driverCost } },
            data: { money: { decrement: driverCost } }
          });
          if (paidDriver.count !== 1) throw new Error("CANT_AFFORD_ITEM:" + driverCost);

          await tx.ocSlot.update({
            where: { id: joined.id },
            data: { state: "ready", carId: car.id, choice: driverChoice }
          });
          return `The ${model.name} is ready.`;
        }

        const choice = String(body.choice ?? "") as OcChoice;
        if (!OC_CHOICES.includes(choice)) throw new Error("BAD_CHOICE");

        const kitCost = ocCost(joined.role, choice);
        const paidKit = await tx.player.updateMany({
          where: { id: me.id, money: { gte: kitCost } },
          data: { money: { decrement: kitCost } }
        });
        if (paidKit.count !== 1) throw new Error("CANT_AFFORD_ITEM:" + kitCost);

        await tx.ocSlot.update({
          where: { id: joined.id },
          data: { state: "ready", choice }
        });
        return `You have chosen: ${OC_ITEMS[joined.role as "weapons" | "explosives"][choice]}.`;
      }

      // ---------- LEAVE ----------
      if (action === "leave") {
        if (!joined) throw new Error("NOT_IN_OC");

        const leader = await tx.player.findUnique({
          where: { id: joined.oc.leaderId },
          select: { id: true }
        });

        await tx.ocSlot.update({
          where: { id: joined.id },
          data: { state: "empty", playerId: null, percent: null, choice: null, carId: null }
        });

        if (leader) {
          await mail(
            tx,
            leader.id,
            me.username,
            "Team member left",
            `${me.username} has left your team. The ${roleName(joined.role)} position is open again.`,
            joined.ocId
          );
        }
        return "You have left the team.";
      }
            // Everything below belongs to the leader.
      if (!led) throw new Error("NOT_LEADER");

      // ---------- COMMIT ----------
      if (action === "commit") {
        if (jailed) throw new Error("JAILED");
        if (me.currentCity !== led.city) throw new Error("LEADER_ELSEWHERE");

        const find = (role: string) => led.slots.find((s) => s.role === role);
        const weapons = find("weapons");
        const explosives = find("explosives");
        const driver = find("driver");

        if (
          !weapons || !explosives || !driver ||
          [weapons, explosives, driver].some((s) => s.state !== "ready" || !s.playerId)
        ) {
          throw new Error("NOT_READY");
        }
        if ([weapons, explosives, driver].some((s) => s.percent === null)) {
          throw new Error("SHARES_UNSET");
        }

        // Nobody on the job may have died since they signed up.
        const crewmen = await tx.player.findMany({
          where: { id: { in: [weapons, explosives, driver].map((x) => x.playerId as string) } },
          select: { id: true, health: true, username: true, currentCity: true, rankLevel: true }
        });
        if (crewmen.length !== 3 || crewmen.some((c) => c.health <= 0)) throw new Error("MEMBER_DEAD");

        // Members may travel after they are ready, but every one of them has to be
        // back in the team's city when the job is committed.
        const away = crewmen.filter((c) => c.currentCity !== led.city);
        if (away.length > 0) throw new Error("MEMBER_ELSEWHERE:" + away.map((c) => c.username).join(", "));

        // The driver's car must still be there, theirs, and undamaged.
        const car = driver.carId
          ? await tx.car.findFirst({ where: { id: driver.carId, ownerId: driver.playerId as string } })
          : null;
        const carInfo = car ? carModel(car.model) : undefined;
        if (!car || !carInfo || car.damage > 0 || (car.shipArrivesAt && car.shipArrivesAt.getTime() > Date.now())) {
          throw new Error("DRIVER_CAR_BAD");
        }

        const take = rollVault({
          weapons: weapons.choice as OcChoice,
          explosives: explosives.choice as OcChoice,
          driver: driver.choice as OcChoice
        });

        const members = [weapons, explosives, driver].map((s) => ({
          playerId: s.playerId as string,
          role: s.role,
          percent: s.percent as number,
          amount: Math.floor((take.vault * (s.percent as number)) / 100)
        }));
        const memberTotal = members.reduce((n, m) => n + m.amount, 0);
        const memberPercent = members.reduce((n, m) => n + m.percent, 0);
        const leaderPercent = Math.max(0, 100 - memberPercent);
        const leaderAmount = take.vault - memberTotal;

        // Each member already paid for their kit when they chose it (it is lost if the job fails).
        const costOf = (role: string) => ocCost(role, find(role)?.choice);

        // Everyone's part has to go right. Better kit means better odds.
        const slips = members.filter((m) => Math.random() * 100 >= ocOdds(find(m.role)?.choice));
        if (slips.length > 0) {
          failed = true;
          const sentence = (rankLevel: number) => sentenceFor(5, rankLevel);
          const names = slips.map((m) => crewmen.find((c) => c.id === m.playerId)?.username ?? "Someone");
          const everyone = [
            { playerId: me.id, role: "leader", percent: leaderPercent, cost: 0, rankLevel: me.rankLevel },
            ...members.map((m) => ({
              playerId: m.playerId,
              role: m.role,
              percent: m.percent,
              cost: costOf(m.role),
              rankLevel: crewmen.find((c) => c.id === m.playerId)?.rankLevel ?? 1
            }))
          ];
          for (const p of everyone) {
            const j = sentence(p.rankLevel);
            await sendToJail(tx, p.playerId, j.seconds, j.security, `Caught robbing the ${led.city} City Bank`, now);

            // The shoot-out wrecks some of whatever protection they are wearing: 10 to 60 points off its condition.
            let wornDown = 0;
            const wearer = await tx.player.findUnique({ where: { id: p.playerId }, select: { equipped: true } });
            const armourKey = cleanEquipped(wearer?.equipped).protection;
            if (armourKey) {
              const armour = await tx.inventoryItem.findUnique({
                where: { playerId_itemType: { playerId: p.playerId, itemType: armourKey } }
              });
              if (armour && armour.condition > 0) {
                wornDown = Math.min(armour.condition, 10 + Math.floor(Math.random() * 51));
                await tx.inventoryItem.update({ where: { id: armour.id }, data: { condition: armour.condition - wornDown } });
              }
            }
            await tx.ocRecord.create({
              data: {
                playerId: p.playerId,
                leaderName: me.username,
                city: led.city,
                role: p.role,
                percent: p.percent,
                vault: 0,
                amount: -p.cost
              }
            });
            await mail(
              tx,
              p.playerId,
              me.username,
              "Organised crime failed",
              [
                `The job in ${led.city} went wrong. ${names.join(" and ")} slipped up and the police were waiting.`,
                ``,
                `You have been arrested.`,
                wornDown > 0 ? `The shoot-out damaged your protection by ${wornDown}%.` : "",
                p.cost > 0 ? `Equipment you paid for and lost: £${p.cost.toLocaleString("en-GB")}` : ""
              ]
                .filter((line, i, all) => line !== "" || all[i - 1] !== "")
                .join("\n")
            );
          }
          await tx.organisedCrime.delete({ where: { id: led.id } });
          return `The job went wrong. ${names.join(" and ")} slipped up and the shoot-out ended with the whole team arrested and their protection damaged.`;
        }

        const payouts = [
          { playerId: me.id, role: "leader", percent: leaderPercent, amount: leaderAmount, cost: 0 },
          ...members.map((m) => ({ ...m, cost: costOf(m.role) }))
        ];

        // Rank comes from experience: everyone on a successful job earns the same XP.
        const chance = jobChance([weapons.choice, explosives.choice, driver.choice]);
        const xp = ocXp(take.vault, chance);
                for (const p of payouts) {
          const before = await tx.player.findUnique({ where: { id: p.playerId }, select: { experience: true, rankLevel: true } });
          const newXp = (before?.experience ?? 0) + xp;
          const newLevel = Math.max(before?.rankLevel ?? 1, levelFromXp(newXp));
          await tx.player.update({
            where: { id: p.playerId },
            data: {
              experience: newXp,
              rankLevel: newLevel,
              rank: rankForLevel(newLevel),
              maxEnergy: maxEnergyFor(newLevel)
            }
          });
          await notifyPromotion(tx, p.playerId, before?.rankLevel ?? 1, newLevel);

          await tx.player.update({
            where: { id: p.playerId },
            data: {
              money: { increment: Math.max(0, p.amount) },
              ocsDone: { increment: 1 },
              ocEarned: { increment: Math.max(0, p.amount) },
              ...(p.role === "leader" ? { ocsLed: { increment: 1 } } : {})
            }
          });

          await tx.ocRecord.create({
            data: {
              playerId: p.playerId,
              leaderName: me.username,
              city: led.city,
              role: p.role,
              percent: p.percent,
              vault: take.vault,
              amount: p.amount - p.cost
            }
          });

          await mail(
            tx,
            p.playerId,
            me.username,
            "Organised crime successful",
            [
              `The job in ${led.city} was a success.`,
              ``,
              `Vault take: £${take.vault.toLocaleString("en-GB")}`,
              take.boostNote,
              `Your percentage: ${p.percent}%`,
              `Your share: £${p.amount.toLocaleString("en-GB")}`,
              p.cost > 0 ? `Equipment you paid for: £${p.cost.toLocaleString("en-GB")}` : "",
              `You made: £${(p.amount - p.cost).toLocaleString("en-GB")}`,
              `Experience earned: ${xp} XP`
            ]
              .filter((line, i, all) => line !== "" || all[i - 1] !== "")
              .join("\n")
          );
        }

        await tx.organisedCrime.delete({ where: { id: led.id } });

        return `Job done. The vault held £${take.vault.toLocaleString("en-GB")} and you took ${leaderPercent}%: £${leaderAmount.toLocaleString("en-GB")}. Everyone earned ${xp} XP.${take.boostNote ? " " + take.boostNote : ""}`;
      }

      // ---------- DISBAND ----------
      if (action === "disband") {
        const people = led.slots.filter((s) => s.playerId);
        for (const s of people) {
          await mail(
            tx,
            s.playerId as string,
            me.username,
            "Team disbanded",
            `${me.username} has disbanded their team in ${led.city}.`
          );
        }
        await tx.organisedCrime.delete({ where: { id: led.id } });
        return "The team has been disbanded.";
      }

      // ---------- SET ALL PERCENTAGES ----------
      // The leader sets every share in one go. Shares are final once set, every position has to
      // be filled, and the leader keeps whatever the three members don't take.
      if (action === "percents") {
        const given = (body.percents ?? {}) as Record<string, unknown>;
        let total = 0;
        const updates: { id: string; percent: number }[] = [];
        for (const r of ROLE_KEYS) {
          const sl = led.slots.find((x) => x.role === r);
          if (!sl || sl.state === "empty") throw new Error("SLOTS_NOT_FULL");
          if (sl.percent !== null) {
            total += sl.percent;
            continue;
          }
          const n = Math.floor(Number(given[r]));
          if (!Number.isFinite(n) || n < 1 || n > 99) throw new Error("BAD_PERCENT");
          total += n;
          updates.push({ id: sl.id, percent: n });
        }
        if (updates.length === 0) throw new Error("ALREADY_SET");
        if (total > 99) throw new Error("PERCENT_TOTAL");
        for (const u of updates) {
          await tx.ocSlot.update({ where: { id: u.id }, data: { percent: u.percent } });
        }
        return `Shares set. You keep ${100 - total}%.`;
      }

      const role = String(body.role ?? "");
      if (!ROLE_KEYS.includes(role)) throw new Error("BAD_ROLE");
      const slot = led.slots.find((s) => s.role === role);
      if (!slot) throw new Error("BAD_ROLE");

      const parsePercent = (): number | null => {
        const raw = body.percent;
        if (raw === null || raw === undefined || raw === "") return null;
        const n = Math.floor(Number(raw));
        if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error("BAD_PERCENT");
        const others = led.slots
          .filter((s) => s.role !== role && s.state !== "empty")
          .reduce((sum, s) => sum + (s.percent ?? 0), 0);
        if (others + n > 100) throw new Error("PERCENT_TOTAL");
        return n;
      };

      // ---------- SET PERCENT ----------
      if (action === "percent") {
        if (slot.state === "empty") throw new Error("SLOT_EMPTY");
        // A share is final once set. To change it, remove them and invite them again.
        if (slot.percent !== null) throw new Error("SHARE_LOCKED");
        await tx.ocSlot.update({ where: { id: slot.id }, data: { percent: parsePercent() } });
        return "Share updated.";
      }

      // ---------- KICK / WITHDRAW ----------
      if (action === "kick") {
        if (slot.state === "empty" || !slot.playerId) throw new Error("SLOT_EMPTY");

        const wasInvite = slot.state === "invited";
        await tx.ocSlot.update({
          where: { id: slot.id },
          data: { state: "empty", playerId: null, percent: null, choice: null, carId: null }
        });
        await mail(
          tx,
          slot.playerId,
          me.username,
          wasInvite ? "Invitation withdrawn" : "Removed from team",
          wasInvite
            ? `${me.username} has withdrawn the ${roleName(role)} invitation.`
            : `${me.username} has removed you from their team in ${led.city}.`,
          led.id
        );
        return wasInvite ? "Invitation withdrawn." : "They have been removed from the team.";
      }

      // ---------- INVITE ----------
      if (action === "invite") {
        if (slot.state !== "empty") throw new Error("SLOT_TAKEN");

        const name = String(body.username ?? "").trim();
        if (!name) throw new Error("NO_NAME");

        const target = await tx.player.findFirst({
          where: { username: { equals: name, mode: "insensitive" } },
          select: { id: true, username: true }
        });
        if (!target) throw new Error("NO_SUCH_PLAYER");
        if (target.id === me.id) throw new Error("SELF_INVITE");
        const targetAlive = await tx.player.findUnique({ where: { id: target.id }, select: { health: true } });
        if (!targetAlive || targetAlive.health <= 0) throw new Error("NO_SUCH_PLAYER");

        if ((await cooldownLeft(tx, target.id, now)) > 0) throw new Error("TARGET_COOLDOWN");

        const theirs = await tx.organisedCrime.findUnique({ where: { leaderId: target.id } });
        const theirJoined = await tx.ocSlot.findFirst({
          where: { playerId: target.id, state: { in: ["selecting", "ready"] } }
        });
        if (theirs || theirJoined) throw new Error("TARGET_BUSY");

        const already = await tx.ocSlot.findFirst({
          where: { ocId: led.id, playerId: target.id }
        });
        if (already) throw new Error("ALREADY_ASKED");

        // No share yet: the leader sets everyone's percentage once the team is full.
        const percent: number | null = null;

        await tx.ocSlot.update({
          where: { id: slot.id },
          data: { state: "invited", playerId: target.id, percent, choice: null, carId: null }
        });

        await mail(
          tx,
          target.id,
          me.username,
          "Organised crime invitation",
          [
            `${me.username} invited you to join their organised crime.`,
            ``,
            `City: ${led.city}`,
            `Position: ${roleName(role)}`,
            `Your share: ${percent === null ? "Not currently set" : percent + "%"}`,
            ``,
            `To accept, be in ${led.city} and open the Organised Crime page.`
          ].join("\n"),
          led.id
        );

        return `${target.username} has been invited as ${roleName(role)}.`;
      }

      throw new Error("BAD_ACTION");
    });

    return NextResponse.json({ ok: true, message, failed });
  } catch (error) {
    const m = error instanceof Error ? error.message : "";

    if (m.startsWith("MEMBER_ELSEWHERE:")) {
      const names = m.slice("MEMBER_ELSEWHERE:".length);
      return NextResponse.json(
        { error: `Everyone has to be in the team's city to commit. Not there yet: ${names}.` },
        { status: 400 }
      );
    }

    if (m.startsWith("COOLDOWN:")) {
      const secs = Number(m.split(":")[1]) || 0;
      const h = Math.floor(secs / 3600);
      const min = Math.ceil((secs % 3600) / 60);
      return NextResponse.json(
        { error: `You can only do an organised crime every 8 hours. You can do another in ${h > 0 ? `${h}h ` : ""}${min}m.` },
        { status: 400 }
      );
    }

    if (m.startsWith("CANT_AFFORD:")) {
      const [, who, cost] = m.split(":");
      return NextResponse.json(
        { error: `${who} cannot afford their equipment (£${Number(cost).toLocaleString("en-GB")}). The job is off until they can.` },
        { status: 400 }
      );
    }

    if (m.startsWith("CANT_AFFORD_ITEM:")) {
      const cost = Number(m.split(":")[1]) || 0;
      return NextResponse.json(
        { error: `You can't afford that. It costs £${cost.toLocaleString("en-GB")}.` },
        { status: 400 }
      );
    }

    if (m.startsWith("WRONG_CITY:")) {
      return NextResponse.json(
        { error: `You have to be in ${m.split(":")[1]} for that.` },
        { status: 400 }
      );
    }

    const map: Record<string, [string, number]> = {
      PLAYER_NOT_FOUND: ["Player not found.", 404],
      JAILED: ["You can't do that from a prison cell.", 403],
      ALREADY_IN_OC: ["You are already part of a team.", 400],
      INSUFFICIENT_FUNDS: ["You do not have enough cash to start a team.", 400],
      TARGET_COOLDOWN: ["That player did an organised crime recently and can't take another for a while.", 400],
      RANK_TOO_LOW: ["You need to be a Crook (rank 4) to start a team.", 403],
      NO_INVITE: ["That invitation is no longer open.", 400],
      NOT_IN_OC: ["You are not in a team.", 400],
      NOT_LEADER: ["Only the leader can do that.", 403],
      NO_CAR: ["You do not own that car.", 400],
      CAR_TOO_CHEAP: ["That car isn't good enough. Bring a mid-range or better car.", 400],
      CHOICE_LOCKED: ["You have already bought your equipment. It can't be changed.", 400],
      CAR_TAKEN: ["That car is already committed to a team.", 400],
      BAD_CHOICE: ["Pick one of the two options.", 400],
      CAR_IN_TRANSIT: ["That car is still on a train. Wait for it to arrive.", 400],
      CAR_DAMAGED: ["That car is damaged. Only cars at 0% damage can be driven on a job.", 400],
      NOT_READY: ["Everyone has to be ready before you can commit.", 400],
      SHARES_UNSET: ["Set a share for every team member first.", 400],
      LEADER_ELSEWHERE: ["You have to be in the team's city to commit.", 400],
      DRIVER_CAR_BAD: ["The driver's car is no longer fit to drive. Ask them to pick another.", 400],
      BAD_ROLE: ["Unknown position.", 400],
      BAD_PERCENT: ["Each share must be a whole number from 1 to 99.", 400],
      SHARE_LOCKED: ["That share is final. Remove them and invite them again to change it.", 400],
      SLOTS_NOT_FULL: ["Invite all three players before setting percentages.", 400],
      ALREADY_SET: ["The percentages are already set.", 400],
      MEMBER_DEAD: ["One of your team has died. Remove them and invite someone else.", 400],
      PERCENT_TOTAL: ["The three members' shares must leave you at least 1%. All four have to add up to 100%.", 400],
      SLOT_EMPTY: ["That position is empty.", 400],
      SLOT_TAKEN: ["That position is already filled or offered.", 400],
      NO_NAME: ["Type the name of the player to invite.", 400],
      NO_SUCH_PLAYER: ["There is no player with that name.", 404],
      SELF_INVITE: ["You are already the leader.", 400],
      TARGET_BUSY: ["That player is already in a team.", 400],
      ALREADY_ASKED: ["That player already has an offer from you.", 400],
      BAD_ACTION: ["Unknown action.", 400]
    };

    if (map[m]) {
      return NextResponse.json({ error: map[m][0] }, { status: map[m][1] });
    }

    console.error("Organised crime failed:", error);
    return NextResponse.json({ error: "That could not be completed." }, { status: 500 });
  }
}
